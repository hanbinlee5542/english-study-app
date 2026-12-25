// Print only. Never upload or alter a deployed environment from this tool.
import {candidate,receipts} from './beta-candidate.mjs'
import {transitionStatement} from './beta-transition.ts'
const action=process.argv[2]
if(!['trial','publish','cancel-trial','rollback','pause','pause-security'].includes(action))throw Error('업데이트 작업을 지정해 주세요.')
const c=candidate()
const evidence=action==='trial'||action==='publish'?receipts(c).evidence:undefined
console.log(transitionStatement(action,c.source,evidence))
