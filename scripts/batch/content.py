"""Compare issued items by stable sense ID. Never write an editorial approval."""
from __future__ import annotations

import itertools
import json
import re
from collections import defaultdict, Counter
from pathlib import Path

from ledger import digest, file_sha, packed, put, read
from voice import local


def read_catalog(plan):
    path = local(plan["catalog"])
    if plan["sha256"]!=file_sha(path):
        raise ValueError("snapshot has changed")
    details = read(path)
    rows = details["rows"]
    keyed = {row["id"]:row for row in rows}
    if details["schema"]!=1 or len(keyed)!=len(rows) or len(rows)!=plan["issued"] or not rows:
        raise ValueError("unrecognized or incomplete content")
    return details, keyed


def index_rows(rows):
    prompts, answer_sets, linked = defaultdict(list),defaultdict(list),{}
    for i in rows.values():
        if i["level"]<=2:
            prompts[i["group"]].append([i["id"],i["en"],i["answers"]])
            for a in i["answers"]:
                answer_sets[a.casefold()].append(i["id"])
    for key,i in rows.items():
        if i["level"]<=2:
            linked[key] = digest([sorted(prompts[i["group"]]),
                              [sorted(answer_sets[a.casefold()]) for a in i["answers"]]])
    return prompts, linked


def conflicts(prompts):
    out = {}
    for key,group in prompts.items():
        if len(group)<2:
            continue
        # Compare the entire strict P02 answer key, even for two cards
        # that already accept each other's headword. Never add answers here.
        canon = {word for _,en,answers in group for word in [en,*answers]}
        rejected = {i:sorted(canon-set(answers)) for i,_,answers in group}
        missing = {i:bad for i,bad in rejected.items() if bad}
        if missing:
            out[key] = missing
    return out


def noun_families(rows):
    """Flag overlapping glosses across singular/plural and joined forms.
    This is a review signal, not a change to a user's answers or progress.
    """
    forms = defaultdict(list)
    for row in rows.values():
        if row["level"] != 1 or row.get("alias") or row.get("part") != "명사":
            continue
        stem = re.sub(r"[\s-]", "", row["en"].casefold())
        glosses = {re.sub(r"[\s~∼]", "", word) for word in row["meanings"]}
        forms[stem].append((row["id"], row["en"], glosses))
    found = {}
    for stem, group in forms.items():
        variants = [stem, stem+"s", stem+"es"]
        if stem.endswith("y"):
            variants.append(stem[:-1]+"ies")
        if stem.endswith(("f","fe")):
            variants.append(stem.rsplit("f",1)[0]+"ves")
        for variant in variants:
            for a, left, glosses in group:
                for b, right, more in forms.get(variant, ()):
                    shared = sorted(glosses & more)
                    if left.casefold()!=right.casefold() and shared:
                        found[tuple(sorted([a,b]))] = shared
    return found


def compare(old, rows, allowed):
    errors = []
    if set(old)-set(rows):
        errors.extend({"id":key,"reason":"missing progress key"} for key in sorted(set(old)-set(rows)))
    for k,i in rows.items():
        before = old.get(k)
        if i.get("alias") and (i["alias"] not in rows or i["alias"]==k or rows[i["alias"]].get("alias")):
            errors.append({"id":k,"reason":"alias does not resolve"})
        if i.get("alias") and (not before or before.get("alias")!=i["alias"]):
            errors.append({"id":k,"reason":"new duplicate"})
        if before and (i["level"]!=before["level"] or i["edition"]<before["edition"]):
            errors.append({"id":k,"reason":"changed level or regressed edition"})
        if before and i["level"]<=2:
            fields = ["iid","en","ko","primary"]
            if any(i.get(f)!=before.get(f) for f in fields):
                errors.append({"id":k,"reason":"changed saved identity"})
            if not set(before["answers"]).issubset(i["answers"]) or not set(before["meanings"]).issubset(i["meanings"]):
                errors.append({"id":k,"reason":"removed accepted answer"})
        if before and i["level"]>=3 and (i["en"],i["ko"])!=(before["en"],before["ko"]) and i["edition"]<=before["edition"]:
            errors.append({"id":k,"reason":"missing historic lesson edition"})
    old_nouns = noun_families(old)
    for ids, shared in noun_families(rows).items():
        if shared != old_nouns.get(ids):
            errors.append({"id":ids[0],"other":ids[1],"reason":"overlapping noun forms","glosses":shared})
    original = conflicts(index_rows(old)[0]) if old else {}
    groups, deps = index_rows(rows)
    collisions = conflicts(groups)
    for k,selections in collisions.items():
        if selections!=original.get(k) and allowed.get(k)!=digest(selections):
            errors.append({"id":k,"reason":"new cross-card grading conflict","rejected":selections})
    return errors, collisions, deps


