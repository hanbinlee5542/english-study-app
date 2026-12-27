import {readFileSync} from 'node:fs'
import {contextualClips} from '../src/content/contextVoice'
import {createHash} from 'node:crypto'
import {baseItems,loadLessons,loadLexicon} from '../src/content/bank'
import {decodeLessons,decodeTextPack} from '../src/content/lessons'
import {actionFor,formsForPhrase} from '../src/content/phrases'
import {legacyScene,pictureData,type SceneName} from '../src/content/scenes'
import {wordLinks,notation,sentenceReading,type WordLink} from '../src/content/reading'
import {grammar,grammarFor,patterns,wordTopics} from '../src/content/grammar'
import {legacySenses} from '../src/domain/legacySenses'
import {sentenceSpellings,inflectedSpellings} from '../src/content/spelling-data'
import p02Rows from '../src/content/p02Rows'
import {inSense} from '../src/domain/senses'
import {unitKey,materialState,contentStamp,receipts} from '../src/domain/validation'
import {editionOf,issuedEdition} from '../src/domain/editions'
import {checkEvidence,countUnique} from '../tests/validationEvidence'
import {readingKey,type StudyMaterial,type Link} from '../src/beta/material'
import type {Item} from '../src/domain/model'
import {subtopics} from '../src/content/subtopics'
import {checkCounts,type Scope} from './beta-policy'

const read=(path:string)=>readFileSync(path,'utf8')
const raw=(name:string)=>read(name).split(/\r?\n/).filter(line=>line.trim()&&!line.startsWith('#'))
const units=(bank:Item[])=>bank.flatMap(i=>(i.senses??[i]).map(s=>inSense(i,s.ko)))
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex')

// Build dictionary lookups from the reviewed meanings, never from the
// easiest headword or from the sentence-length selector.
export function selectItems(bank:Item[],maxGrade:2|6){
 return bank.flatMap(item=>{
  if(!item.senses)return item.grade<=maxGrade?[item]:[]
  const senses=item.senses.filter(s=>s.grade<=maxGrade)
  return senses.length?[{...inSense(item,senses[0].ko),senses}]:[]
 })
}

