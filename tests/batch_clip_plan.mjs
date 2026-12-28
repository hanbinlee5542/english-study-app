// node --test tests/batch_clip_plan.mjs
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {split} from '../scripts/batch/clip-plan.mjs'

const row=(id,recipe)=>[createHash('sha256').update(recipe).digest('hex'),id,recipe]
const baseline=[row('en:deer','ipa3:dɪɹ'),row('ko:후에','ko:후에'),row('en:I read.','us2:aɪ ɹid.')]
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