def inspect(r):
    problems = []
    if r["state"]!="verified" or not r["proof"]:
        problems.append("needs editorial or linked evidence")
    if not 0<=r["grade"]<=6 or not 1<=r["level"]<=8 or not r["en"].strip() or not re.search("[가-힣]",r["ko"]):
        problems.append("invalid study fields")
    if r["level"]<=2:
        if r["record"]!=r["id"]:
            problems.append("saved sense no longer resolves")
        if not r["valid"] or not r["group"] or not all(s.strip() for s in [*r["meanings"],*r["answers"]]):
            problems.append("rejected or empty registered answer")
        if any(len(set(r[k]))!=len(r[k]) for k in ("answers","meanings")):
            problems.append("duplicate registered answer")
        if r["level"]==1 and (not r.get("part") or not r.get("ipa") or
              not r.get("example") or not r.get("translation")):
            problems.append("word is missing pronunciation, part, example or translation")
    return problems


def write_rows(path,rows):
    put(path,b"".join((packed(row)+"\n").encode() for row in rows))


def run(flow):
    plan = read(local(flow.args.plan))
    data,rows = read_catalog(plan)
    old = {}
    if plan.get("previous"):
        info = read(local(plan["previous"]))
        if plan.get("priorHash")!=info["sha256"]:
            raise ValueError("previous edition not pinned")
        _,old = read_catalog(info)
    folder = flow.home/"reports"
    reports = plan.get("issues",{})
    issues = {k:v["revision"] for k,v in reports.items()}
    errors, collisions, deps = compare(old,rows,plan.get("adjudicated",{}))
    errors.extend({"id":k,"reason":"orphaned receipt"} for k in data["orphaned"])
    for k,r in reports.items():
        expected = digest([rows[k],r["revision"],deps.get(k)]) if k in rows else None
        if not r["revision"] or not r.get("reason") or not expected or r.get("resolution")!=expected:
            errors.append({"id":k,"reason":"requires specific report review","fingerprint":expected})
    write_rows(folder/"integrity.jsonl",errors)
    put(folder/"grading-groups.json",collisions)
    def changed(i):
        p = old.get(i["id"])
        return ("first" if not old else "added" if not p else
                "edited" if p["stamp"]!=i["stamp"] else
                "linked" if p["linked"]!=i["linked"] else
                "grading" if p.get("answers")!=i.get("answers") or p.get("prompt")!=i.get("prompt")
                else "retained")
    changes = {k:changed(i) for k,i in rows.items()}
    write_rows(folder/"changes.jsonl",({"id":k,"kind":c,"grade":rows[k]["grade"],"level":rows[k]["level"]}
                                      for k,c in changes.items() if c not in ("first","retained")))
    grades = []
    for g in range(7):
        group = [i for i in rows.values() if i["grade"]==g and not i.get("alias")]
        grades.append(dict(grade=g,words=sum(i["level"]==1 for i in group),
            phrases=sum(i["level"]==2 for i in group),sentences=sum(i["level"]>=3 for i in group),
            total=len(group),editorial=sum(i["state"]=="verified" and i["proof"] for i in group)))
    put(folder/"coverage.json",dict(issued=len(rows),unique=sum(g["total"] for g in grades),
        changes=Counter(changes.values()),integrityErrors=len(errors),collisions=len(collisions),grades=grades))
    units = [dict(id=k,input=[k,digest(i)],deps=deps.get(k)) for k,i in rows.items()]
    def verify(unit,h,proof):
        return proof==dict(input=unit["input"][1],passed=True) and h==digest(proof)
    def validate(todo):
        group = iter(todo.items())
        while batch := list(itertools.islice(group,flow.args.size)):
            checks = []
            for fp,rec in batch:
                findings = inspect(rows[rec["id"]])
                if findings:
                    checks.append((fp,"error","",dict(error=" / ".join(findings))))
                else:
                    evidence = dict(input=rec["input"][1],passed=True)
                    checks.append((fp,"done",digest(evidence),evidence))
            yield checks
    rules = dict(version="sense-1",inspector=file_sha(Path(__file__)),tools=data["tools"])
    flow.run("content",units,rules,verify,validate,issues=issues)
    if errors:
        raise ValueError(f"{len(errors)} blocking integrity errors in reports/integrity.jsonl")
