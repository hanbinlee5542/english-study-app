import './validationEvidence'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {expect,it} from 'vitest'
import {baseItems,loadLexicon,loadLessons} from '../src/content/bank'
import {decodeTextPack,decodeLessons} from '../src/content/lessons'
import rows from '../src/content/p02Rows'
import {check,solutions} from '../src/domain/grade'
import {type Item} from '../src/domain/model'
import {spellingPrompt} from '../src/domain/p02'
import {question,useable} from '../src/domain/plan'
import {inSense} from '../src/domain/senses'

loadLexicon(decodeTextPack(readFileSync('public/data/words.bin')))
loadLessons(decodeLessons(readFileSync('public/data/lessons.bin')))
const senses=baseItems.flatMap(i=>(i.senses??[i]).map(s=>inSense(i,s.ko))).filter(i=>useable(i,'spelling'))
// Spacing and the placeholder before Korean particles must not be the
// only clues to a different answer. Keep the literal value as the saved key.
const groupKey=(ko:string)=>ko.normalize('NFKC').replace(/[\s~∼]/gu,'')
const groups=new Map<string,Item[]>()
for(const item of senses){
 const group=groupKey(item.ko)
 if(!groups.has(group))groups.set(group,[])
 groups.get(group)!.push(item)
}
const key=(id:string,ko:string)=>id+'|'+ko
const rules=new Map(rows.map(row=>[key(row[0],row[1]),row]))

it('P02 covers every shared primary gloss without changing the original keys, other tasks or clear prompts',()=>{
 // v1.1.2 persisted both the item ID and the exact Korean sense.
 const legacy=senses.filter(i=>i.priorGrade!==null).map(i=>key(i.id,i.ko)).sort()
 expect(legacy.length).toBe(11737)
 expect(createHash('sha256').update(legacy.join('\n')).digest('hex')).toBe(
  '623d6066b99cfd9015d28db537676c07a69812d1068ba83d7f2f06816670d5b3')
 expect(senses.length).toBe(13402)
 const singleLegacy:string[]=[]
 let singleNew=0
 expect(rules.size).toBe(rows.length)
 let grouped=0,reviewed=0
 for(const [normalized,items] of groups){
  const shared=new Set(items.map(i=>i.en)).size>1
  if(shared)grouped++
  for(const item of items){
   const ko=item.ko
   const id=key(item.id,ko)
   const row=rules.get(id)
   const q=question(item,'spelling',baseItems)
   if((shared&&!row)||(row&&row[2]!==item.en))throw Error('Review P02 sense '+id)
   if(!shared&&row){
    // A new alternative may live under a different primary gloss, e.g.
    // 'little finger' for pinky, or an existing answer with different spacing.
    if(row[3]===ko&&row.length===4)throw Error('Empty P02 exception '+id)
    if(item.priorGrade===null)singleNew++
    else singleLegacy.push(id)
   }
   const text=spellingPrompt(item)
   if(!text||text!==(row?.[3]??ko)||row&&/[a-zA-Z_…]|\d글자/.test(text))throw Error('Review P02 display '+id)
   if(row)reviewed++
   const original=[item.en,...item.alt??[]]
   const answers=solutions(item,q)
   if(answers.join('|')!==[...original,...row?.slice(4)??[]].join('|')||
      new Set(answers).size!==answers.length||answers.some(a=>!a.trim()||a!==a.trim()))throw Error('Review P02 answers '+id)
   for(const type of ['dictate','repeat','speak'] as const){
    if(solutions(item,{...q,type}).join('|')!==original.join('|'))throw Error('Unexpected answer in '+type+' '+id)
   }
   if(q.cue!==undefined||item.ko!==ko||groupKey(ko)!==normalized||q.item!==item.id)throw Error('Unexpected cue or changed identity '+id)
  }
 }
 // Freeze the reviewed legacy exceptions, even where the primary gloss is unique.
 expect(singleLegacy).toHaveLength(727)
 expect(createHash('sha256').update(singleLegacy.sort().join('\n')).digest('hex')).toBe(
  'bcd07692bdc3f012cc059ca3100080b75a5b3e0b17aaabc6c770b22f9a8ebb13')
 expect([grouped,reviewed,singleNew]).toEqual([1227,4515,1028])
 expect(reviewed).toBe(rows.length)
})

it('P02 accepts exactly the same registered answers for the same visible prompt',()=>{
 const byPrompt=new Map<string,{id:string,answers:string[]}>()
 for(const item of senses){
  const prompt=groupKey(spellingPrompt(item))
  const answers=solutions(item,question(item,'spelling',baseItems)).slice().sort()
  const other=byPrompt.get(prompt)
  if(other&&JSON.stringify(answers)!==JSON.stringify(other.answers))
   throw Error('Inconsistent P02 answers for '+prompt+' ('+item.id+' and '+other.id+')')
  byPrompt.set(prompt,{id:item.id,answers})
 }
})

