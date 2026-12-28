"""Read-only follow-up to signal and decoder checks, never a listening verdict.

Report differences in both decodes even when the whole-sentence CER is low.
Keep the original decoder data and its receipt. Do not accept homophones,
correct the target to match the transcript, or change the shipped grade.
"""
import argparse
import json
import re
import unicodedata
from collections import Counter
from difflib import SequenceMatcher

from assemble import model_rules, stream
from ledger import Ledger, digest, exclusive, file_sha, packed, put, read
from voice import local

VERSION = 'transcript-1'
SMALL = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = ['','']+'twenty thirty forty fifty sixty seventy eighty ninety'.split()
ORDINAL = dict(zip('one two three five eight nine twelve'.split(),
                   'first second third fifth eighth ninth twelfth'.split()))


def cardinal(n):
    if n<20:
        return SMALL[n]
    if n<100:
        return TENS[n//10]+(' '+SMALL[n%10] if n%10 else '')
    for scale,name in [(1000000,'million'),(1000,'thousand'),(100,'hundred')]:
        if n>=scale:
            a,b=divmod(n,scale)
            return cardinal(a)+' '+name+(' '+cardinal(b) if b else '')


def replace_number(match):
    symbol,number,decimals,suffix=match.groups()
    if len(number)>1 and number[0]=='0':
        return match[0]
    value=int(number.replace(',',''))
    words=cardinal(value)
    if symbol=='$':
        if (decimals and decimals!='.00') or suffix:
            return match[0]
        return words+(' dollar' if value==1 else ' dollars')
    if decimals:
        return match[0]
    if suffix=='%':
        return words+' percent'
    if suffix:
        last=words.split()[-1]
        ordinal=ORDINAL.get(last,last[:-1]+'ieth' if last.endswith('y') else last+'th')
        if not ordinal.endswith(suffix):
            return match[0]
        return words[:-len(last)]+ordinal
    return words


def tokens(text):
    s=unicodedata.normalize('NFKC',text).lower().replace('’',"'")
    s=re.sub(r'\b(1[0-2]|[1-9]):00(?![\w:])',lambda m:cardinal(int(m[1]))+" o'clock",s)
    s=re.sub(r'(?<![\w$.:])(\$?)(\d{1,3}(?:,\d{3})+|\d{1,8})(\.[0-9]+)?(%|st|nd|rd|th)?(?!\w|\.\d|:\d|,\d)',replace_number,s)
    return re.findall(r"[a-zé]+(?:'[a-z]+)*|[0-9]+|[$%]",s)


def changes(ref,hyp):
    return [[' '.join(ref[i:j]),' '.join(hyp[k:l])]
            for kind,i,j,k,l in SequenceMatcher(None,ref,hyp,autojunk=False).get_opcodes()
            if kind!='equal']


def compare(k,data):
    target=k[3:].split('|',1)[0]
    ref=tokens(target)
    if not ref or len(data['asr'])!=2:
        raise ValueError('unscorable English check '+k)
    asr=[a['text'] for a in data['asr']]
    observed=[tokens(s) for s in asr]
    diff=[changes(ref,o) for o in observed]
    common=sorted(set(map(tuple,diff[0]))&set(map(tuple,diff[1])))
    flags=set(data['flags'])
    signal=flags-{'review','boundary','recognition','reported'}
    if signal or 'reported' in flags:
        category='signal-or-feedback'
    elif all(not d for d in diff):
        category='notation' if flags or any(t.get('edits') for t in data['asr']) else 'same'
    elif all(o and len(o)>len(ref) and o[:len(ref)]==ref and all(
            w==ref[q%len(ref)] for q,w in enumerate(o)) for o in observed):
        category='decoder-repeat'
    elif not all(diff):
        category='one-speed-differs'
    elif 'recognition' in flags:
        category='large-both'
    elif common:
        category='same-difference'
    else:
        category='different-at-both'
    return dict(kind=category,asr=asr,diff=diff,common=common,flags=sorted(flags))


def collect(home,job,target,entries):
    if not re.fullmatch(r'[\w-]+',job):
        raise ValueError('bad job name')
    before=read(home/'status.json')
    if before['state']!='complete':
        raise ValueError('unfinished '+job)
    source=read(home/'source.json')
    db=Ledger(home,'ro')
    total=0
    try:
        for task,rules in db.db.execute("select task,details from work where task in ('check-english','check-word') order by task"):
            spec=json.loads(rules)
            model_rules(task,spec['rules'])
            count=0
            for key,unit,fp,sha,data in stream(db.db,task,spec['rules'],source.get('issues',{})):
                count+=1
                if target is not None and target.get(key)!=unit['input']:
                    continue
                if key in entries and entries[key]['audio']!=data['mp3']:
                    raise ValueError('two different clips for '+key)
                if digest(data)!=sha or data['mp3']!=unit['deps'][-1]:
                    raise ValueError('corrupt evidence '+key)
                ans=compare(key,data)
                entries[key]=dict(id=key,job=job,recipe=unit['input'],receipt=sha,audio=data['mp3'],**ans)
                total+=1
            if count!=spec['links']:
                raise ValueError('missing receipt for '+task)
        return total
    finally:
        db.close()


def audit(plan):
    target=None
    if plan.get('catalog'):
        spec=read(local(plan['catalog']))
        f=local(spec['catalog'])
        if file_sha(f)!=spec['sha256']:
            raise ValueError('stale catalog')
        target={r[1]:r[-1] for r in read(f) if r[1].startswith('en:')}
        if not target:
            raise ValueError('empty catalog')
    who=plan['jobs']
    if len(who)!=len(set(who)) or not who:
        raise ValueError('expected unique jobs')
    output=local(plan['out'])
    entries={}
    counts={}
    with exclusive(output):
        for job in who:
            if not re.fullmatch(r'[\w-]+',job):
                raise ValueError('bad job name')
            home=local('.local/batches/'+job)
            with exclusive(home):
                counts[job]=collect(home,job,target,entries)
        missing=sorted(set(target or {})-entries.keys())
        if not entries:
            raise ValueError('no English receipts')
        summary=Counter()
        recurring=Counter()
        details=[]
        chain=[]
        for key,item in sorted(entries.items()):
            summary[item['kind']]+=1
            if item['kind']!='same':
                details.append(packed(item)+'\n')
                if item['kind']=='same-difference':
                    recurring.update(tuple(i) for i in item['common'])
            chain.append([key,item['receipt'],item['kind']])
        report=''.join(details).encode()
        put(output/'differences.jsonl',report)
        put(output/'absent.json',missing)
        put(output/'repeated-substitutions.json',recurring.most_common())
        result=dict(version=VERSION,code=file_sha(__file__),receipts=digest(chain),
                    totals=dict(summary),jobs=counts,checked=len(entries),missing=len(missing),
                    scoped=bool(target),differences=digest(report),humanReviewed=0)
        put(output/'summary.json',result)
        if missing and not plan.get('allowPartial'):
            raise ValueError('uninspected English audio; see absent.json')
        return result


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('plan')
    print(packed(audit(read(local(parser.parse_args().plan)))))
