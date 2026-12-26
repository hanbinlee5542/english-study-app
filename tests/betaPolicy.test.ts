import {expect,it} from 'vitest'
import {checkAssetLimit,checkCounts,checkPlan,gradeNames,gradesFor,type GradeRow} from '../scripts/beta-policy.ts'

const grade=(name:GradeRow['name']):GradeRow=>({name,total:50000,word:10000,phrase:4000,sentence:36000,
 complete:50000,pending:0,changed:0,excluded:0,aliases:2,aliasOpen:0,issued:50002})
const good=gradeNames.map(grade)
it('counts rollback assets and checks the free tier size boundary for every file',()=>{
 const limit=25*1024*1024
 expect(()=>checkAssetLimit(20000,limit)).not.toThrow()
 for(const [count,size] of [[20001,1],[0,1],[1,limit+1],[1,NaN],[1,-1]])
  expect(()=>checkAssetLimit(count,size)).toThrow()
})
it('T01 checks counts, every duplicate and exactly the requested scope regardless of rounding',()=>{
 expect(checkCounts(good,'intro').rows.map(r=>r.name)).toEqual(['Pre-A1','A1','A2'])
 expect(checkCounts(good,'all').rows).toHaveLength(7)
 for(const [name,delta] of [
  ['A2',{pending:1,complete:49999,issued:50001}],['A1',{changed:1,complete:49999,issued:50001}],
  ['Pre-A1',{aliasOpen:1,issued:50001}],['A2',{excluded:1,complete:49999,issued:50001}],
  ['A2',{total:0,complete:0,issued:2,word:0,phrase:0,sentence:0}],['A1',{aliases:0}],
  ['A1',{sentence:undefined}],['A2',{complete:'50000'}],['Pre-A1',{aliasOpen:-1}]
 ] as const){
  const sample=good.map(r=>r.name===name?{...r,...delta,percent:'100.00'}:r)
  expect(checkCounts(sample,'intro').issues.length).toBeGreaterThan(0)
  expect(checkCounts(good,'intro').issues).toEqual([])
 }
 expect(checkCounts([...good,good[0]],'all').issues.length).toBeGreaterThan(0)
 expect(checkCounts(good.slice(1),'intro').issues.length).toBeGreaterThan(0)
 expect(checkCounts(good.slice(0,6),'all').issues).toHaveLength(1)
 const later=good.map(r=>r.name==='B1'?{...r,pending:1,complete:49999,issued:50001}:r)
 expect(checkCounts(later,'intro').issues).toEqual([])
 expect(checkCounts(later,'all').issues).toContain('B1 미확인 1건')
 expect(()=>gradesFor('B2' as 'all')).toThrow()
})
it('T09 only all-grade editions can open, update or receive an urgent fix',()=>{
 const commit='a'.repeat(40),live={commit,scope:'all'}
 const fix={kind:'hotfix',baseCommit:commit,scope:'all',reason:'incorrect-answer',detail:'accepted writing',changeReport:'before-after.json'}
 for(const reason of ['security','lost-progress','blocked-study','incorrect-answer'])expect(checkPlan({...fix,reason},live)).toEqual([])
 for(const change of [{reason:'design'},{scope:'intro'},{scope:'B1'},{baseCommit:'b'.repeat(40)},{detail:' '},{changeReport:undefined}])
  expect(checkPlan({...fix,...change},live)).toHaveLength(1)
 expect(checkPlan({kind:'first',scope:'intro'},null)).toHaveLength(1)
 expect(checkPlan({kind:'first',scope:'all'},live)).toHaveLength(1)
 expect(checkPlan({kind:'first',scope:'all'},null)).toEqual([])
 expect(checkPlan({kind:'update',scope:'all'},live)).toEqual([])
 expect(checkPlan({kind:'expand',scope:'all'},live)).toHaveLength(1)
 expect(checkPlan({kind:'update',scope:'all'},null)).toHaveLength(1)
 expect(checkPlan({kind:'update',scope:'all'},{...live,scope:'intro'})).toHaveLength(1)
 expect(checkPlan({kind:'update',scope:'B2'},live)).toHaveLength(1)
})
