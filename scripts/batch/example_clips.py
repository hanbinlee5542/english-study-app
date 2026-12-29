"""Propose retirements for reviewed, replaced word examples, never for isolated words."""
import argparse
import base64
import gzip
import hashlib
import json

from content import read_catalog
from guard import checked_rows
from ledger import file_sha, put, read
from voice import local


def example_index(folder):
    info = read(folder / "input.json")
    source = folder / "links.ndjson.gz"
    if info["pending"] or info["orphaned"] or file_sha(source) != info["links"]:
        raise ValueError("unverified material or changed reading graph")
    _, rows = read_catalog(info)
    examples = {}
    with gzip.open(source, "rt", encoding="utf8") as infile:
        for line in infile:
            key, _, fields, *_ = json.loads(line)
            row = rows[key]
            raw = json.dumps(fields, separators=(",", ":"), ensure_ascii=False).encode()
            linked = base64.urlsafe_b64encode(hashlib.sha256(raw).digest()).decode()[:16]
            if not row["proof"] or row["state"] != "verified" or linked != row["linked"]:
                raise ValueError("unverified reading " + key)
            if row["level"] != 1:
                continue
            sentence, notes, links = fields[4][1]
            if row["example"] != sentence or key in examples:
                raise ValueError("inconsistent word example " + key)
            clips = {sentence}
            clips.update(n["short"] for n in notes)
            clips.update(t[0] for t in links if t[1])
            examples[key] = (sentence, {"en:" + s for s in clips})
    if len(examples) != sum(r["level"] == 1 for r in rows.values()):
        raise ValueError("missing word examples")
    return examples


def replacements(old, new, catalog, missing):
    # Every former use of this key must have been replaced. A separate
    # comparison to the full live catalog catches any remaining references.
    pending = set(missing)
    lookup = {row[1]:row for row in catalog}
    found = {}
    for key, (sentence, clips) in old.items():
        for name in clips & pending:
            if key not in new or new[key][0] == sentence or name in new[key][1]:
                raise ValueError("example still needs " + name)
            if not lookup[name][-1].startswith("us4:"):
                raise ValueError("protected audio " + name)
            found[name] = [name, lookup[name][0], key, "en:" + new[key][0]]
    if set(found) != pending or len(pending) != len(missing):
        raise ValueError("unexplained missing clips " + str(sorted(pending - set(found))[:5]))
    return [found[key] for key in sorted(found)]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("before", "after", "guard", "changes", "output"):
        parser.add_argument(arg, type=local)
    args = parser.parse_args()
    guard, changes = read(args.guard), read(args.changes)
    if args.output.exists() or changes["issued"] != guard["sha256"] or changes["protectedChanges"]:
        raise ValueError("check baseline, protected audio and destination")
    guard["examples"] = replacements(example_index(args.before), example_index(args.after),
                                     checked_rows(guard), changes["missing"])
    put(args.output, guard)
    print(len(guard["examples"]), "example links to review in", args.output.name)
