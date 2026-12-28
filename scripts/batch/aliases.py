"""Recheck a shared file under another position's word or sentence."""
from ledger import digest, file_sha, put, read
from voice import file_for, group, local, setup


def run(flow):
    from assemble import copy_once
    plan=read(local(flow.args.plan))
    src=local(plan["catalog"])
    if file_sha(src)!=plan["sha256"]:
        raise ValueError("shared clip selection changed")
    rows=read(src)
    if not rows or len(rows)!=plan["links"] or len({r["id"] for r in rows})!=len(rows):
        raise ValueError("empty or duplicated shared IDs")
    issues=plan.get("issues",{})
    if set(issues)-{r["id"] for r in rows}:
        raise ValueError("missing reported position")
    setup()
    from hearing import inspect_clips, preflight
    checks=preflight(flow.args.cuda)
    put(flow.home/"source.json",plan)
    for mode in ("word","english","korean"):
        clips,records={},[]
        for row in rows:
            recipe=row["input"]
            if group(recipe)!=mode:
                continue
            name,sha=row["id"],row["sha"]
            if name[:3]!=("ko:" if mode=="korean" else "en:"):
                raise ValueError("wrong language")
            fp=digest(recipe.encode())
            src=local(row["source"])
            dest=file_for(flow.home,fp,sha)
            copy_once(src,dest,sha)
            records.append(dict(id=name,input=recipe))
            clips[name]=fp,sha
        if records:
            inspect_clips(flow,mode,records,clips,checks,{k:v for k,v in issues.items() if k in clips})
