"""Signal checks and local ASR triage. A transcript is not a listening verdict."""
from __future__ import annotations

import io
import json
import math
import re
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from fractions import Fraction
from pathlib import Path

from ledger import digest, file_sha, packed, put
from voice import file_for, model_check, LOCAL

import av
import ctranslate2
import faster_whisper
import numpy as np
import soundfile as sf
from faster_whisper.tokenizer import Tokenizer
from rapidfuzz.distance import Levenshtein

WEIGHTS = LOCAL/"voice-inspect/model"
SR = 24000
STEPS = (.90,.65)
T = np.arange(-21,22)
TAPS = (.293*np.sinc(.293*T)*np.hamming(len(T))).astype("float32")
TAPS /= TAPS.sum()


def preflight(cuda):
    if cuda and not ctranslate2.get_cuda_device_count():
        raise ValueError("ASR GPU unavailable")
    return dict(version="triage-1", inspection=file_sha(Path(__file__)), av=av.__version__,
                ctranslate=ctranslate2.__version__, whisper=faster_whisper.__version__,
                asr=model_check(WEIGHTS,WEIGHTS/"index.json"), speeds=list(STEPS),
                target="cuda-fp16" if cuda else "cpu-int8", sf=sf.__version__, numpy=np.__version__)


def stretch(data,tempo):
    # Independent, pitch-preserving filter simulation. This is not WebKit playback.
    g = av.filter.Graph()
    g.threads = 1
    tb = Fraction(1,SR)
    source = g.add_abuffer(sample_rate=SR,format="fltp",layout="mono",time_base=tb)
    effect = g.add("atempo",str(tempo))
    out = g.add("abuffersink")
    source.link_to(effect)
    effect.link_to(out)
    g.configure()
    frame = av.AudioFrame.from_ndarray(data[None,:],format="fltp",layout="mono")
    frame.sample_rate = SR
    frame.time_base = tb
    frame.pts = 0
    g.push(frame)
    g.push(None)
    chunks = []
    while True:
        try:
            chunks.append(g.pull().to_ndarray().reshape(-1))
        except (av.error.EOFError, av.error.BlockingIOError):
            break
    return np.concatenate(chunks)