it.each([false,true])('P02 checks every directed pair including explicit alternatives (strict=%s)',strict=>{
 let pairs=0,allowed=0
 for(const [id,ko,,prompt,...extra] of rows){
  const group=groups.get(groupKey(ko))!
  const item=group.find(i=>i.id===id)!
  const q=question(item,'spelling',baseItems)
  for(const answer of [item.en,...item.alt??[],...extra]){
   if(check(item,q,answer,strict)!=='correct')throw Error('Not accepted '+id+' '+answer)
  }
  for(const other of group){
   if(other.id===id)continue
   const same=groupKey(prompt)===groupKey(spellingPrompt(other))
   const approved=extra.includes(other.en)
   if(same&&!approved)throw Error('Ambiguous prompt '+prompt+' '+other.en)
   if(check(item,q,other.en,strict)!==(approved?'correct':'wrong'))throw Error(id+' '+other.en+' '+prompt)
   pairs++
   if(approved)allowed++
  }
 }
 expect({pairs,allowed}).toEqual({pairs:3824,allowed:1498})
})

it('P02 separates other meanings and permits complete phrases only in the approved sense',()=>{
 for(const [ko,en,answer,wrong] of [
  ['새끼손가락','pinky','little finger','thumb'],['야구 글러브','mitt','baseball glove','mittens'],
  ['방문 기록','history','browsing history','history book'],['도쿄','Tokyo','Tokyo','Japan'],
  ['쓰다','write','put','spend'],['쓰다','put','write','spend'],['흔들다','rock','rock','wave'],
  ['깊이','deep','deep','depth'],['전체의','full','complete','total'],['불러오다','bring','cause','retrieve'],
  ['옆에','beside','next to','between'],['~ 옆에','next to','beside','behind'],
  ['~일지도 모른다','may','might','must'],['할 수 있다','can','be able to','able'],
  ['~ 맞은편에','across from','opposite','beside'],['~처럼','as','like','same'],
  ['선생님','sir','sir','teacher'],['선생님','teacher','teacher','sir'],
  ['가을','autumn','fall','fail'],['가을','fall','autumn','autum'],
  ['사과','apple','apple','apology'],['사과','apology','apology','apple'],
  ['시장','marketplace','market','mayor'],['시장','market','marketplace','mayor'],
  ['시장','mayor','mayor','marketplace'],['의존하다','depend','rely on','rely in'],
  ['원하다','would like','would like','like'],['돌보다','care','care for','care about'],
  ['타다','get','get on','burn'],['찾다','look for','search for','find'],
  ['모욕','offense','offence','insult'],['기초','basic','the basics','foundation'],
  ['세탁소','cleaner',"dry cleaner's",'laundry detergent'],
  ['혼란스러운','confused','confused','confusing'],['항구','port','harbour','airport'],
  ['선명한','crisp','sharp','smart'],['기말고사','final exam','finals','midterm'],
  ['엘리베이터','elevator','lift','raise'],['전화하다','phone','call','message'],
  ['들어 올리다','lift','raise','elevator'],['전화기','telephone','phone','call'],
  ['사진을 찍다','take','photograph','film'],['사진을 찍다','photograph','take photos','photos'],
  ['전구','bulb','light bulb','light'],['빌리다','borrow','borrow','lend'],
  ['자전거를 타다','bike','ride a bicycle','bicycle'],['교장','headteacher','headmaster','teacher'],
  ['조언','pointer','a piece of advice','point'],['롤러코스터','roller coaster','rollercoaster','roller skates'],
 ]){
  const item=groups.get(groupKey(ko))!.find(i=>i.en===en&&i.ko===ko)!
  const q=question(item,'spelling',baseItems)
  for(const strict of [false,true]){
   expect(check(item,q,answer,strict),en).toBe('correct')
   expect(check(item,q,wrong,strict),en).toBe('wrong')
  }
 }
 const autumn=groups.get('가을')!.find(i=>i.en==='autumn')!
 const q=question(autumn,'spelling',baseItems)
 expect(check(autumn,q,'Fall')).toBe('correct')
 expect(check(autumn,q,'Fall',true)).toBe('wrong')
 expect(check({...autumn,id:'user-example'},q,'fall')).toBe('wrong')
 expect(check({...autumn,ko:'다른 뜻'},q,'fall')).toBe('wrong')
 expect(check({...autumn,en:'other'},q,'fall')).toBe('wrong')
})
