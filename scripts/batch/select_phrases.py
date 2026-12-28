"""Choose only clean retakes with TWO matching decodes, using pinned evidence.
The output is a *local suggestion* file. Publication and staging are separate.
"""
import argparse
import json
import re
from collections import Counter

from ledger import digest, exclusive, file_sha, packed, put, read
from transcripts import collect
from voice import local


def compare_pair(original,new):
    checks=new
    prior=original
    if (original["id"]!=new["id"] or original["recipe"]==new["recipe"]
            or original["audio"]==new["audio"]):
        raise ValueError("not a different reading of the same line")
    if any(checks["diff"]) or checks["flags"]:
        return "still-different"
    if not any(prior["diff"]) or prior["kind"]=="signal-or-feedback":
        return "unnecessary"
    return "candidate"


def select(folder,job):
    root=local(folder)
    recipe=read(root/'origins.json')
    base=local(recipe['source'])
    summary=read(base/'summary.json')
    catalog=read(root/'plan.json')
    if not re.fullmatch(r'[\w-]+',job):
        raise ValueError('invalid batch name')
    home=local('.local/batches/'+job)
    if (summary['receipts']!=recipe['pins'] or summary['differences']!=file_sha(base/'differences.jsonl')
           or file_sha(local(catalog['catalog']))!=recipe['sha256'] or catalog['sha256']!=recipe['sha256']):
        raise ValueError("stale plan")
    prior={x["id"]:x for x in map(json.loads,(base/'differences.jsonl').read_text("utf-8").splitlines())}
    actual={}
    expected={key:value for _,key,value in read(local(catalog['catalog']))}
    with exclusive(home):
        if read(home/'source.json')!=catalog:
            raise ValueError("batch does not match proposal")
        count=collect(home,job,expected,actual)
    if count!=len(recipe['rows']) or len(actual)!=len(expected) or count!=catalog["links"]:
        raise ValueError("missing audio evidence")
    chosen=[]
    ignored=[]
    counts=Counter()
    reasons=Counter()
    for key,mode,before,after,ref in recipe['rows']:
        entry=prior[key]
        if entry['recipe']!=before or entry['receipt']!=ref or after!=actual[key]['recipe']:
            raise ValueError("changed selection input "+key)
        choice=compare_pair(entry,actual[key])
        if choice=='candidate':
            chosen.append([key,mode,before,after,ref,actual[key]["receipt"]])
            counts[mode]+=1
        else:
            ignored.append([key,choice,mode,actual[key]["flags"],actual[key]["asr"]])
            reasons[choice]+=1
    with exclusive(root):
        put(root/'picks.json',chosen)
        put(root/'unselected.json',ignored)
        info=dict(chosen=len(chosen),byMode=dict(counts),excluded=dict(reasons),
                  job=job,pins=recipe["pins"],total=count,version=file_sha(__file__),picks=digest(chosen))
        put(root/'selection.json',info)
    print(packed(info))


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("folder")
    p.add_argument("job")
    args=p.parse_args()
    select(args.folder,args.job)
