"""Reconcile approved audio with independently checked finite batches.

Default is read-only except for the audit report. --stage adds *new* content
addresses after every row and its input/inspection chain have been verified.
It never updates a running site, promotes a preview or writes --verify proof.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
from collections import Counter, namedtuple
from contextlib import ExitStack
from pathlib import Path

from guard import checked_rows, planned_changes
from ledger import Ledger, digest, exclusive, file_sha, packed, put, read
from voice import file_for, group, local, SCRIPTS

Proof = namedtuple("Proof", "sha path receipt flags")
EMPTY = ""


def python_source_matches(path, expected):
    """Python reads LF and CRLF as the same source, including in string literals.

    Only allow an exact file or a uniform Git checkout newline conversion.
    The original digest is still part of each signed batch dependency.
    """
    raw = path.read_bytes()
    if hashlib.sha256(raw).hexdigest() == expected:
        return True
    lf = raw.replace(b"\r\n", b"\n")
    crlf = lf.replace(b"\n", b"\r\n")
    if b"\r" in lf or raw not in (lf, crlf):
        return False
    return hashlib.sha256(crlf if raw == lf else lf).hexdigest() == expected


def model_rules(task, rules):
    if task.startswith("check-"):
        if (rules.get("version")!="triage-1" or not python_source_matches(SCRIPTS/"batch/hearing.py", rules["inspection"])
                or rules["speeds"]!=[.9,.65] or not rules["asr"] or
                rules["asr"]!=read(local(".local/voice-inspect/model/index.json"))["files"]):
            raise ValueError("stale clip checks")
        return
    if (rules.get("engine")!="offline-clip-1" or not python_source_matches(SCRIPTS/"ipa_voice.py", rules["ipa"])
            or not python_source_matches(SCRIPTS/"render-voice.py", rules["render"]) or not rules["model"]):
        raise ValueError("stale renderer")
    meta=read(SCRIPTS/("voice-model.json" if task=="make-korean" else "ipa-model.json"))["files"]
    expected=set(meta) if task=="make-korean" else {
        "tokenizer.json","voices/af_bella.bin","voices/af_heart.bin",
        "onnx/model.onnx" if task=="make-english" else "onnx/model_quantized.onnx"}
    if rules["model"]!={k:meta[k] for k in expected}:
        raise ValueError("model digest mismatch")


def verify_output(fp, sha, body, signature):
    if digest([fp,sha,body])!=signature:
        raise ValueError("changed proof "+fp)
    return json.loads(body)


def stream(db,task,rules,issues):
    sql="""select u.id,u.value,u.fingerprint,p.output,p.proof,p.signature from units u
            join queue q on u.task=q.task and u.id=q.id and u.fingerprint=q.fingerprint
            join proofs p on p.task=u.task and p.fingerprint=u.fingerprint
            where p.state='done' and q.state in ('reused','done') and u.task=? order by u.id"""
    for k,raw,fp,sha,body,signature in db.execute(sql,(task,)):
        rec=json.loads(raw)
        if k!=rec["id"] or digest([task,rules,rec["input"],rec.get("deps"),[],issues.get(k)])!=fp:
            raise ValueError("stale dependency "+k)
        yield k,rec,fp,sha,verify_output(fp,sha,body,signature)


def load_batch(home, wanted, proofs, references, files, stats, expected_issues):
    status=read(home/"status.json")
    if status.get("state")!="complete":
        raise ValueError("batch unfinished "+home.name)
    source=read(home/"source.json")
    issues=source.get("issues",{})
    if status["args"]["action"] not in ("voice","recheck","aliases"):
        raise ValueError("not an inspection "+home.name)
    db=Ledger(home,"ro")
    found=0
    try:
        checked={}
        for task,raw in db.db.execute("select task, details from work order by task desc").fetchall():
            if not re.fullmatch("(make|check)-(word|english|korean)",task):
                raise ValueError("unexpected task in voice batch "+task)
            details=json.loads(raw)
            rules=details["rules"]
            model_rules(task,rules)
            stage=task.startswith("make-")
            n=0
            for key,rec,fp,sha,data in stream(db.db,task,rules,{} if stage else issues):
                n+=1
                recipe=rec["input"]
                mode=group(recipe)
                if not task.endswith("-"+mode):
                    raise ValueError("mismatched recipe group "+key)
                if key not in wanted or recipe!=wanted[key][-1]:
                    continue
                if stage:
                    if fp!=data["fp"] or data["recipe"]!=wanted[key][0] or not .1<data["seconds"]<90:
                        raise ValueError("unbound generation "+key)
                    checked[key]=(fp,sha)
                    continue
                expected=checked.get(key)
                if expected is None and status["args"]["action"]=="voice":
                    raise ValueError("no matching generation "+key)
                if digest(data)!=sha or [m["rate"] for m in data["metrics"]]!=[1,.9,.65] or len(data["asr"])!=2:
                    raise ValueError("incomplete inspection "+key)
                clip=data["mp3"]
                address=rec["deps"][1]
                if rec["deps"]!=[key,address,clip] or expected and (address,clip)!=expected:
                    raise ValueError("different audio used for QA "+key)
                path=file_for(home,address,clip)
                proof=Proof(clip,path,sha,tuple(data["flags"]))
                if key in proofs and proof.sha!=proofs[key].sha and status["args"]["action"]!="aliases":
                    raise ValueError("conflicting audio for key "+key)
                proofs[key]=proof
                if key in expected_issues and expected_issues[key]!=issues.get(key):
                    raise ValueError("reported problem revision changed "+key)
                if key in issues and "reported" not in proof.flags:
                    raise ValueError("missing reported issue "+key)
                if expected:
                    references.setdefault(wanted[key][0],proof)
                elif status["args"]["action"]=="recheck" and files.get(key,[""])[0]!=clip:
                    raise ValueError("checked word no longer matches issued "+key)
                found+=1
            if n!=details["links"]:
                raise ValueError("missing receipts in "+home.name+" "+task)
        stats[home.name]=found
    finally:
        db.close()


def copy_once(path,dest,sha):
    if file_sha(path)!=sha:
        raise ValueError("different bytes under staged address")
    if dest.exists():
        if file_sha(dest)!=sha:
            raise ValueError("existing clip has a different hash "+dest.name)
        return False
    dest.parent.mkdir(parents=True,exist_ok=True)
    try:
        os.link(path,dest)
    except FileExistsError:
        if file_sha(dest)!=sha:
            raise
        return False
    except OSError:
        # Cross volume. Publish a fully written file; never replace a cache entry.
        tmp=dest.with_suffix("."+str(os.getpid())+".staging")
        put(tmp,path.read_bytes())
        if file_sha(tmp)!=sha:
            raise ValueError("staging copy failed")
        try:
            os.link(tmp,dest)
        finally:
            tmp.unlink(missing_ok=True)
    return True


def issued_index(base, meta, cache):
    if len(meta["files"])!=len(base):
        raise ValueError("wrong number of issued files")
    chain=hashlib.sha256()
    out={}
    for row in base:
        recipe,key=row[:2]
        sha,size=meta["files"][key]
        chain.update(bytes.fromhex(recipe)+bytes.fromhex(sha))
        if group(row[-1])=="english":
            continue
        path=cache/recipe[:2]/(recipe+".mp3")
        if recipe not in out:
            if path.stat().st_size!=size or file_sha(path)!=sha:
                raise ValueError("protected bytes changed "+key)
            out[recipe]=Proof(sha,path,EMPTY,())
        if out[recipe].sha!=sha:
            raise ValueError("non-unique protected audio "+key)
    if chain.hexdigest()!=meta["checksum"]:
        raise ValueError("untrusted list of protected files")
    return out


def reconcile(rows, base, current, proofs, references, cache):
    report=Counter()
    problems=[]
    triage=[]
    accepted=[]
    aliases=[]
    chain=hashlib.sha256()
    seen=set()
    for row in rows:
        recipe,key=row[:2]
        mode=group(row[-1])
        proof=proofs.get(key)
        ref=references.get(recipe)
        immutable=key in base and group(base[key][-1])!="english"
        if not ref:
            problems.append((key,"missing audio"))
            continue
        if immutable and current[key][0]!=ref.sha:
            problems.append((key,"protected bytes"))
            continue
        if immutable and mode=="korean":
            proof=ref
            report["unchangedKorean"]+=1
        elif not proof or proof.sha!=ref.sha:
            # Same pronunciation with different spelling, or a shared recipe
            # generated elsewhere. Evaluate against this position's actual bytes.
            aliases.append(dict(id=key,input=row[-1],sha=ref.sha,
                                source=ref.path.relative_to(Path.cwd()).as_posix()))
            continue
        if not (mode=="korean" and immutable):
            if not proof.receipt:
                problems.append((key,"no inspection"))
                continue
            report["checked-"+mode]+=1
            if immutable:
                report["unchangedWords"]+=1
            if proof.flags:
                triage.append([key,proof.receipt,list(proof.flags)])
                for flag in proof.flags:
                    report["flag-"+flag]+=1
        if recipe not in seen:
            seen.add(recipe)
            dest=cache/recipe[:2]/(recipe+".mp3")
            if file_sha(ref.path)!=ref.sha:
                problems.append((key,"missing or changed source"))
                continue
            if dest.exists() and dest!=ref.path and file_sha(dest)!=ref.sha:
                problems.append((key,"address already used"))
                continue
            if not dest.exists():
                accepted.append((ref.path,dest,ref.sha))
        chain.update(bytes.fromhex(recipe)+bytes.fromhex(ref.sha))
        report["linked"]+=1
        report["bytes"]+=ref.path.stat().st_size
    report.update(total=len(rows),missing=len(problems),needAliasQA=len(aliases),unique=len(seen),
                  flagged=len(triage),newFiles=len(accepted))
    return report,problems,triage,aliases,accepted,chain.hexdigest()


def run(plan, stage=False):
    candidate=read(local(plan["candidate"]))
    if stage and candidate.get("preview") is not False:
        raise ValueError("cannot stage a preview")
    output=local(plan["out"])
    issuer=read(local(plan["guard"]))
    meta=read(local(plan["issued"]))
    cache=local(issuer["cache"])
    if issuer["sha256"]!=meta["catalog"] or meta["checksum"]!=issuer["checksum"] or \
            candidate["issued"]!=issuer["sha256"] or meta["counts"]!=issuer["counts"]:
        raise ValueError("voice plan targets a different previous edition")
    base=checked_rows(issuer)
    after=checked_rows(candidate)
    changes=planned_changes(base,after,issuer,candidate)
    if candidate["preview"]:
        changes.pop("missing")
    if any(changes.values()) or len(after)!=candidate["links"]:
        raise ValueError("protected key, missing key or unconverted clip")
    by_key={r[1]:r for r in base}
    wanted={r[1]:r for r in after}
    stats={}
    proofs={}
    with ExitStack() as locks:
        locks.enter_context(exclusive(output))
        refs=issued_index(base,meta,cache)
        for job in plan["batches"]:
            if not re.fullmatch("[A-Za-z0-9_-]+",job):
                raise ValueError("invalid batch name")
            home=local(".local/batches/"+job)
            locks.enter_context(exclusive(home))
            load_batch(home,wanted,proofs,refs,meta["files"],stats,plan.get("issues",{}))
        report,problems,triage,aliases,items,chain=reconcile(after,by_key,meta["files"],proofs,refs,cache)
        for key,version in plan.get("issues",{}).items():
            if not version or key not in proofs or "reported" not in proofs[key].flags:
                problems.append((key,"unexamined feedback"))
        report["missing"]=len(problems)
        report["replacedExamples"]=candidate.get("replaced",0)
        complete=not problems and not aliases and report["linked"]==report["total"]
        if complete and stage:
            with exclusive(cache):
                for args in items:
                    copy_once(*args)
        put(output/"unresolved.json",problems)
        put(output/"alias-clips.json",aliases)
        alias_plan=dict(catalog=(output/"alias-clips.json").relative_to(Path.cwd()).as_posix(),
                        sha256=file_sha(output/"alias-clips.json"),links=len(aliases))
        put(output/"alias-plan.json",alias_plan)
        put(output/"triage.jsonl","".join(packed(r)+"\n" for r in triage).encode())
        result=dict(summary=dict(report),batches=stats,catalog=candidate["sha256"],complete=complete,
                    digest=chain if complete else None,preview=candidate["preview"],staged=complete and stage,
                    humanReviewed=0)
        put(output/"summary.json",result)
        print(packed(result))
        if not complete:
            raise ValueError("check unresolved.json and alias-plan.json in "+str(output))


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("plan")
    parser.add_argument("--stage",action="store_true")
    args=parser.parse_args()
    run(read(local(args.plan)),args.stage)
