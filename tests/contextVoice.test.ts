import {it,expect} from 'vitest'
import {contextualClips,contextualIpa} from '../src/content/contextVoice'
import {readingMediaKeys,courseLines} from '../src/media/lines'
import type {Item} from '../src/domain/model'

const line=(en:string,id='fixture',pattern?:string)=>({id,en,level:3,pattern} as Item)

it('does not reuse a lemma reading for a completed action',()=>{
 expect(contextualIpa(line("I've already read the first page."),'read')).toBe('rɛd')
 expect(contextualIpa(line("I’ve already read the next chapter."),'read')).toBe('rɛd')
 expect(contextualIpa(line('I read two books at home last week.'),'read')).toBe('rɛd')
 expect(contextualIpa(line('Has anyone proofread the draft yet?'),'proofread')).toBe('ˈpruːfrɛd')
 expect(contextualIpa(line("I'll read the first page next."),'read')).toBeUndefined()
 expect(contextualIpa(line('Please proofread the draft.'),'proofread')).toBeUndefined()
})
it('recognizes the adjective, noun stress, and plural without changing ordinary verbs',()=>{
 expect(contextualIpa(line('live action'),'live')).toBe('laɪv')
 expect(contextualIpa(line('While the update resolved most issues, it slowed the system.'),'update')).toBe('ˈʌpˌdeɪt')
 expect(contextualIpa(line('It affected their daily lives.'),'lives')).toBe('laɪvz')
 expect(contextualIpa(line('I live here.'),'live')).toBeUndefined()
 expect(contextualIpa(line('My aunt lives near us.'),'lives')).toBeUndefined()
 expect(contextualIpa(line('Please update the schedule.'),'update')).toBeUndefined()
})
it('distinguishes habitual use and familiar situations from tools, passive verbs, and private lines',()=>{
 expect(contextualIpa(line('We used to play basketball.','drill:play-old:play-ball','play-old'),'used')).toBe('just')
 expect(contextualIpa(line('get used to','phrase:get-used-to'),'used')).toBe('just')
 expect(contextualIpa(line('I used it last night.'),'used')).toBeUndefined()
 expect(contextualIpa(line('A knife is used to cut.'),'used')).toBeUndefined()
 expect(contextualIpa(line('You seem confused today.','fixture','play-old'),'used')).toBeUndefined()
 expect(contextualIpa(line("I've already read the first page.",'user-note'),'read')).toBeUndefined()
})
it('retains existing ordinals, de-duplicates keys, and includes only vocabulary in the selected lessons',()=>{
 const items=[line('get used to','phrase:get-used-to'),line('We used to play.','fixture','play-old')]
 const cues=contextualClips(items)
 expect(cues).toEqual([[0,'used','just'],[1,'used','just']])
 const base=[...readingMediaKeys([['key',[[0,'read',null,null,'읽었다 · /rɛd/']]]])]
 const extra=[...readingMediaKeys([['key',[[0,'read',null,null,'읽었다 · /rɛd/']]]],cues)]
 expect(extra).toEqual([...base,'en:used|just'])
 expect(extra).not.toContain('en:lives|laɪvz')
 const data={items,grammar:[],scenes:{},notes:[]}
 const old=courseLines(data,base)
 const next=courseLines(data,extra)
 expect([...next]).toEqual([...old,['en:used|just',old.size]])
})
