// Print only. Actual database changes run separately in the chosen project.
import {candidate,receipts} from './beta-candidate.mjs'
import {archivedRelease} from './beta-previous.ts'
import {firstStatement} from './beta-first.ts'
const action=process.argv[2]
if(!['trial','replace-trial','publish','access','save','startup','security'].includes(action))throw Error('실행할 항목을 지정해 주세요.')
const c=candidate()
if(process.argv.length!==(action==='replace-trial'?4:3))throw Error('작업과 시험판 식별자를 확인해 주세요.')
if(c.source.previous)throw Error('첫 배포 전용 명령입니다.')
if(action==='trial'||action==='replace-trial'||action==='publish'){
 const data=receipts(c)
 if(data.plan.kind!=='first'||data.plan.scope!=='intro'||data.live!==null)throw Error('첫 배포 전용 명령입니다.')
 const prior=action==='replace-trial'?archivedRelease(process.argv[3],c.source.environment,false).old:undefined
 console.log(firstStatement(action,c.source,data.evidence,prior))
}else console.log(firstStatement(action,c.source,null))
