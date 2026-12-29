// node --test tests/batch_clip_plan.mjs
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {split,confirmExamples} from '../scripts/batch/clip-plan.mjs'

const row=(id,recipe)=>[createHash('sha256').update(recipe).digest('hex'),id,recipe]
const baseline=[row('en:deer','ipa3:dɪɹ'),row('ko:후에','ko:후에'),row('en:I read.','us2:aɪ ɹid.')]
test('ties every removed English example to its original recipe and its current sense',()=>{
 const prev=row('en:I run.','us4:a'),next=row('en:We run.','us4:b')
 const old=[...baseline.slice(0,2),prev]
 const current=[...baseline.slice(0,2),next]
 const bank=[{level:1,id:'base-run',senses:[{ko:'달리다',example:'We run.'}]}]
 const ok=[prev[1],prev[0],'base-run|달리다',next[1]]
 const validate=rows=>confirmExamples(old,current,[prev[1]],bank,rows)
 validate([ok])
 for(const change of [[],[ok,ok],[[prev[1],next[0],...ok.slice(2)]],
   [[...ok.slice(0,2),'base-run|운영하다',next[1]]],[[...ok.slice(0,3),prev[1]]]])
  assert.throws(()=>validate(change))
 for(const r of baseline.slice(0,2))
  assert.throws(()=>confirmExamples(old,[next],[r[1]],bank,[[r[1],r[0],...ok.slice(2)]]))
})
test('plans only new and changed work, distinguishes spoken aliases from spellings',()=>{
 const current=[...baseline.slice(0,2),row('en:I read.','us4:aɪ ɹid.'),
  row('en:dear','ipa3:dɪɹ'),row('ko:~ 후에','ko:후에'),row('en:We read.','us4:wi ɹid.')]
 const result=split(baseline,current)
 assert.deepEqual(result.summary,{shared:2,preserved:2,upgraded:1,added:3,changed:0,missing:0,protectedChanges:0})
 assert.deepEqual(result.work,{english:[current.at(-1)],word:[],korean:[]})
 const fixed=row('en:I read.','us4:aɪ ɹɛd.')
 const moved=split(baseline,[...baseline.slice(0,2),fixed])
 assert.deepEqual(moved.work.english,[fixed])
 assert.equal(moved.summary.changed,1)
})
test('detects protected file changes, omitted keys, duplicates and wrong language',()=>{
 const partial=[row('en:deer','ipa3:dɪə')]
 assert.deepEqual(split(baseline,partial).missing,['ko:후에','en:I read.'])
 assert.equal(split(baseline,partial,true).protectedChanges.length,1)
 assert.deepEqual(split(baseline,partial,true).missing,[])
 for(const broken of [[...partial,...partial],[row('ko:v','us4:x')],[row('en:v','ko:z')],
  [['not-the-hash','en:deer','ipa3:dɪɹ']],[],baseline])assert.throws(()=>split(baseline,broken))
})

test('a subsequent release may retake a sentence without unlocking K3 words or Korean',()=>{
 const issued=[...baseline.slice(0,2),row('en:I read.','us4:aɪ ɹid.')]
 assert.deepEqual(split(issued,issued).summary,{shared:0,preserved:3,upgraded:0,added:0,changed:0,missing:0,protectedChanges:0})
 const fixed=row('en:I read.','us4:aɪ ɹɛd.')
 const next=split(issued,[...issued.slice(0,2),fixed])
 assert.deepEqual(next.work.english,[fixed])
 assert.equal(next.summary.changed,1)
 assert.equal(next.protectedChanges.length,0)
 assert.equal(split(issued,[row('en:deer','us4:dɪɹ'),row('ko:후에','ko:다른 말'),fixed]).protectedChanges.length,2)
 assert.throws(()=>split(issued,[...issued.slice(0,2),row('en:I read.','ipa3:aɪ ɹid.')]))
 assert.throws(()=>split(issued,baseline))
})
