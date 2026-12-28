"""Restartable local work receipts. The work unit and its checked output are distinct."""
from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import time
from contextlib import contextmanager
from pathlib import Path


def packed(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def digest(value):
    if not isinstance(value, bytes):
        value = packed(value).encode()
    return hashlib.sha256(value).hexdigest()


def file_sha(path):
    with Path(path).open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def put(path, data):
    """Publish a completed file from the same volume. Never expose partial bytes."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(f"{path.name}.{os.getpid()}.tmp")
    with temp.open("wb") as f:
        f.write(data if isinstance(data, bytes) else (packed(data) + "\n").encode())
        f.flush()
        os.fsync(f.fileno())
    for delay in (0, .05, .15, .5):
        time.sleep(delay)
        try:
            os.replace(temp, path)
            return
        except PermissionError:
            if delay == .5:
                raise


def read(path):
    return json.loads(Path(path).read_text("utf-8-sig"))


@contextmanager
def exclusive(directory):
    """Use an OS lock, automatically released on a hard kill, even with a stale PID file."""
    directory = Path(directory)
    directory.mkdir(parents=True, exist_ok=True)
    with (directory/"writer.lock").open("a+b") as f:
        if f.seek(0, 2) == 0:
            f.write(b".")
            f.flush()
        f.seek(0)
        try:
            if os.name == "nt":
                import msvcrt
                msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as e:
            raise RuntimeError("Another batch already owns this workspace") from e
        yield


class Ledger:
    """One writer per workspace. Index every logical ID, share work only by full input."""
    def __init__(self, home, mode="rw"):
        self.home = Path(home)
        self.home.mkdir(parents=True, exist_ok=True)
        self.db = sqlite3.connect((self.home/"jobs.sqlite3").resolve().as_uri() +
                                  ("?mode=ro" if mode == "ro" else ""), uri=True, timeout=25)
        self.db.row_factory = sqlite3.Row
        if mode == "ro":
            return
        self.db.executescript("""
          PRAGMA journal_mode=WAL;
          PRAGMA synchronous=FULL;
          CREATE TABLE IF NOT EXISTS units(
            task TEXT, id TEXT, fingerprint TEXT, value TEXT, PRIMARY KEY(task,id));
          CREATE INDEX IF NOT EXISTS unit_fp ON units(task,fingerprint);
          CREATE TABLE IF NOT EXISTS proofs(
            task TEXT, fingerprint TEXT, state TEXT, output TEXT, proof TEXT, signature TEXT, checked REAL,
            PRIMARY KEY(task,fingerprint));
          CREATE TABLE IF NOT EXISTS queue(
            task TEXT, id TEXT, fingerprint TEXT, state TEXT, cause TEXT, PRIMARY KEY(task,id));
          CREATE INDEX IF NOT EXISTS todo ON queue(task,fingerprint);
          CREATE INDEX IF NOT EXISTS work_status ON queue(task,state,fingerprint);
          CREATE TABLE IF NOT EXISTS work(
            task TEXT PRIMARY KEY, plan TEXT, details TEXT, started REAL);
        """)

    def close(self):
        self.db.close()

    def plan(self, task, items, rules, verify, issues=None, dependencies=None):
        """Changed dependency closure and reported IDs invalidate the corresponding evidence.
        'issues' is a map of IDs to report revisions, not a list of permanently invalid IDs.
        Verify every reused artefact, including previously shared renderings.
        """
        issues = issues or {}
        if not items or not isinstance(issues, dict):
            raise ValueError("empty plan or invalid report list")
        if len({i["id"] for i in items}) != len(items) or not all(isinstance(i["id"],str) and i["id"] for i in items):
            raise ValueError("invalid or duplicate logical IDs")
        keys = {i["id"] for i in items}
        if set(issues)-keys:
            raise ValueError("unknown report ID")
        dependencies = dependencies or {}
        memo, active = {}, set()
        lookup = {i["id"]:i for i in items}

        def fp(id_):
            if id_ in memo:
                return memo[id_]
            if id_ in active or id_ not in lookup:
                raise ValueError("cyclic or missing dependency: " + id_)
            active.add(id_)
            i = lookup[id_]
            deps = [(k, fp(k)) for k in sorted(set(dependencies.get(id_, ())))]
            key = digest([task, rules, i["input"], i.get("deps"), deps, issues.get(id_)])
            active.remove(id_)
            memo[id_] = key
            return key
        for k in keys:
            fp(k)
        signature = digest([task, rules, sorted(memo.items())])
        by_key, todo, done, reason = {}, {}, {}, {}
        with self.db as db:
            previous = {row["id"]:row["fingerprint"] for row in db.execute(
                "select id,fingerprint from units where task=?", (task,))}
            db.execute("delete from units where task=?", (task,))
            db.execute("delete from queue where task=?", (task,))
            for item in items:
                id_ = item["id"]
                key = memo[id_]
                db.execute("insert into units values(?,?,?,?)", (task,id_,key,packed(item)))
                if key not in by_key:
                    row = db.execute("select * from proofs where task=? and fingerprint=?", (task,key)).fetchone()
                    reuse = False
                    if row and row["state"] == "done":
                        try:
                            signed = digest([key, row["output"], row["proof"]])
                            reuse = signed == row["signature"] and verify(item, row["output"], json.loads(row["proof"]))
                        except (OSError, ValueError, KeyError, TypeError):
                            reuse = False
                    by_key[key] = reuse
                    if not reuse:
                        todo[key] = item
                        reason[key] = ("reported" if id_ in issues else "new" if id_ not in previous else
                                       "changed" if previous[id_] != key else "unverified")
                    else:
                        done[key] = id_
                state = "reused" if by_key[key] else "pending"
                db.execute("insert into queue values(?,?,?,?,?)",
                           (task,id_,key,state,reason.get(key,"valid evidence")))
            db.execute("insert or replace into work values(?,?,?,?)",
                       (task,signature,packed({"rules":rules,"unique":len(by_key),"links":len(items),
                         "removed":sorted(set(previous)-keys)}),time.time()))
        self.progress(task)
        return todo

    def finish(self, task, records):
        # A batch can die after publishing its files and before committing receipts.
        # The producer validates those files on resume, without synthesizing twice.
        with self.db as db:
            for key, state, output, proof in records:
                if state not in ("done","error"):
                    raise ValueError("unknown receipt status")
                encoded = packed(proof)
                sig = digest([key,output,encoded])
                db.execute("insert or replace into proofs values(?,?,?,?,?,?,?)",
                           (task,key,state,output,encoded,sig,time.time()))
                query = db.execute("update queue set state=?,cause=? where task=? and fingerprint=?",
                                   (state, str(proof.get("error",""))[:240],task,key))
                if not query.rowcount:
                    raise ValueError("receipt is outside this plan")
        return self.progress(task)

    def progress(self,task):
        q = "select state,count(*) n,count(distinct fingerprint) k from queue where task=? group by state"
        counts = self.db.execute(q,(task,)).fetchall()
        row = self.db.execute("select plan,started from work where task=?", (task,)).fetchone()
        if not row:
            return {}
        return dict(task=task, plan=row["plan"], seconds=round(time.time()-row["started"],2),
                    total=sum(r["n"] for r in counts), unique=sum(r["k"] for r in counts),
                    ids={r["state"]:r["n"] for r in counts}, jobs={r["state"]:r["k"] for r in counts})

    def export(self,task,folder):
        folder=Path(folder)
        folder.mkdir(parents=True,exist_ok=True)
        report=self.progress(task)
        for group, states in (("complete",("done","reused")),("failed",("error",)),("pending",("pending",))):
            rows=self.db.execute("select id,fingerprint,state,cause from queue where task=? and state in ("+
                                 ",".join("?" for _ in states)+") order by id",(task,*states))
            put(folder/(task+"-"+group+".jsonl"),b"".join((packed(dict(row))+"\n").encode() for row in rows))
        put(folder/(task+"-summary.json"),report)
        return report
