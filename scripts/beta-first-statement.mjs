// Print only. Actual database changes run separately in the chosen project.
import {candidate,receipts} from './beta-candidate.mjs'
import {firstStatement} from './beta-first.ts'
const action=process.argv[2]
if(!['trial','publish','access','save','startup','security'].includes(action))throw Error('실행할 항목을 지정해 주세요.')
const c=candidate()
if(action==='trial'||action==='publish'){
 const data=receipts(c)
 if(data.plan.kind!=='first'||data.plan.scope!=='intro'||data.live!==null)throw Error('첫 배포 전용 명령입니다.')
 console.log(firstStatement(action,c.source,data.evidence))
}else console.log(firstStatement(action,c.source,null))
