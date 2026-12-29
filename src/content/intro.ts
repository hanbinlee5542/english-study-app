import type {Item} from '../domain/model'

// One short expression and one complete use. A spelling lesson and a
// sentence lesson have distinct IDs even when they share the recording.
export function introPairs(text:string){
 const items:Item[]=[]
 const keys=new Set<string>()
 let topic='',band=0,level=0
 for(const line of text.split(/\r?\n/)){
  if(!line||line.startsWith('#'))continue
  if(line.startsWith('@')){
   const header=/^@([1-4]) ([34]) (\S+)$/.exec(line)
   if(!header)throw Error('입문 묶음 분류 오류 '+line)
   band=+header[1]
   level=+header[2]
   topic=header[3]
   continue
  }
  const [phrase,meaning,sentence,translation,tip,grammar,also='',variants='',...rest]=line.split('|')
  const english=(s:string)=>/^[a-zA-Z][a-zA-Z ,?!.']+$/.test(s)&&s.trim()===s&&s.includes(' ')
  const complete=(s:string)=>english(s)&&/^[A-Z].+[.!?]$/.test(s)
  const normalized=(s:string)=>' '+s.toLowerCase().replace(/[!?.,]/g,'')+' '
  const id='base-intro-'+phrase.toLowerCase().replace(/[^a-z]+/g,'-').replace(/-$/,'')
  const words=also?also.split(';'):undefined
  const other=variants?variants.split(';'):undefined
  if(!band||rest.length||keys.has(id)||keys.has(id+'-sentence')||!english(phrase)||!complete(sentence)||/  |\t/.test(line)||
    !normalized(sentence).includes(normalized(phrase))||
    ![meaning,translation,tip,grammar].every(t=>t&&t.trim()===t&&/[가-힣]/.test(t))||
    !/[.!?]$/.test(tip)||words?.some(s=>!english(s)&&!/^[a-zA-Z]+$/.test(s))||other?.some(s=>!complete(s)))
    throw Error('입문 표현과 문장을 확인해 주세요. '+line)
  keys.add(id)
  keys.add(id+'-sentence')
  const shared={grade:0,priorGrade:null,band,topic,tip,grammar}
  items.push({...shared,id,level:2,en:phrase,ko:meaning,example:sentence,exampleKo:translation,alt:words},
   {...shared,id:id+'-sentence',level,en:sentence,ko:translation,alt:other})
 }
 return items
}
