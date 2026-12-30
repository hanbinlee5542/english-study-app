// Shared with the offline lexicon compiler. A spelling never selects its
// grade by itself. The full saved meaning is the boundary for each move.
const topics=['일상','음식','여행','취미','학교','직장','감정','쇼핑','건강','자연','사회','기술']
function lines(source:string){
 return source.split(/\r?\n/).filter(line=>line.trim()&&!line.startsWith('#'))
}
export function parsePlacements(text:string,revision=false){
 const map=new Map<string,{from:number,grade:number,band:number}>()
 for(const line of lines(text)){
  const [term,ko,from,to,band,...rest]=line.split('|')
  const key='base-'+term+'|'+ko
  if(!/^[a-z]+(?:-[a-z]+)*$/.test(term)||!ko||rest.length||map.has(key)||
     !/^[1-4]$/.test(band)||
     (revision?(!/^[0-6]$/.test(from)||!/^[0-6]$/.test(to)||Math.abs(Number(to)-Number(from))>1||(+to>=2&&band!=='3')):
       (!/^[0-3]$/.test(from)||!/^[012]$/.test(to)||+from<+to))||
     (to==='2'&&band!=='3')||(to==='1'&&!/^[23]$/.test(band)))
   throw Error('초급 출제 구간을 확인해 주세요. '+line)
  map.set(key,{from:+from,grade:+to,band:+band})
 }
 return map
}

// Advice is keyed to the exact saved meaning. Never use one gloss for all
// the readings of a spelling (e.g. train as a noun and a verb).
export function parseStarterTips(sources:string[]){
 const tips=new Map<string,string>()
 for(const source of sources)for(const line of lines(source)){
  const [term,ko,tip,...rest]=line.split('|')
  const id='base-'+term+'|'+ko
  if(!/^[a-z]+(?:-[a-z]+)*$/.test(term)||!ko||ko.trim()!==ko||rest.length||
     !tip||tip!==tip.trim()||!/[가-힣]/.test(tip)||!/[.!?]$/.test(tip)||tips.has(id))
   throw Error('초급 풀이를 확인해 주세요. '+line)
  tips.set(id,tip)
 }
 return tips
}

export function parsePrimaryContexts(text:string){
 const map=new Map<string,string>()
 for(const line of lines(text)){
  const [term,ko,context,...rest]=line.split('|')
  const key='base-'+term+'|'+ko
  if(!/^[a-z]+(?:-[a-z]+)*$/.test(term)||!ko||rest.length||map.has(key)||
     !context||!/[가-힣]/.test(context)||context.trim()!==context)
   throw Error('기존 뜻의 상황을 확인해 주세요. '+line)
  map.set(key,context)
 }
 return map
}

export function parseStarter(text:string){
 const result=[]
 let grade=-1,band=0,topic='',pos=''
 for(const line of lines(text)){
  if(line.startsWith('@')){
   // B1 and B2 additions use the regular band.
   const match=/^@([0-4]) ([1-4]) (\S+) (\S+)$/.exec(line)
   if(!match||!topics.includes(match[3])||(+match[1]>=3&&match[2]!=='3'))throw Error('초급 분류를 확인해 주세요. '+line)
   ;[grade,band,topic,pos]=[+match[1],+match[2],match[3],match[4]]
   continue
  }
  const [en,gloss,example,exampleKo,tip,ipa='',context='',...rest]=line.split('|')
  const [ko,...meanings]=(gloss??'').split('/')
  if(grade===-1||rest.length||!/^[A-Za-z]+(?:-[A-Za-z]+)*$/.test(en)||
    ![ko,...meanings,exampleKo,tip].every(s=>s&&/[가-힣]/.test(s)&&s.trim()===s)||
    !/^[A-Z].+[.!?]$/.test(example)||!example.includes(' ')||/[\t{}]|  /.test(line)||
    new Set([ko,...meanings]).size!==meanings.length+1)
   throw Error('초급 뜻·예문·풀이를 확인해 주세요. '+line)
  result.push({en,grade,band,topic,pos,ko,meanings,example,exampleKo,tip,ipa,context})
 }
 return result
}
