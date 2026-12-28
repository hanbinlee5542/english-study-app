import * as z from 'zod/mini'

export const levels=['단어','짧은 표현','초단문','기초 문장','확장 문장','복합 문장','장문','심화 장문']
export const grades=['Pre-A1','A1','A2','B1','B2','C1','C2']
export const gradeLabels=['입문','기초','초급','중급','중상급','고급','심화']
export const kinds=['영어 → 한국어','한국어 → 영어','객관식','빈칸 채우기','단어 배열','직접 영작','받아쓰기','듣고 뜻 고르기','따라 말하기','영어로 말하기','그림 묘사']
export const skills=['뜻 이해','철자','듣기','말하기','문장 활용']
export const mastery=['미학습','취약','학습 중','익숙함','암기 완료','장기 기억']
export const labels=['다시','어려움','보통','쉬움']
export const topics=['일상','음식','여행','취미','학교','직장','감정','쇼핑','건강','자연','사회','기술']
export const taskTypes=['meaning','spelling','choice','blank','order','write','dictate','listen','repeat','speak','describe'] as const
export type Task = typeof taskTypes[number]
export const skillOf:Record<Task,number>={meaning:0,spelling:1,choice:0,blank:4,order:4,write:4,dictate:2,listen:2,repeat:3,speak:3,describe:4}
export const taskLabel=(t: Task)=>kinds[taskTypes.indexOf(t)]

const intBetween=(min:number,max:number)=>z.int().check(z.gte(min),z.lte(max))
const index=z.int().check(z.gte(0))
const seconds=z.number().check(z.gte(0))
const key=z.string().check(z.minLength(1),z.maxLength(180),
 z.refine(x=>!Object.hasOwn(Object.prototype,x)&&x!=='prototype'&&!/[\0-\x1f]/.test(x)))
const text=z.string().check(z.maxLength(3000),z.refine(v=>!v.includes('\u0000')))
const filled=text.check(z.minLength(1))
const optionalText=z.optional(text)
const textList=z.array(text)
const optionalList=z.optional(textList)
const time=intBetween(0,8640000000000000)
const level=intBetween(1,8)
const grade=intBetween(0,6)
const task=z.enum(taskTypes)
const configSchema=z.object({
 level,grade:z.nullable(grade),allGrades:z.optional(z.boolean()),access:z.optional(z.enum(['verified','preview'])),types:z.array(task).check(z.minLength(1)),manualTypes:z.optional(z.boolean()),topic:text,query:text,queryExact:z.optional(z.boolean()),
 size:intBetween(0,200),review:intBetween(-1,100),
 autoGrade:z.optional(z.boolean()),focus:z.optional(z.enum(['remaining','boost','carry'])),origin:z.optional(grade),
 remainingTotal:z.optional(index)
})
export type Config=z.infer<typeof configSchema>
// One monotonic decision per course and starting path. Carry stores only
// outstanding definition keys at the instant of an affirmative answer.
export const decisionSchema=z.object({
 level,start:grade,grade:intBetween(0,5),at:time,anchor:key,choice:z.enum(['advance','stay']),
 carry:z.array(filled)
}).check(z.refine(d=>d.start<=d.grade&&((d.choice==='advance'&&d.grade>=2)||!d.carry.length)&&
 new Set(d.carry).size===d.carry.length&&d.carry.every(k=>k.includes('|'))))
