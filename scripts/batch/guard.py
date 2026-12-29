"""Verify an issued catalog byte for byte before staging any new cache entries."""
from __future__ import annotations

import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from ledger import digest, file_sha, put, read
from voice import local, group


def checked_rows(plan):
    path = local(plan["catalog"])
    if file_sha(path)!=plan["sha256"]:
        raise ValueError("catalog not pinned")
    rows = read(path)
    if not rows or len({i[1] for i in rows})!=len(rows):
        raise ValueError("duplicate IDs or empty catalog")
    for i in rows:
        if i[0]!=digest(i[-1].encode()):
            raise ValueError("recipe digest mismatch")
        if i[1][:3]!=("ko:" if group(i[-1])=="korean" else "en:"):
            raise ValueError("wrong language")
    return rows


def check_upgrade(old, current, examples=()):
    original = {key[1]:key for key in old}
    latest = {key[1]:key for key in current}
    if len(latest)!=len(current) or len(old)!=len(original):
        raise ValueError("duplicate voice ID")
    missing = set(original)-set(latest)
    for name, sha, key, replacement in examples:
        if name not in missing or original[name][0] != sha or not original[name][-1].startswith("us4:") or \
                "|" not in key or replacement not in latest or not latest[replacement][-1].startswith("us4:"):
            raise ValueError("invalid example replacement " + name)
        missing.remove(name)
    changed, skipped = [], []
    for key, r in original.items():
        if key not in latest:
            continue
        if group(r[-1]) in ("word","korean"):
            if latest[key][0]!=r[0]:
                changed.append(key)
        elif not latest[key][-1].startswith("us4:"):
            skipped.append(key)
    return dict(missing=sorted(missing),protected=changed,notUpgraded=skipped)


def planned_changes(old, current, plan, candidate):
    examples = plan.get("examples", []) if not candidate.get("preview") else []
    if examples or candidate.get("examplesHash"):
        if candidate.get("examplesHash") != digest(examples) or candidate.get("replaced") != len(examples):
            raise ValueError("retired example plan has changed")
    return check_upgrade(old, current, examples)


def run(flow):
    plan = read(local(flow.args.plan))
    before = checked_rows(plan)
    oldproof = read(local(plan["verification"]))
    if oldproof["digest"]!=plan["checksum"] or oldproof["errors"] or oldproof["count"]!=len(before):
        raise ValueError("missing issued verification")
    folder = local(plan["cache"])
    units = [dict(id=r[1],input=r[0]) for r in before]
    counts = {"word":0,"english":0,"korean":0}
    for r in before:
        counts[group(r[-1])]+=1
    if counts!=plan["counts"]:
        raise ValueError("unexpected protection scope")
    if plan.get("wordList"):
        words = [json.loads(line) for line in local(plan["wordList"]).read_text("utf-8-sig").splitlines() if line]
        expected = {x["key"]:x["recipe"] for x in words if x["voice"]=="K3"}
        if len(expected)!=len(words) or {r[1]:r[-1] for r in before if group(r[-1])=="word"}!=expected:
            raise ValueError("word ledger and released slots differ")
    def locate(name):
        return folder/name[:2]/(name+".mp3")
    def valid(row,h,p):
        path = locate(row["input"])
        return path.stat().st_size==p["bytes"] and file_sha(path)==h
    def hashed(pair):
        fp, r = pair
        try:
            path = locate(r["input"])
            return fp,"done",file_sha(path),dict(bytes=path.stat().st_size)
        except OSError as e:
            return fp,"error","",dict(error=str(e))
    def checks(todo):
        jobs = list(todo.items())
        with ThreadPoolExecutor(max_workers=flow.args.jobs) as pool:
            for offset in range(0,len(jobs),flow.args.size):
                yield list(pool.map(hashed,jobs[offset:offset+flow.args.size]))
    flow.run("issued",units,"identity-1",valid,checks)
    files = {}
    sql = """select u.id,p.output,p.proof from units u join proofs p on
             p.task=u.task and u.fingerprint=p.fingerprint where u.task='issued'"""
    for key,h,proof in flow.ledger.db.execute(sql):
        files[key] = (h,json.loads(proof)["bytes"])
    chain = hashlib.sha256()
    size = 0
    for r in before:
        h, length = files[r[1]]
        size += length
        chain.update(bytes.fromhex(r[0])+bytes.fromhex(h))
    if chain.hexdigest()!=oldproof["digest"] or size!=oldproof["bytes"]:
        raise ValueError("cached audio changed since approved build")
    put(flow.home/"issued.json",dict(catalog=plan["sha256"],checksum=chain.hexdigest(),counts=counts,
                                     bytes=size,files=files))
    if plan.get("candidate"):
        candidate = read(local(plan["candidate"]))
        current = checked_rows(candidate)
        issues = planned_changes(before, current, plan, candidate)
        put(flow.home/"reports/guard.json",issues)
        if any(issues.values()):
            raise RuntimeError("missing or changed protected clips")