function supplemental(items:Item[],entries:Item[],scope:Scope){
 const glossary=new Map(items.map(i=>[i.id,i]))
 const usable=(i:Item|undefined,ko?:string)=>!!i&&(!ko||ko===i.ko||i.senses?.some(s=>s.ko===ko))
 const words=new Map(items.filter(i=>i.level===1).map(i=>[i.en.toLowerCase(),i]))
 const expressions=new Map(items.filter(i=>i.level===2).map(i=>[i.en.toLowerCase(),i]))
 const keep=(name:string)=>{
  const [term,gloss]=name.split(':')
  return usable(words.get(term.replaceAll('_',' ')),gloss?.replaceAll('_',' '))
 }
 const verbs=(path:string)=>raw(path).filter(line=>line.startsWith('@')||keep(line.split(' ')[0])).join('\n')
 const separable=raw('src/content/separable.txt').filter(row=>{
  const [term,gloss]=row.split('|')
  return usable(expressions.get(term),gloss)
 })
 const relations=raw('src/content/relations.txt').flatMap(line=>{
  const sides=line.trim().split(' / ').map(side=>side.split(/\s+/).filter(keep)).filter(side=>side.length)
  return sides.flat().length<2?[]:[sides.map(s=>s.join(' ')).join(' / ')]
 })
 const allowedSlots=new Set(items.map(i=>i.slot).filter(Boolean))
 const topics:string[]=[]
 for(const group of subtopics.values()){
  const slots=[...group.slots].filter(slot=>allowedSlots.has(slot))
  const values=Array.from(group.items).flatMap(([id,glosses])=>{
   const i=glossary.get(id)
   if(!i)return []
   const kept=[...glosses].filter(gloss=>usable(i,gloss)).map(v=>v.replaceAll(' ','_'))
   if(glosses.size&&!kept.length)return []
   return [id+(kept.length?'='+kept.join(','):'')]
  })
  if(!slots.length&&!values.length)continue
  topics.push('@'+group.parent+'|'+group.label)
  if(slots.length)topics.push('문구|'+slots.join(' '))
  if(values.length)topics.push('항목|'+values.join(' '))
 }
 const tokens=new Set(entries.flatMap(i=>[i.en,...i.alt??[],i.example??'',i.variants??''].flatMap(en=>en.toLowerCase().split(/[^\p{L}\p{N}'-]+/u))))
 const used=(row:string[])=>row.some(form=>tokens.has(form.toLowerCase()))
 // An introductory archive must not carry higher-grade prompts or keys.
 const forms=new Set(entries.filter(i=>i.level<=2).flatMap(i=>[i.en,...i.alt??[]]))
 const spelling=scope==='all'?p02Rows:p02Rows.flatMap(([id,ko,en,prompt,...answers])=>
  usable(glossary.get(id),ko)?[[id,ko,en,prompt,...answers.filter(a=>forms.has(a))]]:[])
 const legacy=items.flatMap(i=>{
  const old=legacySenses.get(i.id)
  return old?[[i.id,usable(i,old)?old:'\u0001']]:[]
 })
 const replacements={
  'src/content/p02Rows.ts':'export default '+JSON.stringify(spelling),
  'src/content/topicRows.ts':'export default '+JSON.stringify(topics.join('\n')),
  'src/content/forms.txt?raw':'export default '+JSON.stringify(verbs('src/content/forms.txt')),
  'content/verb-en.txt?raw':'export default '+JSON.stringify(verbs('content/verb-en.txt')),
  'src/content/separable.txt?raw':'export default '+JSON.stringify(separable.join('\n')),
  'src/content/spelling-data.ts':'export const wordSpellings=[],sentenceSpellings='+JSON.stringify(sentenceSpellings.filter(used))+
   ',inflectedSpellings='+JSON.stringify(inflectedSpellings.filter(used)),
  'src/domain/legacySenses.ts':'const original=new Map('+JSON.stringify(legacy)+'); export function recordedSense(id,sense){return sense??original.get(id)}',
 }
 return {relations:relations.join('\n'),replacements}
}

export function collect(scope:Scope){
 const {issues,rows}=checkCounts(JSON.parse(read('.local/validation.json')),scope)
 if(issues.length)throw Error(issues.join(', '))
 loadLexicon(decodeTextPack(readFileSync('public/data/words.bin')))
 loadLessons(decodeLessons(readFileSync('public/data/lessons.bin')))
 const maxGrade=scope==='intro'?2:6
 const all=units(baseItems)
 const eligible=all.filter(i=>i.grade<=maxGrade)
 const items=selectItems(baseItems,maxGrade)
 const entries=units(items)
 const errors=checkEvidence(all,receipts,false)
 if(errors.length)throw Error('해설·예문 검증 기록 불일치 '+errors[0])
 const allowed=new Map<string,number>()
 const duplicates=countUnique(eligible)
 for(const [n,i] of entries.entries()){
  if(!eligible[n]||unitKey(i)!==unitKey(eligible[n])||allowed.has(unitKey(i))||materialState(i)!=='verified'||
    contentStamp(i)!==contentStamp(eligible[n]))throw Error('출제 불가 '+unitKey(i))
  allowed.set(unitKey(i),n)
 }
 if(entries.length!==eligible.length)throw Error('누락된 검증 단위')
 for(const [grade,row] of rows.entries()){
  const included=entries.filter(i=>i.grade===grade)
  const regular=included.filter(i=>!duplicates.has(unitKey(i)))
  const levels=[1,2,3].map(level=>regular.filter(i=>Math.min(3,i.level)===level).length)
  if(included.length!==row.issued||regular.length!==row.total||levels.join(',')!==[row.word,row.phrase,row.sentence].join(','))
   throw Error('배포 집계 불일치 '+row.name)
 }
 const {relations,replacements}=supplemental(items,entries,scope)
 const material:StudyMaterial={maxGrade,items,wordAudio:contextualClips(items),stamps:entries.map(contentStamp),prior:[],actions:[],phraseForms:[],
  readings:[],notes:[],relations,grammar:[],topics:[],patterns:[],scenes:{},oldScenes:[]}
 const grammarKeys=new Set<string>()
 const handled=new Set<string>()
 const annotated=new Set<string>()
 let stripped=0,remaining=0
 function links(raw:WordLink[]):Link[]{
  const result:Link[]=[]
  for(const l of raw){
   const chosen=allowed.get(unitKey(l.item))
   const options=l.choices?.map(i=>allowed.get(unitKey(i)))
   // Suppress an incomplete set of alternatives, without implying that
   // the only meaning in the lower grades is the intended one.
   if(chosen===undefined||options?.includes(undefined)){stripped++;continue}
   if(l.grammar)grammarKeys.add(l.grammar)
   result.push([chosen,l.token,options as number[]??null,l.grammar??null,l.usage?.gloss??null])
   remaining++
  }
  return result
 }
 function addPicture(name?:string){
  const data=pictureData(name)
  if(data)material.scenes[name as SceneName]=data
  return data
 }
 function addReading(i:Item){
  const scene=addPicture(i.picture)
  const name=grammarFor(i)
  if(name)grammarKeys.add(name)
  const texts=[i.level===1?null:i.en,i.example,...i.level===1?[]:i.alt??[],...scene?.examples??[]]
  for(const [n,en] of texts.entries()){
   if(!en)continue
   const key=readingKey(i,n===0?undefined:en)
   if(handled.has(key))continue
   handled.add(key)
   const found=links(n===0?wordLinks(i):sentenceReading(i,en).links)
   if(found.length)material.readings.push([key,found])
   if(annotated.has(en))continue
   annotated.add(en)
   const notes=notation(en)
   if(notes.length)material.notes.push([en,notes])
  }
 }
 for(const i of eligible)addReading(i)
 const byId=new Map(baseItems.map(i=>[i.id,i]))
 const phraseIds=new Set(items.filter(i=>i.level===2).map(i=>i.en))
 for(const [n,item] of items.entries()){
  const original=byId.get(item.id)!
  const scene=legacyScene(item.id)
  if(scene){
   addPicture(scene)
   material.oldScenes.push([item.id,scene])
  }
  const previous:Item[]=[]
  if(original.pattern||original.level>2||original.id.startsWith('lesson:'))for(let edition=0;edition<editionOf(original);edition++){
   const version=issuedEdition(original,{edition})
   if(version.grade>maxGrade||version.senses?.length)throw Error('이전 판본의 범위 오류')
   previous.push(version)
   addReading(version)
  }
  if(previous.length)material.prior.push([n,previous])
  const action=actionFor(original)
  if(action)material.actions.push([n,{offset:action.offset,skip:action.skip,phrase:phraseIds.has(action.phrase)?action.phrase:''}])
  const forms=formsForPhrase(original)
  if(forms)material.phraseForms.push([n,forms])
 }
 material.grammar=grammar.filter(([title])=>grammarKeys.has(title))
 material.patterns=[...patterns].filter(([,title])=>grammarKeys.has(title))
 const headwords=new Map<string,Item[]>()
 for(const i of entries.filter(i=>i.level<=2)){
  const term=i.en.toLowerCase()
  if(!headwords.has(term))headwords.set(term,[])
  headwords.get(term)!.push(i)
 }
 material.topics=wordTopics.filter(t=>grammarKeys.has(t.topic)&&headwords.get(t.en)?.some(i=>
  (i.level===2?'표현':i.pos)===t.pos&&(!t.ko||i.ko===t.ko)))
 const audit={scope,grades:rows,entries:entries.length,heads:items.length,versions:material.prior.length,
  grammar:material.grammar.length,scenes:Object.keys(material.scenes).length,remaining,stripped,
  materialHash:digest(material),dictionaryHash:digest(replacements),reviewHash:digest(entries.map(i=>[unitKey(i),receipts.get(unitKey(i))]))}
 return {material,replacements,audit}
}
