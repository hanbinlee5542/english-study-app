"""Finite, offline clip generation followed immediately by automatic inspection."""
from __future__ import annotations

import importlib.util
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from ledger import digest, file_sha, put, read

SCRIPTS = Path(__file__).resolve().parents[1]
LOCAL = Path(".local").resolve()
HANDLES = []


def local(name):
    path = Path(name).resolve()
    if not path.is_relative_to(LOCAL):
        raise ValueError("expected a project-local input")
    return path


def setup():
    # These two pre-existing local environments supply different CUDA DLLs.
    paths = [LOCAL / name / "Lib/site-packages" for name in ("voice-inspect", "sentence-engine")]
    if os.name == "nt":
        bins = [p for package in paths for p in sorted((package/"nvidia").glob("*/bin"))]
        os.environ["PATH"] = os.pathsep.join(map(str, bins)) + os.pathsep + os.environ["PATH"]
        HANDLES.extend(os.add_dll_directory(str(d)) for d in bins)
    sys.path.insert(0, str(SCRIPTS))
    spec = importlib.util.spec_from_file_location("dayling_voice", SCRIPTS/"render-voice.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    # Make the local ASR and audio filter packages available without replacing
    # the environment's CUDA-enabled ONNX runtime or modifying its install.
    if paths[0].exists():
        sys.path.append(str(paths[0]))
    return mod


def model_check(where, descriptor, files=None):
    meta = read(descriptor)
    selected = files or list(meta["files"])
    sums = {}
    for name in selected:
        actual = file_sha(where/name)
        if meta["files"][name] != actual:
            raise ValueError("model integrity error: " + name)
        sums[name] = actual
    return sums


def catalog(plan):
    src = local(plan["catalog"])
    if file_sha(src) != plan["sha256"]:
        raise ValueError("catalog changed, prepare a new input snapshot")
    records = read(src)
    inputs, ids = [], set()
    for row in records:
        if len(row) not in (2,3) or row[0] != digest(row[-1].encode()) or row[1] in ids:
            raise ValueError("duplicate ID or invalid recipe: " + str(row[1])[:100])
        ids.add(row[1])
        key, recipe = row[1], row[-1]
        if plan.get("upgrade"):
            if not recipe.startswith(("us2:", "us3:")):
                continue
            recipe = "us4:" + recipe[4:]
        if plan.get("prefixes") and recipe.partition(":")[0] not in plan["prefixes"]:
            continue
        if not recipe.startswith(("us4:", "ipa3:", "ipa3-", "ko:", "ko-")):
            raise ValueError("unknown recipe " + recipe[:30])
        if key[:3] != ("ko:" if recipe.startswith("ko") else "en:") or not recipe.partition(":")[2].strip():
            raise ValueError("invalid language or empty recipe: " + key[:100])
        inputs.append(dict(id=key, input=recipe))
    for field, n in (("links",len(inputs)), ("unique",len(set(x["input"] for x in inputs)))):
        if field in plan and plan[field] != n:
            raise ValueError(f"wanted {plan[field]} {field}, found {n}")
    if plan.get("only"):
        lookup = {i["id"]:i for i in inputs}
        inputs = [lookup[key] for key in plan["only"]]
    return inputs


def file_for(home, fp, sha):
    if not re.fullmatch("[0-9a-f]{64}",fp) or not re.fullmatch("[0-9a-f]{64}",sha):
        raise ValueError("bad asset name")
    return home/"audio"/fp[:2]/(fp+"."+sha+".mp3")


def group(name):
    return "korean" if name.startswith("ko") else "word" if name.startswith("ipa3") else "english"


def render(flow, records, mode, mod):
    import importlib.metadata as md
    import onnxruntime as ort
    from ipa_voice import Words
    a = flow.args
    if mode == "korean":
        models = model_check(mod.MODEL, SCRIPTS/"voice-model.json")
    else:
        selected = ["tokenizer.json","voices/af_bella.bin","voices/af_heart.bin",
                    "onnx/model.onnx" if mode == "english" else "onnx/model_quantized.onnx"]
        models = model_check(LOCAL/"ipa-model", SCRIPTS/"ipa-model.json", selected)
    cuda = a.cuda and mode == "english"
    rules = dict(engine="offline-clip-1", model=models, cuda=cuda, ort=ort.__version__,
                 numpy=mod.np.__version__, codec=md.version("lameenc"), sf=mod.sf.__version__,
                 render=file_sha(SCRIPTS/"render-voice.py"), ipa=file_sha(SCRIPTS/"ipa_voice.py"))
    if mode == "korean":
        rules["supertonic"] = md.version("supertonic")
    task = "make-"+mode

    def verify(unit, sha, p):
        expect = digest([task,rules,unit["input"],None,[],None])
        return (p["fp"] == expect and p["recipe"] == digest(unit["input"].encode())
                and 0.1 < p["seconds"] < 90 and file_sha(file_for(flow.home,expect,sha)) == sha)

    def single(job):
        fp, rec = job
        source = rec["input"]
        word = mode != "korean"
        try:
            # A hard stop may leave an already published, but not yet receipted, file.
            # Both the input fingerprint and the content digest are in its filename.
            folder = flow.home/"audio"/fp[:2]
            for existing in folder.glob(fp+".*.mp3"):
                h = existing.name.split(".")[1]
                data = existing.read_bytes()
                if digest(data) == h:
                    sec = mod.check(data, word=word)
                    break
            else:
                lang, text = source.split(":",1)
                if mode == "korean":
                    text = re.sub(r"[~～…]", "", text).strip()
                data = mod.sound_bytes(lang, text)
                sec = mod.check(data, word=word)
                h = digest(data)
                put(file_for(flow.home,fp,h), data)
            return fp, "done", h, dict(fp=fp,recipe=digest(source.encode()),seconds=sec,bytes=len(data))
        except Exception as exc:
            return fp, "error", "", dict(error=(type(exc).__name__ + " " + str(exc))[:350])

    def batches(todo):
        jobs = sorted(todo.items(),key=lambda kv:len(kv[1]["input"]),reverse=True)
        workers = min(a.jobs,2) if mode=="english" else 1
        def start():
            mod.reader = None
            reader = Words(sentence=True,cuda=cuda)
            reader.alternate = mod.np.fromfile(LOCAL/"ipa-model/voices/af_bella.bin",
                                                dtype="<f4").reshape(-1,256)
            mod.reader = reader
        try:
            with ThreadPoolExecutor(max_workers=workers) as pool:
                cycle = max(1,1024//a.size)
                for n in range(0, len(jobs), a.size):
                    if mode == "english" and n//a.size%cycle == 0:
                        start()
                    batch = jobs[n:n+a.size]
                    out = list(pool.map(single,batch))
                    retry = [i for i,r in enumerate(out) if r[1]=="error" and
                             re.search("memory|AllocateRaw|BFCArena",r[3]["error"],re.I)]
                    if cuda and retry:
                        start()
                        for i in retry:
                            out[i] = single(batch[i])
                    if all(r[1]=="error" for r in out) and len(out)>3:
                        yield out
                        raise RuntimeError("render failure: " + out[0][3]["error"])
                    yield out
        finally:
            mod.reader = mod.speaker = mod.engine = None

    flow.run(task,records,rules,verify,batches,allow_partial=True)
    result = {}
    query = """select u.id, u.fingerprint, p.output from units u join proofs p
               on p.task=u.task and p.fingerprint=u.fingerprint where u.task=? and p.state='done'"""
    for key,fp,h in flow.ledger.db.execute(query,(task,)):
        result[key] = fp,h
    return result


def run(flow):
    plan = read(local(flow.args.plan))
    inputs = catalog(plan)
    mod = setup()
    from hearing import inspect_clips, preflight
    issues = plan.get("issues",{})
    if set(issues) - {r["id"] for r in inputs}:
        raise ValueError("reported clip outside of current job")
    checks = preflight(flow.args.cuda)
    put(flow.home/"source.json",plan)
    for mode in ("english","word","korean"):
        rows = [r for r in inputs if group(r["input"])==mode]
        if not rows:
            continue
        if mode=="korean" and group(inputs[0]["input"])!="korean":
            raise ValueError("use a dedicated Korean engine run")
        clips = render(flow,rows,mode,mod)
        available = [r for r in rows if r["id"] in clips]
        if available:
            inspect_clips(flow,mode,available,clips,checks,{k:v for k,v in issues.items() if k in clips})
        if len(available)!=len(rows):
            raise RuntimeError(f"{len(rows)-len(available)} failed {mode} links, see reports")
