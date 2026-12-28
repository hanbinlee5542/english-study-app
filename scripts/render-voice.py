"""Render Dayling's reviewed catalog locally. Does not read personal study data."""
from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
import hashlib
import io
import json
import os
from pathlib import Path
import re
import time

import lameenc
import numpy as np
import soundfile as sf
from ipa_voice import Words, phones

BASE = Path(".local/voice-cache/f1-1")
MODEL = Path(".local/voice-model")


CUE_VOICES = {"en": "F1", "en-F2": "F2", "en-F5": "F5"}
KOREAN_SPEEDS = {"ko": 1.0, "ko-short": .84, "ko-90": .90, "ko-92": .92, "ko-94": .94}
# An isolated onset can disappear or acquire a consonant. The lead-in
# affects prosody only. Keep the reviewed side of the gap, never the cue.
PAIRS = {"ipa3-first": None, "ipa3-second": None, "ipa3-after-word": "wɝd", "ipa3-after-us": "ʌs"}
WORD_VOICES = {"ipa", "ipa2", "ipa3", "ipa3-f", "ipa3-light", "ipa3-phones", *PAIRS}
WORD_RENDERERS = WORD_VOICES | CUE_VOICES.keys()
engine = speaker = reader = None


def unvoice_f(samples: np.ndarray) -> np.ndarray:
    """Remove a voiced buzz before /f/ on reviewed 24 kHz word takes only."""
    # Find the quiet interval between the false onset and the vowel, in 5 ms bins.
    # Never guess the boundary on a different recording.
    peak = np.max(np.abs(samples))
    active = np.flatnonzero(np.abs(samples) > peak * .018)
    if not len(active) or len(samples) < active[0] + 5040:
        raise ValueError("invalid /f/ audio")
    start = active[0]
    raw = samples[:start + 5760].astype("float64")
    width = 2 * 1400 / 24000
    kernel = width * np.sinc(width * np.arange(-48, 49)) * np.hamming(97)
    low = np.convolve(raw, kernel / kernel.sum(), "same")
    bins = low[start:start + 5040].reshape(-1, 120)
    level = np.sqrt(np.mean(bins * bins, axis=1)) / peak
    edges = []
    for i in range(8, 33):
        before, after = level[i-2:i].max(), level[i+1:i+6].mean()
        if after > .09 and after > before * 3 and level[:i-1].max() > .035:
            edges.append((after / (before + .01), i))
    if not edges:
        raise ValueError("no /f/ boundary")
    edge = start + 120 * max(edges)[1]
    # Keep the fricative. Fade back to the untouched waveform over 11 ms.
    fade = np.clip((edge - np.arange(edge)) / 264, 0, 1)
    fade = (1 - np.cos(np.pi * fade)) * .5
    result = samples.copy()
    result[:edge] = raw[:edge] + fade * (2 * (raw[:edge] - low[:edge]) - raw[:edge])
    return result


