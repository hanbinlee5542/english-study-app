import test from 'node:test'
import assert from 'node:assert/strict'
import {makeQueue,record,evaluate} from '../scripts/batch/review.mjs'
import {checkKey,gradingConflicts} from '../scripts/batch/issue.mjs'
import {inspect} from '../scripts/batch/level-audit.mjs'
import {parseStarter} from '../src/content/starterRules.ts'

const entry={id:'base-leaf|잎',en:'leaf',ko:'잎',example:'Here is a leaf.',translation:'여기 잎이 있어요.',
 grade:0,level:1,answers:['leaf'],meanings:['잎'],prompt:'잎',stamp:'a',linked:'b'}
test('B1 boundary cases retain the same placement gate without counting as A2',()=>{
 const input='@3 3 자연 명사\nleaf|잎|Here is a leaf.|여기 잎이 있어요.|나무에 달려요.'
 assert.equal(parseStarter(input)[0].grade,3)
 assert.throws(()=>parseStarter(input.replace('@3 3','@3 1')))
 assert.equal(parseStarter(input.replace('@3 3','@4 3'))[0].grade,4)
 assert.throws(()=>parseStarter(input.replace('@3 3','@4 2')))
 assert.throws(()=>parseStarter(input.replace('@3 3','@5 3')))
 const upper=inspect([{...entry,grade:4,band:3,priorGrade:null}],null)
 assert.equal(upper.summary.newB2,1)
 assert.equal(upper.rows[0].id,entry.id)
 const row={...entry,grade:3,band:3,priorGrade:null}
 const b=inspect([row],null)
 assert.equal(b.rows[0].id,entry.id)
 assert.deepEqual(b.summary.newCounts,[0,0,0])
 assert.deepEqual(b.summary.totals,[0,0,0])
 assert.equal(b.summary.newB1,1)
 const a=inspect([{...row,grade:2}],null)
 assert.deepEqual(a.summary.newCounts,[0,0,1])
 assert.notEqual(a.rows[0].fingerprint,b.rows[0].fingerprint)
})
test('a missing alternative on the same prompt blocks receipts outside the starter placement set',()=>{
 const a={...entry,grade:5,ko:'돌보다',prompt:'돌보다',en:'care',answers:['care','take care of','look after']}
 const b={...a,level:2,id:'phrase:take-care-of|돌보다',prompt:'~ 돌 보다',en:'take care of',answers:['take care of','care']}
 const sentence={...b,level:3,en:'Different question type.'}
 assert.deepEqual(gradingConflicts([a,b,sentence]),[{prompt:'돌보다',rejected:[{id:b.id,missing:['look after']}]}])
 assert.deepEqual(gradingConflicts([a,{...b,answers:[...b.answers,'look after']}]),[])
 assert.deepEqual(gradingConflicts([a,{...b,prompt:'보살피다'}]),[])
 assert.equal(gradingConflicts([a,{...b,answers:[...b.answers,'Look after']}]).length,1)
 assert.throws(()=>gradingConflicts([{...a,answers:[]}]))
})
const use=['a',entry.id]
const linked={sig:'link',type:'meaning',uses:[[entry.id,'Here is a leaf.']],prev:use,to:['b',entry.id]}
const make=(row=entry,extra=linked,flags=[])=>{
 const summary={id:row.id,flags,fingerprint:'level1'}
 return makeQueue([row],[summary],[{id:row.id,display:[['a','하나의']]}],[
  {type:'new',sig:'add',to:[row.id]},extra],
  [{id:row.id,kinds:['new','meaning'],uses:['add',extra.sig],fingerprint:checkKey(row)}])
}
const decision=({type,fingerprint})=>({type,fingerprint,reason:'Verified meaning and placement against example.',verdict:'keep'})
test('every applicable decision is necessary and receipts survive an identical run',()=>{
 const plan=make()
 const [first,second]=plan.queue.map(decision)
 assert.equal(plan.queue.length,2)
 const partial=record(plan.queue,[],[first])
 assert.equal(evaluate(plan,partial).decisions.size,0)
 const complete=record(plan.queue,partial,[second])
 assert.equal(evaluate(make(),complete).decisions.size,1)
 assert.equal(evaluate(make(),complete).open.length,0)
 assert.throws(()=>record(plan.queue,complete,[second]))
})
import {index,choose} from '../scripts/batch/review-index.mjs'
test('each exact card keeps its own evidence, links are never silently bundled',()=>{
 const [first,link]=make().queue
 const second={type:'grading',body:{uses:[[entry.id,'leaf']]},fingerprint:'a'.repeat(64)}
 const entries=index([first,link,second],[entry])
 assert.equal(entries.length,2)
 const single=entries.find(i=>i.id===entry.id)
 const selected={key:single.key,reason:'Reviewed this gloss and spelling only.',verdict:'keep'}
 assert.deepEqual(choose(entries,[selected]).map(r=>r.type),['new','grading'])
 assert.throws(()=>choose(entries,[selected,selected]))
 assert.throws(()=>choose(entries,[{...selected,key:'*'}]))
 assert.throws(()=>choose(entries,[{...selected,reason:''}]))
 assert.throws(()=>choose(entries,[{...selected,verdict:'skip'}]))
 assert.throws(()=>choose(index([first],[entry]),[selected]))
 assert.throws(()=>choose(index([first,second],[{...entry,grade:2}]),[selected]))
 assert.throws(()=>index([first,first],[entry]))
 assert.throws(()=>index([first],[]))
})
test('each new answer, translated example or group use reopens the appropriate decisions',()=>{
 const plan=make(),archive=record(plan.queue,[],plan.queue.map(decision))
 const next=make({...entry,answers:['leaf','leaves']})
 assert.equal(evaluate(next,archive).open[0].type,'new')
 const changed=make(entry,{...linked,uses:[[entry.id,'A new context.']]})
 assert.deepEqual(evaluate(changed,archive).open.map(i=>i.type),['meaning'])
 assert.equal(evaluate(make({...entry,translation:'다른 예문이에요.'}),archive).decisions.size,0)
})
test('no broad or unauditable keep, stale selection, unresolved ambiguity or unknown group',()=>{
 const plan=make(),item=plan.queue[0]
 for(const invalid of [{fingerprint:'*'},{type:'other'},{reason:'ok'},{verdict:'maybe'}])
  assert.throws(()=>record(plan.queue,[],[{...decision(item),...invalid}]))
 assert.throws(()=>record(plan.queue,[],[]))
 const conflict=make(entry,linked,['ambiguous'])
 assert.throws(()=>record(conflict.queue,[],conflict.queue.map(decision)))
 assert.throws(()=>make(entry,{...linked,uses:[['bad','oops']]}))
 assert.throws(()=>makeQueue([entry],[],[],[],[]))
})
