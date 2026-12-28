"""Inspect immutable issued audio in place. Never synthesize a protected key."""
from __future__ import annotations

import os
from guard import checked_rows
from ledger import file_sha, put, read
from voice import file_for, group, local, setup


def protected(plan):
    issued = read(local(plan["issued"]))
    batch = read(local(plan["guard"]))
    if issued["catalog"]!=batch["sha256"] or issued["checksum"]!=batch["checksum"]:
        raise ValueError("different issued audio")
    rows = [i for i in checked_rows(batch) if group(i[-1])=="word"]
    if not rows or len(rows)!=issued["counts"]["word"] or len(rows)!=batch["counts"]["word"]:
        raise ValueError("wrong approved word count")
    cache = local(batch["cache"])
    if "only" in plan:
        wanted = set(plan["only"])
        rows = [i for i in rows if i[1] in wanted]
        if not wanted or len(rows)!=len(wanted):
            raise ValueError("unavailable test clips")
    for row in rows:
        key, name = row[:2]
        sha, size = issued["files"][name]
        path = cache/key[:2]/(key+".mp3")
        if not path.is_file() or path.stat().st_size!=size or file_sha(path)!=sha:
            raise ValueError("immutable input failed hash check "+name)
        yield row, sha, path


def run(flow):
    plan = read(local(flow.args.plan))
    setup()
    from hearing import inspect_clips, preflight
    checks = preflight(flow.args.cuda)
    issues = plan.get("issues",{})
    records, clips = [], {}
    for row,sha,path in protected(plan):
        key, name, recipe = row
        dest = file_for(flow.home,key,sha)
        if not dest.exists():
            dest.parent.mkdir(exist_ok=True,parents=True)
            # Only immutable content-addressed files. Neither name is opened for writes.
            try:
                os.link(path,dest)
            except OSError:
                put(dest,path.read_bytes())
        if not dest.samefile(path) and file_sha(dest)!=sha:
            raise ValueError("unexpected staged audio "+name)
        clips[name] = key,sha
        records.append(dict(id=name,input=recipe))
    if set(issues)-set(clips):
        raise ValueError("missing reported word")
    put(flow.home/"source.json",plan)
    inspect_clips(flow,"word",records,clips,checks,issues)
