// This module runs only in the release tools. Runtime clients never decide
// whether a new release is approved.
import {z} from 'zod'
import {stableVersion} from '../src/beta/release.ts'
export {stableVersion}

export const gradeNames=['Pre-A1','A1','A2','B1','B2','C1','C2'] as const
// Both the serving and rollback versions share the static asset quota.
export function checkAssetLimit(fileCount:number,bytes:number){
 if(!Number.isSafeInteger(fileCount)||fileCount<1||fileCount>20_000)
  throw Error('무료 배포 파일 수 한도를 확인해 주세요.')
 if(!Number.isSafeInteger(bytes)||bytes<0||bytes>25*1024*1024)
  throw Error('무료 배포 파일 하나의 크기는 25 MiB 이하여야 해요.')
}
const count=z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)
export const gradeRow=z.object({
 name:z.enum(gradeNames),total:count,word:count,phrase:count,sentence:count,
 complete:count,pending:count,changed:count,excluded:count,aliases:count,aliasOpen:count,issued:count
})
export type GradeRow=z.infer<typeof gradeRow>
export type Scope='intro'|'all'
export const gradesFor=(scope:Scope)=>{
 if(scope!=='intro'&&scope!=='all')throw Error('지원하지 않는 배포 범위')
 return gradeNames.slice(0,scope==='intro'?3:7)
}
export function checkCounts(summary:unknown,scope:Scope){
 const names=gradesFor(scope)
 const result=z.array(gradeRow).safeParse(summary)
 const issues:string[]=[]
 const rows:GradeRow[]=[]
 if(!result.success)return {rows,issues:['등급별 검증 기록을 읽지 못했어요.']}
 for(const name of names){
  const matches=result.data.filter(r=>r.name===name)
  if(matches.length!==1){
   issues.push(name+' 검증 기록이 없거나 중복돼요.')
   continue
  }
  const row=matches[0]
  rows.push(row)
  const {total,word,phrase,sentence,complete,pending,changed,excluded,aliases,aliasOpen,issued}=row
  if(!total||word+phrase+sentence!==total||complete+pending+changed+excluded!==total||
     aliasOpen>aliases||issued!==complete+aliases-aliasOpen)issues.push(name+' 집계 불일치')
  if(complete!==total)issues.push(name+' '+complete+' / '+total)
  for(const [label,n] of [['미확인',pending],['재검사',changed],['제외 미해결',excluded],['중복 표기 미확인',aliasOpen]] as const){
   if(n)issues.push(name+' '+label+' '+n+'건')
  }
 }
 return {rows,issues}
}

// Only a historical trial may have an introductory scope. A public
// release always covers all seven grades, including urgent repairs.
export const firstPlan={kind:'first',scope:'all'} as const
export const initialVersion='v1.0.0'
export function newerVersion(before:string,next:string){
 if(!stableVersion(before)||!stableVersion(next))return false
 const prior=before.slice(1).split('.').map(Number)
 for(const [n,part] of next.slice(1).split('.').map(Number).entries()){
  if(part!==prior[n])return part>prior[n]
 }
 return false
}
const reason=z.enum(['security','lost-progress','blocked-study','incorrect-answer'])
export const releasePlan=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('first'),scope:z.literal('all')}).strict(),
 z.object({kind:z.literal('update'),scope:z.literal('all'),change:z.optional(z.enum(['routine','structural']))}).strict(),
 z.object({kind:z.literal('hotfix'),scope:z.literal('all'),reason,detail:z.string().trim().min(1),
  baseCommit:z.string().regex(/^[0-9a-f]{40}$/),changeReport:z.string().trim().min(1)}).strict()
])
export const activeVersion=z.object({commit:z.string().regex(/^[0-9a-f]{40}$/),scope:z.literal('all')}).strict()
export function checkPlan(raw:unknown,live:unknown){
 const parsed=releasePlan.safeParse(raw)
 if(!parsed.success)return ['허용되지 않은 배포 범위나 변경 사유예요.']
 const plan=parsed.data
 if(plan.kind==='first')return live===null?[]:['최초 배포는 운영 중인 버전이 없어야 해요.']
 const current=activeVersion.safeParse(live)
 if(!current.success)return ['현재 운영 버전을 확인해야 해요.']
 if(plan.kind==='update')return []
 return current.data.scope===plan.scope&&current.data.commit===plan.baseCommit?[]:['긴급 수정은 현재 운영 버전과 같은 출발점과 등급이어야 해요.']
}
