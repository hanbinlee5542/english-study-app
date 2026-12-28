"""Finite local batch runner, usable with or without a terminal. No account access."""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
import traceback
from pathlib import Path

from ledger import Ledger, digest, exclusive, file_sha, packed, put, read


class Flow:
    def __init__(self,root,args):
        self.args=args
        self.home=root
        self.ledger=Ledger(root)
        self.pid=os.getpid()
        self.start=time.time()
        self.log=root/"run.jsonl"
        self.data={"pid":self.pid,"start":self.start,"args":vars(args),"python":sys.executable,
                   "cwd":str(Path.cwd()),"phases":{},"state":"active"}

    def event(self,state,**fields):
        self.data.update(state=state,updated=time.time())
        put(self.home/"status.json",self.data)
        line=dict(pid=self.pid,time=time.time(),state=state,**fields)
        with self.log.open("a",encoding="utf8") as f:
            f.write(packed(line)+"\n")
        print(packed(line),flush=True)

    def run(self,task,items,rules,verify,batches,issues=None,dependencies=None,allow_partial=False):
        ledger=self.ledger
        self.data["stage"]=task
        self.event("planning",stage=task)
        pending=ledger.plan(task,items,rules,verify,issues,dependencies)
        state=ledger.progress(task)
        self.data["phases"][task]=state
        self.event("running",**state)
        try:
            for results in batches(pending.copy()):
                if not results:
                    raise ValueError("producer returned an empty batch")
                for key,kind,output,evidence in results:
                    unit=pending.pop(key)
                    if kind=="done" and not verify(unit,output,evidence):
                        raise ValueError("invalid receipt: "+unit["id"])
                state=ledger.finish(task,results)
                self.data["phases"][task]=state
                self.event("running",**state)
                if (self.home/"pause").exists():
                    self.event("paused",**state)
                    raise SystemExit(3)
        finally:
            state=ledger.export(task,self.home/"reports")
            self.data["phases"][task]=state
        if pending or state["ids"].get("pending") or state["ids"].get("error"):
            self.event("stage-incomplete",**state)
            if allow_partial and not pending and not state["ids"].get("pending"):
                return False
            raise RuntimeError("unverified units for "+task)
        self.event("stage-complete",**state)
        return True

    def close(self):
        self.ledger.close()


def sample(flow):
    a=flow.args
    # The fixture uses real disk writes and separate, independently versioned
    # production and inspection stages. It never uses the production sound cache.
    records=[dict(id="sample-%04d"%n,input={"ordinal":n,"text":"word "+str(n)}) for n in range(a.count)]
    out=flow.home/"sample"
    def produce(todo):
        for key,rec in todo.items():
            path=out/(key+".json")
            material=rec["input"]
            if not path.exists() or path.read_bytes()!=(packed(material)+"\n").encode():
                put(path,material)
                with (flow.home/"produced.txt").open("a",encoding="utf-8") as f:
                    f.write(key+"\n")
            if a.delay:
                time.sleep(a.delay)
            yield [(key,"done",file_sha(path),dict(file=path.name))]
    flow.run("make",records,"sample-1",
             lambda row,h,p: file_sha(out/p["file"])==h and read(out/p["file"])==row["input"],produce)
    def inspect(todo):
        for key,rec in todo.items():
            if a.delay:
                time.sleep(a.delay/4)
            data=read(out/rec["deps"])
            if digest(data)!=digest(rec["input"]):
                raise ValueError("unexpected fixture bytes")
            yield [(key,"done",digest(data),dict(equal=True))]
    for r in records:
        r["deps"]=digest(["make","sample-1",r["input"],None,[],None])+".json"
    flow.run("inspect",records,"sample-2",lambda r,h,p:p["equal"] and digest(r["input"])==h,inspect)


def current(root,export=False):
    path=root/"status.json"
    state=read(path) if path.exists() else {}
    try:
        with exclusive(root):
            live=False
            if export:
                db=Ledger(root,"ro")
                try:
                    for task, in db.db.execute("select task from work").fetchall():
                        db.export(task,root/"reports")
                finally:
                    db.close()
    except RuntimeError:
        live=True
    if not live and state.get("state") in ("planning","running","active","stage-complete","stage-incomplete"):
        state["state"]="interrupted"
    state["locked"]=live
    if (root/"jobs.sqlite3").exists():
        db=Ledger(root,"ro")
        try:
            state["saved"]={t:db.progress(t) for t, in db.db.execute("select task from work")}
        finally:
            db.close()
    print(packed(state))


def args_for_job():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("action",choices=["sample","voice","guard","content","recheck","aliases","status","export","resume"])
    p.add_argument("--dir",required=True)
    p.add_argument("--plan")
    p.add_argument("--count",type=int,default=12)
    p.add_argument("--delay",type=float,default=0.0)
    p.add_argument("--size",type=int,default=64)
    p.add_argument("--jobs",type=int,default=2)
    p.add_argument("--cuda",action="store_true")
    args=p.parse_args()
    path=Path(args.dir).resolve()
    # Receipts, input staging and lock must never be in tracked app output.
    if not path.is_relative_to(Path(".local").resolve()) or path==Path(".local").resolve():
        p.error("choose a dedicated .local subdirectory")
    if args.action=="resume":
        saved=read(path/"status.json")
        args=argparse.Namespace(**saved["args"])
        if Path(args.dir).resolve()!=path or args.action not in ("sample","voice","guard","content","recheck","aliases"):
            p.error("wrong resume directory")
    if args.size<1 or args.jobs<1 or args.delay<0 or args.count<1:
        p.error("size, count, delay or jobs")
    return path,args


def main():
    root,args=args_for_job()
    if args.action in ("status","export"):
        return current(root,args.action=="export")
    with exclusive(root):
        if (root/"pause").exists():
            raise SystemExit("Pause requested. Remove only this job's pause file to resume.")
        f=Flow(root,args)
        try:
            f.event("active",action=args.action)
            if args.action=="sample":
                sample(f)
            elif args.action=="voice":
                from voice import run
                run(f)
            elif args.action=="guard":
                from guard import run
                run(f)
            elif args.action=="recheck":
                from recheck import run
                run(f)
            elif args.action=="aliases":
                from aliases import run
                run(f)
            elif args.action=="content":
                from content import run
                run(f)
            else:
                raise ValueError("unknown action")
            f.event("complete",seconds=round(time.time()-f.start,2))
        except (Exception,KeyboardInterrupt) as e:
            f.event("interrupted" if isinstance(e,KeyboardInterrupt) else "failed",reason=str(e)[:350])
            traceback.print_exc()
            return 1
        finally:
            f.close()
    return 0


if __name__=="__main__":
    sys.exit(main())