def acoustic(x, tempo, ref):
    if x.ndim!=1 or not np.isfinite(x).all() or not .1*SR < len(x) < 120*SR:
        raise ValueError("invalid decoded samples")
    peak = float(np.max(np.abs(x)))
    rms = float(np.sqrt(np.mean(x*x)))
    if peak<.10 or rms<.003:
        raise ValueError("near silent signal")
    frames = x[:len(x)//240*240].reshape(-1,240)
    energy = np.sqrt(np.mean(frames**2,axis=1))
    active = np.where(energy>max(.002,float(energy.max())*.018))[0]
    if len(active)<3:
        raise ValueError("no sustained sound")
    lead, tail = int(active[0]*10), int((len(frames)-active[-1]-1)*10)
    gap = int((np.diff(active).max()-1)*10)
    duration = len(x)/SR
    if abs(len(x)*tempo-ref) > max(.13*ref,.1*SR):
        raise ValueError("incorrect playback length")
    return dict(rate=tempo,ms=round(duration*1000),rmsDb=round(20*math.log10(rms),2),
                peak=round(peak,5),lead=lead,tail=tail,maxGap=gap,activeMs=len(active)*10)


def intonation(x):
    # Autocorrelation of up to 48 voiced frames gives a screening range,
    # not a linguist's judgment of emphasis or question intonation.
    if len(x)<1200:
        return []
    choices = np.arange(0,len(x)-1200,480)
    if not len(choices):
        return []
    frames = np.lib.stride_tricks.sliding_window_view(x,1200)[choices]
    valid = np.flatnonzero(np.mean(frames**2,axis=1)>.0004)
    if not len(valid):
        return []
    a = frames[valid[np.linspace(0,len(valid)-1,min(48,len(valid))).astype(int)]]
    a = (a-a.mean(axis=1,keepdims=True))*np.hanning(1200)
    corr = np.fft.irfft(np.abs(np.fft.rfft(a,n=2048))**2)
    lag = np.argmax(corr[:,50:280],axis=1)+50
    good = corr[np.arange(len(lag)),lag] > .38*corr[:,0]
    hz = SR/lag[good]
    return np.round(np.percentile(hz,[10,50,90])).astype(int).tolist() if len(hz)>2 else []


def normalize(s):
    return re.sub("[^a-z가-힣0-9]","",unicodedata.normalize("NFKC",s).lower())


def text_check(target,hyp):
    t, h = normalize(target),normalize(hyp["text"])
    score = Levenshtein.distance(t,h)
    return dict(**hyp,edits=score,cer=round(score/max(1,len(t)),3),first=t[:1]==h[:1],last=t[-1:]==h[-1:])


def asr_features(m,x):
    up = np.empty(len(x)*2,dtype=np.float32)
    up[::2] = x
    up[1:-1:2] = .5*(x[1:]+x[:-1])
    up[-1] = 0
    a = np.convolve(up,TAPS,"same")[::3].copy()
    if len(a)>=480000:
        raise ValueError("ASR window needs explicit segmentation")
    features = m.feature_extractor(a,padding=0)
    return features


def infer(m,lang,batch):
    tok = Tokenizer(m.hf_tokenizer,m.model.is_multilingual,task="transcribe",language=lang)
    prompt = m.get_prompt(tok,previous_tokens=[],without_timestamps=True)
    size = min(3000,max(600,max(x.shape[1] for x in batch)//2*2+200))
    x = np.stack([np.pad(b,((0,0),(0,size-b.shape[1])),constant_values=max(-1.5,float(b.max())-2.0))
                  for b in batch])
    result = m.model.generate(m.encode(x),[prompt.copy() for _ in batch],beam_size=1,max_length=120,
                              no_repeat_ngram_size=4,return_scores=True,return_no_speech_prob=True)
    return [dict(text=tok.decode(r.sequences_ids[0]).strip(),score=round(float(r.scores[0]),4),
                 silence=round(float(r.no_speech_prob),4)) for r in result]


def flags_of(rec, metrics, pitch, transcript):
    flags = set()
    for metric in metrics:
        if metric["peak"]>=1:
            flags.add("peak")
        if min(metric["lead"],metric["tail"])<20:
            flags.add("edge")
        if metric["maxGap"]>1100:
            flags.add("pause")
    if metrics[0]["rmsDb"] < -32:
        flags.add("level")
    if not pitch or (metrics[0]["ms"]>1800 and pitch[2]-pitch[0]<18):
        flags.add("pitch")
    if rec["id"].startswith("en:"):
        ph = rec["input"].split(":",1)[1]
        if len(ph)>12 and not re.search("[ˈˌ]",ph):
            flags.add("stress")
        syllables = len(re.findall("[ˈˌ]",ph))
        if syllables>=3:
            speed = syllables*1000 / max(1,metrics[0]["ms"]-metrics[0]["lead"]-metrics[0]["tail"])
            if speed>6 or speed<.62:
                flags.add("pace")
    if transcript:
        if min(t["cer"] for t in transcript)>.35 or not any(t["text"] for t in transcript):
            flags.add("recognition")
        if all(not t["first"] or not t["last"] for t in transcript):
            flags.add("boundary")
        if max(t["cer"] for t in transcript)>.20:
            flags.add("review")
    return sorted(flags)


def inspect_clips(flow,mode,records,clips,checks,issues):
    a = flow.args
    task = "check-"+mode
    lang = "ko" if mode=="korean" else "en"
    models = {}
    units = [dict(id=i["id"],input=i["input"],deps=[i["id"],*clips[i["id"]]]) for i in records]

    def verify(rec, sha, proof):
        return (digest(proof)==sha and proof["mp3"]==rec["deps"][2] and
                [x["rate"] for x in proof["metrics"]]==[1,*STEPS] and
                len(proof["asr"])==2 and isinstance(proof["flags"],list))

    def features(job):
        fp, rec = job
        try:
            key, render_fp, sha = rec["deps"]
            data = file_for(flow.home,render_fp,sha).read_bytes()
            if digest(data)!=sha:
                raise ValueError("bytes changed after production")
            x, sr = sf.read(io.BytesIO(data),dtype="float32")
            if sr!=SR:
                raise ValueError("unexpected sampling rate")
            signals = [x,*(stretch(x,t) for t in STEPS)]
            metrics = [acoustic(y,t,len(x)) for t,y in zip([1,*STEPS],signals,strict=True)]
            taps = [asr_features(models["asr"],y) for y in (x, signals[-1])]
            return fp, rec, dict(mp3=sha,metrics=metrics,pitchHz=intonation(x)), taps
        except Exception as exc:
            return fp, rec, dict(error=type(exc).__name__+" "+str(exc)[:300]), []

    def batches(todo):
        if not todo:
            return
        m = models["asr"] = faster_whisper.WhisperModel(str(WEIGHTS),device="cuda" if a.cuda else "cpu",
                   compute_type="float16" if a.cuda else "int8",local_files_only=True,cpu_threads=min(4,a.jobs))
        jobs = sorted(todo.items(),key=lambda kv:len(kv[1]["input"]))
        with ThreadPoolExecutor(max_workers=min(4,a.jobs)) as pool:
            for pos in range(0,len(jobs),a.size):
                group = jobs[pos:pos+a.size]
                results = []
                for start in range(0,len(group),12):
                    chunk = list(pool.map(features,group[start:start+12]))
                    batch = [f for _,_,_,taps in chunk for f in taps]
                    answers = iter(infer(m,lang,batch) if batch else [])
                    for fp, rec, evidence, taps in chunk:
                        if not taps:
                            results.append((fp,"error","",evidence))
                            continue
                        target = rec["id"].split(":",1)[1].split("|")[0]
                        trans = [text_check(target,next(answers)) for _ in taps]
                        flags = flags_of(rec,evidence["metrics"],evidence["pitchHz"],trans)
                        if rec["id"] in issues:
                            flags.append("reported")
                        evidence.update(asr=trans,flags=flags)
                        results.append((fp,"done",digest(evidence),evidence))
                yield results
                if all(r[1]=="error" for r in results) and len(results)>2:
                    raise RuntimeError("inspection failure: "+results[0][3]["error"])

    flow.run(task,units,checks,verify,batches,issues)
    sql = """select u.id, p.proof,p.output from units u join proofs p
        on u.task=p.task and u.fingerprint=p.fingerprint where u.task=? order by u.id"""
    counts, report = {}, []
    for key, body, sha in flow.ledger.db.execute(sql,(task,)):
        proof = json.loads(body)
        for flag in proof["flags"]:
            counts[flag] = counts.get(flag,0)+1
        if proof["flags"]:
            report.append(packed(dict(id=key,receipt=sha,flags=proof["flags"],
                                      asr=[t["text"] for t in proof["asr"]]))+"\n")
    put(flow.home/"reports"/(task+"-triage.jsonl"),"".join(report).encode())
    put(flow.home/"reports"/(task+"-signals.json"),dict(links=len(records),screened=len(units),
        flagged=len(report),flags=counts,humanReviewed=0))
