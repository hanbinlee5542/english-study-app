import {expect,it} from 'vitest'
import {StudyClock,creditTime,elapsedByDay} from '../src/domain/activity'
import {initialProfile,type Item} from '../src/domain/model'
import {begin,edit,next,setSession,submit} from '../src/domain/session'
import {question} from '../src/domain/plan'

const item:Item={en:'book',ko:'책',topic:'학교',level:1,grade:1,id:'base-book'}

it('T01 — submit before the first checkpoint and ignore stale question callbacks',()=>{
 const q=question(item,'meaning',[item])
 const s=begin('짧게',[q,question(item,'spelling',[item])])
 const target={session:s.id,question:q.id}
 let p=setSession(initialProfile(),s)
 const clock=new StudyClock(0,true,days=>{p=creditTime(p,'tab',days,target)})
 clock.advance(1184)
 clock.flush()
 p=submit(edit(p,s.id,{draft:'책'}),s.id,q.id,item)
 const a=Object.values(p.attempts)[0]
 expect(a.duration).toBe(1.184)
 clock.advance(1330)
 clock.flush()
 p=next(p,s.id,a.id,[item])
 clock.advance(3100)
 clock.flush()
 expect(p.sessions[s.id].activeSeconds).toBe(0)
 expect(Object.values(p.seconds).reduce((sum,n)=>sum+n,0)).toBeCloseTo(3.1)
})
it('T01 — idle, suspended and hidden intervals do not add time',()=>{
 let total=0
 const clock=new StudyClock(0,true,days=>total+=Object.values(days).reduce((a,b)=>a+b,0))
 for(let n=1;n<=90;n++)clock.advance(n*1000)
 expect(total).toBe(60)
 clock.interact(91_000)
 clock.setRunning(false,91_450)
 clock.advance(92_450)
 clock.setRunning(true,191_450)
 clock.advance(192_450)
 clock.advance(234_000)
 clock.flush()
 expect(total).toBeCloseTo(61.45)
})
it('T01 — split listening at local midnight and use the preceding day at an exact end boundary',()=>{
 const midnight=+new Date(2026,11,30,0,0,0)
 expect(elapsedByDay(500,midnight)).toEqual({'2026-12-29':.5})
 expect(elapsedByDay(2200,midnight+800)).toEqual({'2026-12-29':1.4,'2026-12-30':.8})
})
