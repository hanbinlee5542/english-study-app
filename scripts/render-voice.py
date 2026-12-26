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
from ipa_voice import Words

BASE = Path(".local/voice-cache/f1-1")
MODEL = Path(".local/voice-model")


CUE_VOICES = {"en": "F1", "en-F2": "F2", "en-F5": "F5"}
KOREAN_SPEEDS = {"ko": 1.0, "ko-short": .84, "ko-90": .90, "ko-92": .92, "ko-94": .94}
engine = speaker = reader = None


def speak(lang: str, text: str):
    global engine, voice, speaker, reader
    if lang in ("us2", "us3"):
        if reader is None:
            reader = Words(sentence=True)
        return reader.say(text, alternate=lang == "us3"), 24000
    if lang in ("ipa", "ipa2", "ipa3"):
        if speaker is None:
            speaker = Words()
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


def encode(samples: np.ndarray, rate: int) -> bytes:
    if not np.all(np.isfinite(samples)):
        raise ValueError("invalid samples")
    peak = np.max(np.abs(samples))
    if peak < 0.012:
        raise ValueError("inaudible")
    audible = np.flatnonzero(np.abs(samples) > peak * 0.018)
    samples = samples[max(0, audible[0] - int(rate * 0.070)):audible[-1] + int(rate * 0.155)]
    # Scale the clip, never the user's device volume.
    pcm = (samples * (0.77 / peak) * 32767).astype("<i2")
    codec = lameenc.Encoder()
    codec.set_in_sample_rate(rate)
    codec.set_out_sample_rate(24000)
    codec.set_channels(1)
    codec.set_bit_rate(40)
    codec.set_quality(2)
    return bytes(codec.encode(pcm.tobytes()) + codec.flush())


def check(mp3: bytes):
    # Decode the actual MP3, including the first and last frames, before saving.
    data, rate = sf.read(io.BytesIO(mp3), dtype="float32")
    if rate != 24000 or data.ndim != 1 or not 0.10 < len(data) / rate < 90:
        raise ValueError("unexpected duration or format")
    if not np.all(np.isfinite(data)) or np.max(np.abs(data)) < 0.10 or np.mean(data ** 2) < 0.00001:
        raise ValueError("empty decoded audio")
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
                return len(data), check(data), None, hashlib.sha256(data).digest()
            return file.stat().st_size, 0, None, None
        if verify:
            raise ValueError("missing")
        lang, text = key.split(":", 1)
        supported = lang in KOREAN_SPEEDS or lang in CUE_VOICES or lang in ("ipa", "ipa2", "ipa3", "us2", "us3")
        if not supported or not text.strip():
            raise ValueError("invalid text")
        if lang in KOREAN_SPEEDS:
            text = re.sub(r"[~～…]", "", text).strip()
        mp3 = encode(*speak(lang, text))
        duration = check(mp3)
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
    if any(verify or not key.startswith(("us2:", "us3:")) for _, key, verify in rows):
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
        word = source.startswith(("ipa:", "ipa2:", "ipa3:")) or source.partition(":")[0] in CUE_VOICES
        if args.part == "english":
            return source.startswith(("us2:", "us3:"))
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
