import {issuedEdition} from './editions'
import {profileSchema,type Profile,type Question,type Meta,type Item} from './model'
import {fitsBlank} from './blank'
import {asWords,normalize} from './normalize'

function requireValid(valid:unknown,field:string):asserts valid{
 if(!valid)throw new Error(field+' 기록을 확인해 주세요.')
}
function validateMeta(id:string,m:Meta){
 if(m.custom)requireValid(id.startsWith('user-')&&m.custom.id===id&&m.custom.en.trim(),'개인 자료')
 else if(id.startsWith('user-'))requireValid(m.deleted===true&&!m.saved&&!m.favorite&&!m.tags.length&&!m.memo,'개인 자료')
}

function checkIndexes(values:number[],limit:number){
 return values.length<=limit&&new Set(values).size===values.length&&values.every(x=>x<limit)
}

function validateQuestion(q:Question,entry?:Item){
 if(q.edition!==undefined)requireValid(q.item.startsWith('drill:'),'공용 문장 버전')
 const pick=q.type==='choice'||q.type==='listen'
 const words=q.type==='order'
 const options=new Set(q.choices.map(s=>normalize(s).replaceAll(' ','')))
 requireValid(pick?q.choices.length===4&&options.size===4&&!options.has(''):!q.choices.length,'보기')
 requireValid(words?q.words.length>1&&checkIndexes(q.words,q.words.length):!q.words.length,'단어 순서')
 if(q.personal){
  requireValid(q.item.startsWith('user-')&&q.personal.en.trim()&&q.personal.ko.trim(),'개인 문제')
  if(pick)requireValid(q.choices.includes(q.personal.ko),'개인 보기')
 }
 if(q.gapLength!==undefined)requireValid(q.type==='blank','빈칸 유형')
 const en=q.personal?.en??(entry&&issuedEdition(entry,q).en)
 if(en){
  const length=asWords(en).length
  if(words)requireValid(q.words.length===length,'문장 길이')
  if(q.type==='blank')requireValid(fitsBlank(asWords(en),q),'빈칸')
 }else if(q.type==='blank')requireValid(q.gap+(q.gapLength??1)<=3000,'빈칸')
}

// Public content may be updated or unavailable offline. Preserve its identifiers and
// validate cross-references inside the user's own records independently of downloads.
export function verify(data:unknown,catalog?:ReadonlyMap<string,Item>):Profile{
 const p=profileSchema.parse(data)
 const questions=new Map<string,{owner:string,question:Question}>()
 const entry=(id:string)=>{
   if(id.startsWith('user-')){
    const meta=p.meta[id]
    requireValid(meta?.custom||meta?.deleted,'개인 표현')
    return meta.custom
   }
   return catalog?.get(id)
 }
 for(const [id,m] of Object.entries(p.meta))validateMeta(id,m)
 for(const [id,c] of Object.entries(p.conflicts)){
  requireValid(c.id===id&&p.meta[c.item],'보관한 사본')
  validateMeta(c.item,c.version)
 }
 for(const [id,s] of Object.entries(p.sessions)){
   requireValid(id===s.id&&s.total>0,'학습 세트')
   if(s.mode==='endless')requireValid((s.criteria?.size===0||s.pool.length)&&s.types.length,'무제한 학습')
   if(s.mode==='test')requireValid(s.total>=10&&s.total<=30&&s.queue.length<=s.total,'진단')
   else requireValid(s.total===s.queue.filter(q=>q.retry===0).length,'문제 수')
   const pool=new Set(s.pool)
   requireValid(pool.size===s.pool.length&&Object.keys(s.poolSenses??{}).every(id=>pool.has(id)),'출제 범위')
   for(const key of pool)entry(key)
   for(const q of s.queue){
    requireValid(!questions.has(q.id),'중복 문제')
    validateQuestion(q,entry(q.item))
    questions.set(q.id,{owner:id,question:q})
   }
   const current=s.queue[s.cursor]
   requireValid(checkIndexes(s.order,current.words.length),'배열 답안')
   if(s.submitted){
    const a=p.attempts[s.submitted]
    requireValid(a&&a.session===id&&a.qid===current.id,'제출한 답')
   }
 }
 const seen=new Map<string,string>()
 for(const [id,a] of Object.entries(p.attempts)){
  const s=p.sessions[a.session]
  requireValid(id===a.id&&s&&a.assessment===(s.mode==='test'),'풀이 이력')
  entry(a.item)
   if(a.edition!==undefined)requireValid(a.item.startsWith('drill:'),'공용 문장 이력')
  const ref=questions.get(a.qid)
  // When two offline devices take different branches, the retained queue may
  // omit a question. Its independent attempt is still a valid part of history.
  if(ref){
    const q=ref.question
    requireValid(ref.owner===a.session&&q.item===a.item&&q.type===a.type&&q.retry===a.retry&&q.edition===a.edition,'문제와 풀이')
  }
  const identity=JSON.stringify([a.session,a.item,a.type,a.retry])
  requireValid(!seen.has(a.qid)||seen.get(a.qid)===identity,'중복 풀이')
  seen.set(a.qid,identity)
  requireValid(a.result==='self'||a.selfOK===undefined,'직접 확인')
  if(a.result==='revealed'||a.result==='wrong')requireValid(a.rating===1,'복습 등급')
 }
 for(const [key,n] of Object.entries(p.seconds)){
  const day=key.slice(0,10)
  const value=Date.parse(day+'T00:00:00Z')
  requireValid(/^\d{4}-\d\d-\d\d-.+$/.test(key)&&Number.isFinite(value)&&new Date(value).toISOString().startsWith(day)&&n<=86400*2,'학습 시간')
 }
 return p
}
