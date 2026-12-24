import {candidate,decision} from './beta-candidate.mjs'
const c=candidate()
const result=decision(c)
console.log(c.release.app,c.release.content,c.localid)
console.table(result.rows.map(({name,total,complete,changed,excluded,aliasOpen})=>({name,total,complete,changed,excluded,aliasOpen})))
console.log(JSON.stringify({...result,rows:undefined},null,2))
if(!result.ready)process.exitCode=2
