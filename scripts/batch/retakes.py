"""Plan local alternatives. No automatic selection and no change to prior files."""
import argparse
import sys
from ledger import digest,file_sha,put,read
from voice import SCRIPTS, catalog, local

sys.path.insert(0,str(SCRIPTS))


def variants(ipa):
    # Vary only prosodic boundaries. Keep voice, model, phonemes and speed.
    from ipa_voice import phones
    p=phones(ipa)
    plain=p.removesuffix(".")
    samples={"pause":"… "+p,"end":plain,"tail":plain+"…","clear":plain+"!","breath":", "+p}
    if "ʧ" in p:
        samples["release"]=p.replace("ʧ","tʃ")
        samples["release-pause"]="… "+samples["release"]
    if "ʤ" in p:
        samples["release"]=p.replace("ʤ","dʒ")
    if ipa.startswith(("s","f","h","t","k","b","p")):
        samples["space"]=" "+p
    for label,value in samples.items():
        if value.strip('.') and len(value)>1:
            yield label,"ipa3-phones:"+value
    if p.startswith("fˈ"):
        yield "unvoice","ipa3-f:"+ipa


def boundaries(ipa):
    # Syllable boundaries can disappear in short exclamations or compounds.
    # Explicit short rests are alternatives, not changes to the study IPA.
    from ipa_voice import phones
    raw=phones(ipa)
    if "ˌ" not in raw or "ˈ" not in raw:
        return
    at=max(raw.index("ˌ"),raw.index("ˈ"))
    before,after=raw[:at],raw[at:]
    for marker,token in [("break"," "),("short","—"),("small",","),("slow",", ")]:
        yield marker,"ipa3-phones:"+before+token+after
    if before[-1] in "AIOWYiuæɑɔəɛɜɪʊʌ":
        yield "stop","ipa3-phones:"+before+"ʔ"+after


def plan(source,output,picks,pairs=False,segments=False):
    folder=local(output)
    entries=catalog(read(local(source)))
    selected={entry["id"][3:]:entry["input"] for entry in entries}
    jobs=[]
    for word in picks:
        recipe=selected[word]
        if not recipe.startswith("ipa3:"):
            raise ValueError("expected unmodified IPA for "+word)
        ipa=recipe[5:]
        options=(("first","ipa3-first:"+ipa),("second","ipa3-second:"+ipa),
                 ("lead","ipa3-after-word:"+ipa),("after","ipa3-after-us:"+ipa)) if pairs else variants(ipa)
        if segments:
            options=boundaries(ipa)
        for kind,source_key in options:
            jobs.append([digest(source_key.encode()),"en:"+word+"|take-"+kind,source_key])
    if not jobs or len(set(row[1] for row in jobs))!=len(jobs):
        raise ValueError("empty or duplicate retakes")
    target=folder/"variants.json"
    put(target,jobs)
    put(folder/"plan.json",dict(catalog=output+"/variants.json",sha256=file_sha(target),links=len(jobs)))
    print(len(picks),"inputs,",len(jobs),"K3 variants")


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source")
    p.add_argument("output")
    p.add_argument("word",nargs="+")
    modes=p.add_mutually_exclusive_group()
    modes.add_argument("--pairs",action="store_true")
    modes.add_argument("--segments",action="store_true")
    a=p.parse_args()
    plan(a.source,a.output,a.word,a.pairs,a.segments)