export type Decision=z.infer<typeof decisionSchema>
const prefsSchema=z.object({
 decisions:z.optional(z.array(decisionSchema).check(z.refine(a=>new Set(a.map(d=>[d.level,d.start,d.grade].join('/'))).size===a.length))),
 updated:time,name:text,theme:z.enum(['light','dark','system']),goal:intBetween(1,720),
 audioRate:z.number().check(z.gte(.4),z.lte(2)),voice:text,repeats:intBetween(1,5),playQuestion:z.boolean(),playAnswer:z.boolean(),
 strict:z.boolean(),config:configSchema,assessed:z.nullable(grade),assessedAt:time,
 reminder:z.string().check(z.regex(/^([01]\d|2[0-3]):[0-5]\d$|^$/)),bilingual:z.boolean()
})
export type Prefs=z.infer<typeof prefsSchema>
const placement={priorGrade:z.optional(z.nullable(grade)),band:z.optional(intBetween(1,4))}
const senseSchema=z.object({
 ...placement,
 en:z.optional(filled),alt:optionalList,grade,topic:text,topics:textList,ko:filled,meanings:textList,pos:text,ipa:text,
 context:optionalText,example:optionalText,exampleKo:optionalText,tip:optionalText,related:optionalText,variants:optionalText
})
export type Sense=z.infer<typeof senseSchema>
export const itemSchema=z.object({
 ...placement,
 senses:z.optional(z.array(senseSchema)),context:optionalText,pattern:z.optional(key),slot:z.optional(key),
 id:key,en:filled,ko:text,topic:text,topics:optionalList,grade,level,
 alt:optionalList,meanings:optionalList,example:optionalText,exampleKo:optionalText,
 grammar:optionalText,tip:optionalText,pos:optionalText,ipa:optionalText,variants:optionalText,
 related:optionalText,opposite:optionalText,synonym:optionalText,literal:optionalText,
 chunks:z.optional(z.array(z.tuple([text,text]))),picture:optionalText,keywords:optionalList,
})
export type Item=z.infer<typeof itemSchema>
const metaSchema=z.object({
 updated:time,saved:z.boolean(),favorite:z.boolean(),known:z.boolean(),folder:text,tags:textList,memo:text,
 manualBySense:z.optional(z.array(z.object({sense:filled,state:intBetween(0,5)}))),
 manual:z.nullable(intBetween(0,5)),sense:z.optional(filled),custom:z.optional(itemSchema),deleted:z.optional(z.boolean())
})
export type Meta=z.infer<typeof metaSchema>
export function emptyMeta():Meta{
 return {updated:0,saved:false,favorite:false,known:false,folder:'기본',tags:[],memo:'',manual:null}
}
export const blankLimit=5
const questionSchema=z.object({
 bridge:z.optional(z.literal(true)),
 edition:z.optional(intBetween(1,65535)),
 practiceCompleted:z.optional(z.literal(true)),
 personal:z.optional(z.object({en:filled,ko:filled})),
 id:key,item:key,sense:optionalText,cue:optionalText,type:task,retry:intBetween(0,2),choices:textList,words:z.array(index),gap:index,gapLength:z.optional(intBetween(2,blankLimit)),backup:z.optional(task)
})
export type Question=z.infer<typeof questionSchema>
const attemptSchema=z.object({
 // Optional on imported histories. New answers persist the policy in the immutable ID.
 policy:z.optional(z.enum(['choice','bridge'])),
 edition:z.optional(intBetween(1,65535)),
 id:key,session:key,qid:key,item:key,sense:optionalText,type:task,retry:intBetween(0,2),time,updated:time,answer:text,
 result:z.enum(['correct','wrong','self','revealed']),hint:z.boolean(),rating:z.union([z.literal(1),z.literal(2),z.literal(3),z.literal(4)]),
 duration:seconds,assessment:z.boolean(),selfOK:z.optional(z.boolean())
})
export type Attempt=z.infer<typeof attemptSchema>
const sessionSchema=z.object({
 id:key,title:text,updated:time,started:time,finished:time,mode:z.enum(['normal','test','endless']),
 queue:z.array(questionSchema).check(z.minLength(1)),cursor:index,total:index,
 draft:text,order:z.array(index),hints:textList,submitted:z.nullable(key),pool:z.array(key),criteria:z.optional(configSchema),
 poolSenses:z.optional(z.record(key,text)),types:z.array(task),estimate:grade,activeSeconds:seconds,finalRound:z.boolean()
}).check(z.refine(s=>s.cursor<s.queue.length))
export type Session=z.infer<typeof sessionSchema>
const conflictId=z.string().check(z.minLength(1),z.maxLength(215))
const conflictSchema=z.object({id:conflictId,item:key,version:metaSchema})
export type Conflict=z.infer<typeof conflictSchema>
export const profileSchema=z.object({
 version:z.literal(1),prefs:prefsSchema,meta:z.record(key,metaSchema),attempts:z.record(key,attemptSchema),
 sessions:z.record(key,sessionSchema),seconds:z.record(key,seconds),
 conflicts:z.record(conflictId.check(z.refine(x=>!Object.hasOwn(Object.prototype,x))),conflictSchema)
})
export type Profile=z.infer<typeof profileSchema>
export const initialConfig:Config={level:1,grade:null,types:['choice','spelling','meaning'],topic:'',query:'',size:10,review:-1}
export function initialProfile():Profile{
 return {version:1,prefs:{updated:0,name:'',theme:'light',goal:30,audioRate:1,voice:'',repeats:1,playQuestion:false,playAnswer:false,
 strict:false,config:{...initialConfig,types:[...initialConfig.types]},assessed:null,assessedAt:0,reminder:'',bilingual:false},
 meta:{},attempts:{},sessions:{},seconds:{},conflicts:{}}
}
export const uid=()=>crypto.randomUUID()
export function dateKey(v:Date|number=Date.now()){
 const d=new Date(v)
 return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export function shift(d:Date|number,n:number){
 const dt=new Date(d)
 dt.setDate(dt.getDate()+n)
 return dt
}
export const dateFormat=(d:Date|number,withDay=false)=>new Intl.DateTimeFormat('ko-KR',{month:'long',day:'numeric',...(withDay?{weekday:'long'}:{})}).format(d)
export const fullDate=(d:Date|number)=>new Intl.DateTimeFormat('ko-KR',{year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(d)
export const pct=(n:number,d:number)=>d?Math.round(n/d*100):null
export const duration=(seconds:number)=>seconds<60 && seconds>0?Math.floor(seconds)+'초':Math.floor(seconds/60)+'분'
export const taskPrompt: Record<Task,string>={
 meaning:'우리말 뜻을 입력하세요',spelling:'영어로 입력하세요',choice:'알맞은 뜻을 고르세요',blank:'빈칸에 들어갈 말을 쓰세요',
 order:'단어를 순서대로 배열하세요',write:'영어 문장으로 써 보세요',dictate:'들리는 대로 받아쓰세요',listen:'듣고 알맞은 뜻을 고르세요',
 repeat:'듣고 따라 말해 보세요',speak:'영어로 말해 보세요',describe:'그림을 영어로 묘사하세요'
}
