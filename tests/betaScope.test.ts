import {it,expect} from 'vitest'
import {selectItems} from '../scripts/collect-beta'
import {issuedHere,releaseView,visibleMeaning} from '../src/beta/visibility'
import {initialProfile,emptyMeta,type Item,type Sense,type Question,type Attempt} from '../src/domain/model'
import {begin} from '../src/domain/start'
import {verify} from '../src/domain/backup'
import {inSense} from '../src/domain/senses'

const meaning=(ko:string,grade:number):Sense=>({ko,grade,topic:'일상',pos:'명사',ipa:'test',example:ko+' 예문',topics:['일상'],meanings:[],context:ko+' 문맥'})
const upper=meaning('나중에 열릴 뜻',3),lower=meaning('첫 뜻',1)
const word:Item={id:'base-sample',en:'sample',level:1,...upper,senses:[upper,lower]}
const publicWord:Item={...word,...lower,senses:[lower]}
const sentence:Item={id:'lesson:long',en:'A longer example.',level:8,topic:'여행',grade:2,ko:'긴 예시'}
const privateWord:Item={...word,id:'user-note',en:'My own',grade:5}
const bank=new Map([publicWord,sentence,privateWord].map(i=>[i.id,i]))
const q:Question={id:'one',item:word.id,sense:upper.ko,type:'meaning',retry:0,choices:[],words:[],gap:0}
it('restricts vocabulary grade at each meaning, including an upper headword with a lower secondary meaning',()=>{
 const data=selectItems([word,{...sentence,id:'lesson:blocked',level:3,grade:6},sentence],2)
 expect(data.map(i=>i.id)).toEqual([word.id,sentence.id])
 expect(inSense(data[0],lower.ko).example).toBe(lower.example)
 expect(JSON.stringify(data)).not.toContain(upper.ko)
 expect(word.senses).toHaveLength(2)
 expect(selectItems([word,sentence],6)).toEqual([word,sentence])
})
it('keeps the development grade range in storage while ignoring it inside the invitation build',()=>{
 const p=initialProfile()
 p.prefs.config={...p.prefs.config,allGrades:true,access:'verified'}
 const restored=verify(p,bank)
 expect(releaseView(restored,bank,2).prefs.config.allGrades).toBe(false)
 expect(releaseView(restored,bank,6).prefs.config.allGrades).toBe(false)
 expect(restored.prefs.config.allGrades).toBe(true)
})
it('preserves mixed backups without displaying withheld bookmarks, reviews, old links or assessment values',()=>{
 const p=initialProfile()
 const session=begin('보관한 세트',[q])
 p.sessions[session.id]=session
 const a:Attempt={id:'a',session:session.id,qid:'one',item:word.id,sense:upper.ko,retry:0,type:'meaning',time:42,updated:42,answer:'',result:'revealed',hint:true,rating:1,duration:3,assessment:false}
 p.attempts[a.id]=a
 p.meta[word.id]={...emptyMeta(),saved:true,sense:upper.ko,memo:'유지할 메모'}
 p.meta[privateWord.id]={...emptyMeta(),custom:privateWord,saved:true,memo:'내 기록'}
 p.prefs.config={...p.prefs.config,access:'preview',grade:5}
 p.prefs.assessed=4
 const original=JSON.stringify(p)
 const restored=verify(p,bank)
 const view=releaseView(restored,bank,2)
 expect(view.sessions[session.id]).toBeUndefined()
 expect(view.attempts.a).toBeUndefined()
 expect(view.meta[word.id]).toBeUndefined()
 expect(view.meta[privateWord.id].memo).toBe('내 기록')
 expect(view.prefs.config.grade).toBeNull()
 expect(view.prefs.assessed).toBeNull()
 expect(view.prefs.config.access).toBe('verified')
 expect(JSON.stringify(p)).toBe(original)
 const later=releaseView(restored,new Map([...bank,[word.id,word]]),6)
 expect(later.meta[word.id].memo).toBe('유지할 메모')
 expect(later.sessions[session.id]).toEqual(session)
 expect(later.attempts.a).toEqual(a)
 expect(later.prefs.assessed).toBe(4)
})
it('requires the saved meaning and every original choice to be present',()=>{
 expect(visibleMeaning(bank.get(word.id),upper.ko)).toBe(false)
 expect(visibleMeaning(bank.get(word.id),lower.ko)).toBe(true)
 expect(issuedHere({...q,sense:lower.ko,choices:[lower.ko,'미공개 오답']},bank)).toBe(false)
 expect(issuedHere({...q,sense:lower.ko,choices:[lower.ko,sentence.ko]},bank)).toBe(true)
 expect(issuedHere({...q,item:'drill:unreleased'},bank)).toBe(false)
})
