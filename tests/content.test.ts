import {expect,it} from 'vitest'
import {readFileSync} from 'node:fs'
import {baseItems,loadLexicon} from '../src/content/bank'
import {itemSchema,initialConfig,initialProfile,levels,profileSchema} from '../src/domain/model'
import {filterItems,question} from '../src/domain/plan'
import {begin,setSession,submit,next,edit} from '../src/domain/session'
import {inSense} from '../src/domain/senses'
import {findWord,extractForms} from '../src/content/forms'
import {check} from '../src/domain/grade'

loadLexicon(readFileSync('public/data/words.tsv','utf8'))

it('validates all content and stable IDs',()=>{
 const ids=new Set<string>()
 for(const item of baseItems){
  expect(itemSchema.safeParse(item).success,item.en).toBe(true)
  expect(ids.has(item.id),item.en).toBe(false)
  ids.add(item.id)
  if(item.chunks)expect(item.chunks.map(([part])=>part).join(' ')).toBe(item.en)
  if(item.senses){
    expect(new Set(item.senses.map(s=>s.ko)).size,item.en).toBe(item.senses.length)
    for(const sense of item.senses)expect(sense.ipa,item.en).toBeTruthy()
  }
 }
 for(const [n,name] of levels.entries())expect(baseItems.filter(i=>i.level===n+1).length,name).toBeGreaterThanOrEqual(10)
})

it('P01 separates senses across topics, restoration, grading and retries',()=>{
 const basic=baseItems.find(i=>i.en==='bank')!
 const river=filterItems([basic],{...initialConfig,topic:'자연',grade:3})[0]
 expect(basic.ko).toBe('은행')
 expect(river.ko).toBe('강둑')
 expect(filterItems([basic],{...initialConfig,topic:'여행',grade:3})).toHaveLength(0)
 expect(filterItems([basic],{...initialConfig,query:'강기슭'})).toEqual([river])
 const q=question(river,'meaning',baseItems)
 const s=begin('자연',[q])
 let p=profileSchema.parse(setSession(initialProfile(),s))
 p=submit(edit(p,s.id,{draft:'은행'}),s.id,q.id,basic)
 const a=p.attempts[p.sessions[s.id].submitted!]
 expect(a).toMatchObject({result:'wrong',sense:'강둑'})
 p=next(p,s.id,a.id,baseItems)
 const retry=p.sessions[s.id].queue[1]
 expect(retry).toMatchObject({retry:2,sense:'강둑'})
 expect(check(inSense(basic,retry.sense),retry,'강기슭')).toBe('correct')
 expect(check(river,q,'강의 가장자리')).toBe('self')
})
it('C04, C06 groups irregular forms, keeps exact headwords and rejects ambiguous guesses',()=>{
 expect(extractForms(['went','go','gone','children','opened','opens','churches','dogs','walking','coffee','coffee'].map(x=>[x,''])).map(([w])=>w)).toEqual(['go','child','open',findWord('church')?'church':'churches',findWord('dog')?'dog':'dogs','walk','coffee'])
 expect(findWord('wrote')?.en).toBe('write')
 expect(findWord('bought')?.en).toBe('buy')
 expect(findWord('glasses')?.ko).toBe('안경')
 expect(findWord("mother’s")?.en).toBe('mother')
 expect(findWord('stopped')?.en).toBe('stop')
 expect(findWord('studied')?.en).toBe('study')
 expect(findWord('unregisteredcustomword')).toBeUndefined()
})
