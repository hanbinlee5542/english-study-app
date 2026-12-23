import {afterEach,it,expect,vi} from 'vitest'
import {say,silence,speechParts} from '../src/voice'
import {initialProfile} from '../src/domain/model'

const {prefs}=initialProfile()
function setup(){
 vi.useFakeTimers()
 const active:SpeechSynthesisUtterance[]=[]
 const synth={
  getVoices:()=>[{lang:'en-US',localService:true,voiceURI:'us'}],
  speak:(u:SpeechSynthesisUtterance)=>active.push(u),
  cancel:vi.fn()
 }
 const ctor=class {constructor(public text:string){}}
 vi.stubGlobal('window',{speechSynthesis:synth,SpeechSynthesisUtterance:ctor})
 vi.stubGlobal('SpeechSynthesisUtterance',ctor)
 return active
}
afterEach(()=>{if(typeof window!=='undefined')silence();vi.useRealTimers();vi.unstubAllGlobals()})
const pulse=(start:number,len:number)=>({charIndex:start,charLength:len,name:'word'} as SpeechSynthesisEvent)
it('V02 V04 T01 — read chunks in sequence, highlight words, omit playback waits and count over a minute',async()=>{
 const active=setup()
 const onWord=vi.fn()
 let seconds=0
 const sentence='I went home, but the door was locked.'
 const task=say(sentence,{...prefs,repeats:5},{chunks:['I went home,','but the door was locked.'],boundary:onWord,elapsed:n=>seconds+=n/1000})
 for(let n=0;n<10;n++){
  const u=active[n]
  await vi.advanceTimersByTimeAsync(50)
  u.onstart!(pulse(0,0))
  expect(onWord).toHaveBeenLastCalledWith(n%2?13:0,u.text.length)
  u.onboundary!(pulse(0,n%2?3:1))
  expect(onWord).toHaveBeenLastCalledWith(n%2?13:0,n%2?3:1)
  await vi.advanceTimersByTimeAsync(3000)
  u.onpause!(pulse(0,0))
  await vi.advanceTimersByTimeAsync(100)
  u.onresume!(pulse(0,0))
  await vi.advanceTimersByTimeAsync(3100)
  u.onend!(pulse(0,0))
  await Promise.resolve()
 }
 expect(await task).toBe(true)
 expect(seconds).toBeCloseTo(61)
})
it('V02 V06 — a cancelled utterance cannot restart a repeat or change the highlight',async()=>{
 const active=setup()
 const boundary=vi.fn(),elapsed=vi.fn()
 const result=say('Coffee.',{...prefs,repeats:3},{boundary,elapsed})
 active[0].onstart!(pulse(0,0))
 await vi.advanceTimersByTimeAsync(350)
 silence()
 active[0].onboundary!(pulse(1,3))
 active[0].onend!(pulse(0,0))
 expect(await result).toBe(false)
 expect(boundary).toHaveBeenCalledTimes(1)
 expect(elapsed).toHaveBeenCalledExactlyOnceWith(350)
 expect(active).toHaveLength(1)
})
it('V06 — a silent engine times out without adding study time',async()=>{
 setup()
 const elapsed=vi.fn()
 const request=expect(say('Coffee.',prefs,{elapsed})).rejects.toThrow('음성을 재생할 수 없어요.')
 await vi.advanceTimersByTimeAsync(7100)
 await request
 expect(elapsed).not.toHaveBeenCalled()
})
it('V04 — split very long custom text without losing accented characters or offsets',()=>{
 const sentence=('The café opens at seven.   '.repeat(20)+'there').trim()
 const pieces=speechParts(sentence)
 expect(pieces.length).toBeGreaterThan(1)
 expect(pieces.every(({text,start})=>text===sentence.slice(start,start+text.length)&&text.length<=155)).toBe(true)
 expect(pieces.map(v=>v.text).join(' ').replace(/\s+/g,' ')).toBe(sentence.replace(/\s+/g,' '))
})
it('V04 stops after a prolonged system pause and ignores late resume and end events',async()=>{
 const active=setup(),elapsed=vi.fn()
 const result=expect(say('Wait for me.',{...prefs,repeats:2},{elapsed})).rejects.toThrow('중단')
 active[0].onstart!(pulse(0,0))
 await vi.advanceTimersByTimeAsync(400)
 active[0].onpause!(pulse(0,0))
 await vi.advanceTimersByTimeAsync(800)
 await result
 active[0].onresume!(pulse(0,0))
 active[0].onend!(pulse(0,0))
 expect(active).toHaveLength(1)
 expect(elapsed).toHaveBeenCalledExactlyOnceWith(400)
})
it('V04 detects a silently dropped queue after unlocking and excludes the hidden interval',async()=>{
 const active=setup(),elapsed=vi.fn()
 const page=Object.assign(new EventTarget(),{hidden:false})
 vi.stubGlobal('document',page)
 Object.assign(window.speechSynthesis,{speaking:true,pending:false})
 const result=expect(say('We should be there by six.',prefs,{elapsed})).rejects.toThrow('중단')
 active[0].onstart!(pulse(0,0))
 await vi.advanceTimersByTimeAsync(500)
 page.hidden=true
 page.dispatchEvent(new Event('visibilitychange'))
 await vi.advanceTimersByTimeAsync(3200)
 Object.assign(window.speechSynthesis,{speaking:false})
 page.hidden=false
 page.dispatchEvent(new Event('visibilitychange'))
 await vi.advanceTimersByTimeAsync(300)
 await result
 expect(elapsed).toHaveBeenCalledExactlyOnceWith(500)
 expect(vi.getTimerCount()).toBe(0)
})
it('V03, V06 does not unlock grading on a silent end without playback evidence',async()=>{
 const active=setup(),elapsed=vi.fn()
 const result=expect(say('Hello.',prefs,{elapsed})).rejects.toThrow('재생할 수 없어요')
 active[0].onend!(pulse(0,0))
 await result
 expect(elapsed).not.toHaveBeenCalled()
})
it('V04 clears a lingering browser pause before starting a new utterance',async()=>{
 const active=setup()
 const resume=vi.fn(()=>Object.assign(window.speechSynthesis,{paused:false}))
 Object.assign(window.speechSynthesis,{paused:true,resume})
 const result=say('Coffee.',prefs)
 expect(resume).toHaveBeenCalledOnce()
 active[0].onstart!(pulse(0,0))
 active[0].onend!(pulse(0,0))
 expect(await result).toBe(true)
})

it('V04 does not stop a working engine on visibility changes and accepts a queued completion',async()=>{
 const active=setup(),elapsed=vi.fn()
 const page=Object.assign(new EventTarget(),{hidden:false})
 vi.stubGlobal('document',page)
 Object.assign(window.speechSynthesis,{speaking:true,pending:false})
 const result=say('We should be there by six.',prefs,{elapsed})
 active[0].onstart!(pulse(0,0))
 page.hidden=true
 page.dispatchEvent(new Event('visibilitychange'))
 await vi.advanceTimersByTimeAsync(1000)
 page.hidden=false
 page.dispatchEvent(new Event('visibilitychange'))
 await vi.advanceTimersByTimeAsync(300)
 active[0].onend!(pulse(0,0))
 expect(await result).toBe(true)
 expect(elapsed).toHaveBeenCalledExactlyOnceWith(1300)
 expect(vi.getTimerCount()).toBe(0)
})