def single_take(samples: np.ndarray, second: bool) -> np.ndarray:
    """Keep one word of a two-word prompt only across a clear silence."""
    # Both sides must contain speech and be comparable in duration. There must
    # be a single central silence >= 80 ms. Never ship a repeated or cut word.
    bins = samples[:len(samples) // 120 * 120].reshape(-1, 120)
    levels = np.max(np.abs(bins), axis=1)
    peak = np.max(np.abs(samples))
    active = np.flatnonzero(levels > peak * .018)
    if len(active) < 24 or not np.isfinite(samples).all() or peak <= .012:
        raise ValueError("invalid repeated word")
    start, stop = int(active[0]), int(active[-1] + 1)
    quiet = np.flatnonzero(levels < peak * .006)
    runs = np.split(quiet, np.flatnonzero(np.diff(quiet) > 1) + 1)
    gaps = [(r[0], r[-1] + 1) for r in runs if len(r) >= 16
            and abs((r[0] + r[-1] + 1) / 2 - (start + stop) / 2) < (stop - start) * .19]
    if len(gaps) != 1:
        raise ValueError("no unique pause between words")
    left, right = gaps[0]
    lengths = (left - start, stop - right)
    if min(lengths) < 20 or max(lengths) > 1.9 * min(lengths):
        raise ValueError("unbalanced word takes")
    middle = (left + right) * 120 // 2
    return samples[middle:] if second else samples[:middle]


def speak(lang: str, text: str):
    global engine, voice, speaker, reader
    if lang in ("us2", "us3", "us4"):
        if reader is None:
            reader = Words(sentence=True)
        if lang == "us4":
            # Retain the contextual US pronunciation, weak forms, stress and
            # punctuation. Use the selected K3 speaker with the full sentence
            # model. Do not split a phrase into isolated dictionary readings.
            return reader.synthesize(phones(text, True), alternate=True, tempo=.96), 24000
        return reader.say(text, alternate=lang == "us3"), 24000
    if lang in WORD_VOICES:
        if speaker is None:
            speaker = Words()
        if lang == "ipa3-phones":
            return speaker.synthesize(text, alternate=True), 24000
        if lang == "ipa3-f":
            if not phones(text).startswith("fˈ"):
                raise ValueError("expected initial /f/")
            return unvoice_f(speaker.say(text, alternate=True)), 24000
        if lang == "ipa3-light":
            word = phones(text)
            if word.count("ˈ") != 1 or "ˌ" in word:
                raise ValueError("expected a single stress")
            return speaker.synthesize(word.replace("ˈ", "ˌ"), alternate=True), 24000
        if lang in PAIRS:
            lead = phones(PAIRS[lang] or text)
            pair = speaker.synthesize(lead + " " + phones(text), alternate=True)
            return single_take(pair, lang != "ipa3-first"), 24000
        return speaker.say(text, alternate=lang == "ipa3"), 24000
    if engine is None:
        from supertonic import TTS
        engine = TTS(model_dir=MODEL, auto_download=False, intra_op_num_threads=1, inter_op_num_threads=1)
        voice = engine.get_voice_style("F1")
    # Same seed per utterance makes interrupted builds reproducible.
    np.random.seed(88)
    # Playback rate is independent of the duration used to synthesize a line.
    style = CUE_VOICES.get(lang, "F1")
    selected = voice if style == "F1" else engine.get_voice_style(style)
    samples, _ = engine.synthesize(text, selected, lang="ko" if lang in KOREAN_SPEEDS else "en",
                                   total_steps=5, speed=KOREAN_SPEEDS.get(lang, 1.0))
    return samples.flatten(), engine.sample_rate


def encode(samples: np.ndarray, rate: int, *, clear=False, ceiling=.77) -> bytes:
    if not np.all(np.isfinite(samples)):
        raise ValueError("invalid samples")
    peak = np.max(np.abs(samples))
    if peak < 0.012:
        raise ValueError("inaudible")
    audible = np.flatnonzero(np.abs(samples) > peak * (.007 if clear else .018))
    if clear:
        # Retain weak /t/, /k/, /s/ releases and breathy onsets. Reserve
        # guard samples even when a model has emitted no natural silence.
        samples = samples[max(0, audible[0]-int(rate*.096)):audible[-1]+int(rate*.185)+1]
        samples = np.pad(samples, (int(rate*.045), int(rate*.065)))
    else:
        samples = samples[max(0, audible[0] - int(rate * 0.070)):audible[-1] + int(rate * 0.155)]
    # Scale the clip, never the user's device volume.
    pcm = (samples * (ceiling / peak) * 32767).astype("<i2")
    codec = lameenc.Encoder()
    codec.set_in_sample_rate(rate)
    codec.set_out_sample_rate(24000)
    codec.set_channels(1)
    codec.set_bit_rate(40)
    codec.set_quality(2)
    return bytes(codec.encode(pcm.tobytes()) + codec.flush())


def sound_bytes(lang: str, text: str):
    samples, rate = speak(lang, text)
    clear = lang == "us4"
    data = encode(samples, rate, clear=clear)
    if clear:
        decoded, _ = sf.read(io.BytesIO(data), dtype="float32")
        peak = float(np.max(np.abs(decoded)))
        if peak > .929:
            data = encode(samples, rate, clear=True, ceiling=.77*.88/peak)
    return data


def check(mp3: bytes, *, word=False):
    # Decode the actual MP3, including the first and last frames, before saving.
    data, rate = sf.read(io.BytesIO(mp3), dtype="float32")
    if rate != 24000 or data.ndim != 1 or not 0.10 < len(data) / rate < 90:
        raise ValueError("unexpected duration or format")
    if not np.all(np.isfinite(data)) or np.max(np.abs(data)) < 0.10 or np.mean(data ** 2) < 0.00001:
        raise ValueError("empty decoded audio")
    # Lossy encoding can raise a peak above full scale even after normalizing
    # the input. Inspect the decoded word on both generation and verification.
    if word and np.max(np.abs(data)) >= 1.0:
        raise ValueError("word exceeds full scale after encoding")
    return len(data) / rate


def render(row):
    digest, key, verify = row
    file = BASE / digest[:2] / (digest + ".mp3")
    try:
        if hashlib.sha256(key.encode()).hexdigest() != digest:
            raise ValueError("invalid catalog")
        if file.exists():
            if verify:
                data = file.read_bytes()
                return len(data), check(data, word=key.startswith(("ipa3:", "ipa3-", "us4:"))), None, hashlib.sha256(data).digest()
            return file.stat().st_size, 0, None, None
        if verify:
            raise ValueError("missing")
        lang, text = key.split(":", 1)
        supported = lang in KOREAN_SPEEDS or lang in CUE_VOICES or lang in WORD_VOICES or lang in ("us2", "us3", "us4")
        if not supported or not text.strip():
            raise ValueError("invalid text")
        if lang in KOREAN_SPEEDS:
            text = re.sub(r"[~～…]", "", text).strip()
        mp3 = sound_bytes(lang, text)
        duration = check(mp3, word=key.startswith(("ipa3:", "ipa3-", "us4:")))
        file.parent.mkdir(parents=True, exist_ok=True)
        temp = file.with_suffix("." + str(os.getpid()) + ".tmp")
        temp.write_bytes(mp3)
        temp.replace(file)
        return len(mp3), duration, None, None
    except Exception as error:
        cause = str(error)
        if re.search(r"BFCArena|out of memory|AllocateRaw|available memory|memory allocation", cause, re.I):
            cause = "memory allocation: " + cause[-152:]
        return 0, 0, [digest, cause[:180]], None


def render_rows(rows, jobs, cuda=False, batch_size=1024):
    global reader
    if not cuda:
        # Verification hashes each position in the original catalog order.
        with ProcessPoolExecutor(max_workers=jobs) as pool:
            yield from pool.map(render, rows, chunksize=6)
        return
    if any(verify or not key.startswith(("us2:", "us3:", "us4:")) for _, key, verify in rows):
        raise ValueError("GPU batches are only for English synthesis")
    # Long phrases have different activation sizes. Release the shared GPU
    # arena between batches so it cannot fragment over a whole catalog.
    # Apply --offset / --limit before adjusting the generation order.
    for start in range(0, len(rows), batch_size):
        batch = rows[start:start + batch_size]
        if all((BASE / key[:2] / (key + ".mp3")).is_file() for key, _, _ in batch):
            yield from map(render, batch)
            continue
        batch.sort(key=lambda row: len(row[1]), reverse=True)
        retry = []
        try:
            reader = Words(sentence=True, cuda=True)
            with ThreadPoolExecutor(max_workers=jobs) as pool:
                for row, result in zip(batch, pool.map(render, batch), strict=True):
                    error = result[2]
                    if error and re.search(r"memory|AllocateRaw|BFCArena", error[1], re.I):
                        retry.append(row)
                    else:
                        yield result
        finally:
            reader = None
        if retry:
            print("Retrying GPU allocations one at a time:", len(retry), flush=True)
            try:
                reader = Words(sentence=True, cuda=True)
                yield from map(render, retry)
            finally:
                reader = None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--verify", action="store_true")
    parser.add_argument("--jobs", default=2, type=int, choices=range(1, 7))
    parser.add_argument("--limit", type=int)
    parser.add_argument("--offset", type=int, default=0, help="Skip this many unique render inputs.")
    parser.add_argument("--additional", action="store_true", help="Render only inputs not in the intro catalog.")
    parser.add_argument("--part", choices=["words", "sentences", "short", "english", "korean", "long-ko"])
    parser.add_argument("--cuda", action="store_true", help="Share the full English model on a CUDA GPU.")
    args = parser.parse_args()
    if args.cuda and (args.verify or args.part != "english"):
        parser.error("--cuda requires --part english without --verify")
    name = "all" if args.all else "intro"
    rows = json.loads((BASE / (name + ".json")).read_text(encoding="utf-8"))
    if args.limit is not None and args.limit < 1:
        parser.error("--limit must be positive")
    if args.additional and (args.verify or not args.all):
        parser.error("--additional requires --all without --verify")
    if args.offset < 0 or (args.offset and args.verify):
        parser.error("--offset is only valid for rendering and must be non-negative")
    if not args.verify:
        for kind in ("voice", "ipa"):
            root = Path(".local") / (kind + "-model")
            for filename, checksum in json.loads(Path("scripts/" + kind + "-model.json").read_text())["files"].items():
                if hashlib.sha256((root / filename).read_bytes()).hexdigest() != checksum:
                    raise RuntimeError("model mismatch: " + filename)
    def includes(source: str):
        word = source.partition(":")[0] in WORD_RENDERERS
        if args.part == "english":
            return source.startswith(("us2:", "us3:", "us4:"))
        if args.part == "korean":
            return source.partition(":")[0] in KOREAN_SPEEDS
        if args.part == "long-ko":
            return source.partition(":")[0] in KOREAN_SPEEDS and not source.startswith("ko-short:")
        if args.part == "short":
            return source.startswith("ko-short:")
        if args.part == "words":
            return word
        if args.part == "sentences":
            return not word
        return True

    requested = [(row[0], row[-1], args.verify) for row in rows if includes(row[-1])]
    if not args.verify:
        # Repeated forms and homophones share an immutable clip.
        requested = list(dict.fromkeys(requested))
        if args.additional:
            introductory = json.loads((BASE / "intro.json").read_text(encoding="utf-8"))
            existing = {row[0] for row in introductory}
            requested = [row for row in requested if row[0] not in existing]
    if args.offset and args.offset >= len(requested):
        parser.error("--offset is past the last render input")
    requested = requested[args.offset:][:args.limit]
    chain = hashlib.sha256()
    start = time.monotonic()
    size = duration = 0
    errors = []
    for index, (length, seconds, error, digest) in enumerate(render_rows(requested, args.jobs, args.cuda), 1):
        if digest is not None:
            chain.update(bytes.fromhex(requested[index - 1][0]))
            chain.update(digest)
        size += length
        duration += seconds
        if error:
            errors.append(error)
            if len(errors) < 8:
                print("failure", error, flush=True)
        if index % 250 == 0 or index == len(requested) or index == 12:
            print(index, "/", len(requested), "bytes", size, "decoded", round(duration, 1),
                  "errors", len(errors), "elapsed", round(time.monotonic() - start, 1), flush=True)
    label = name + ("-verify" if args.verify else "-render")
    if args.part:
        label += "-" + args.part
    if args.additional:
        label += "-additional"
    if args.offset:
        label += "-from-" + str(args.offset)
    if args.limit:
        label += "-subset"
    (BASE / (label + ".json")).write_text(json.dumps(dict(count=len(requested), bytes=size,
        decoded=duration, errors=errors, digest=chain.hexdigest() if args.verify else None), indent=2) + "\n")
    if errors:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
