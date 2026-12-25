import type {Item,Question} from './model'
import {recordedSense} from './legacySenses'
import {introBuild} from '../beta/edition'

// Keep old wording out of search and scheduling. Only issued questions can
// open it. Backups from before the first edit have no edition number.
const editions=new WeakMap<Item,{index:number,versions:Item[]}>()
// Backups can be inspected without a catalog. Only registered bundled
// sentence IDs can carry an edition without a word or phrase sense.
const bundledTranslations=new Map<string,string[]>(introBuild?[]:[
 ['base-the-proposal-sparked-widespread-public-scrutiny',['그 제안은 광범위한 대중의 검증을 촉발했어요.']],
 ['base-that-makes-sense',['그 말이 일리가 있어요.']],
 ['base-i-was-worried-that-i-wouldn-t-know-anyone-at-the-event-but-a-woman-i-met-at-the-door-introduced-me-to-her-friends',
  ['행사에 아는 사람이 없을까 봐 걱정했는데 입구에서 만난 분이 친구들을 소개해 줬어요.']]
])
export function registerTranslations(item:Item){
 const previous=bundledTranslations.get(item.id)
 if(previous)registerEditions(item,previous.map(ko=>({...item,ko})))
}

export function registerEditions(current:Item,previous:Item[]){
 const versions=[...previous,current]
 for(const [index,item] of versions.entries()){
  if(item.id!==current.id)throw Error('문제 식별자가 일치하지 않아요.')
  editions.set(item,{index,versions})
 }
}

// Index the old answer sets by the tested sense, not the whole headword.
// Add a row only when an accepted answer is withdrawn. Extra synonyms
// remain compatible with previously issued questions.
const oldAnswers=new Map<string,string[][]>([
 ['base-dream|꿈',[['희망']]],
 ['base-lot|많음',[['무리']]],
 ['base-free|자유로운',[['자유인']]],
 ['base-key|키',[['건반','자판']]],
 ['base-line|한 줄',[['글 한 줄','대사','행','가사 한 줄']]],
 ['base-offer|제안',[['제의','특별 판매','제시 가격']]],
 ['base-can|캔',[['통조림','깡통']]],
 ['base-smoke|담배를 피우다',[['흡연하다','담배 피다']]],
 ['base-downtown|시내로',[['도심으로','시내에서']]],
 ['base-express|급행의',[['고속의','급행','속달의','특급의']]],
 ['base-code|번호',[['인증 번호','인증 코드','비밀번호','코드']]],
 ['base-cough|기침',[['마른기침']]],
 ['base-welcome|환영받는',[['환영하는','환영받다','환영받는 사람']]],
 ['base-gymnasium|실내 체육관',[['체육관','강당']]],
 ['phrase:subway-line|지하철 노선',[['지하철 호선','지하철 선로']]]
])

// A known mismatch (for example a job offer vs. a sale) should not
// prompt for self-grading. Earlier sessions still accept that answer.
export function withdrawnAnswer(item:Item,match:(value:string)=>boolean){
 const versions=oldAnswers.get(item.id+'|'+item.ko)
 return !!versions&&versions.slice(0,editionOf(item)).some(answers=>answers.some(match))
}

export function validEdition({item,edition,sense}:Pick<Question,'item'|'edition'|'sense'>,current?:Item){
 if(edition===undefined)return true
 if(!sense&&bundledTranslations.has(item)){
  const latest=current?editions.get(current)?.index:bundledTranslations.get(item)?.length
  return (!current||item===current.id)&&latest!==undefined&&edition<=latest
 }
 if(item.startsWith('drill:')||item.startsWith('lesson:'))return !current||edition<=(editions.get(current)?.index??0)
 return !!sense&&edition<=(oldAnswers.get(item+'|'+sense)?.length??0)
}

export function editionOf(item:Item){
 if(item.level<=2){
  const keys=oldAnswers.get(item.id+'|'+item.ko)
  if(keys){
   const index=keys.findIndex(key=>key.length===(item.meanings?.length??0)&&key.every((v,n)=>v===item.meanings?.[n]))
   return index<0?keys.length:index
  }
 }
 return editions.get(item)?.index??0
}

// Reopening the same edition must give the same item, including for a
// phrase whose spelling and ID stayed fixed when its answer set changed.
const priorReadings=new WeakMap<Item,Map<string[],Item>>()
export function issuedEdition(item:Item,q:Pick<Question,'edition'|'sense'>):Item{
 const index=q.edition??0
 if(item.level<=2){
  const ko=recordedSense(item.id,q.sense)??item.senses?.[0]?.ko??item.ko
  const meanings=oldAnswers.get(item.id+'|'+ko)?.[index]
  if(meanings){
   const versions=priorReadings.get(item)??new Map<string[],Item>()
   const earlier=versions.get(meanings)
   if(earlier)return earlier
   const restored={...item,...(item.ko===ko?{meanings}:{}),
    senses:item.senses?.map(s=>s.ko===ko?{...s,meanings}:s)}
   versions.set(meanings,restored)
   priorReadings.set(item,versions)
   return restored
  }
 }
 return editions.get(item)?.versions[index]??item
}
