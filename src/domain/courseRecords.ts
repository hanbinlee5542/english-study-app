import {decisionSchema,emptyMeta,uid,type Decision,type Meta,type Profile,type Question,type Attempt,type Session,type Config} from './model'
import {combineDecisions} from './promotionDecisions'

// v1.1.x discards unknown keys on every parse, even after a settings-only
// edit. These opaque, immutable identifiers survive a trip through that
// client. Never rename a historical question, session or attempt.
export function markBridge(q:Question){
 q.id='a1-'+q.id
 q.bridge=true
}
export function onBridge(q:Question){
 return !!q.bridge||q.id.startsWith('a1-')
}
export function answerId(q:Question){
 return (onBridge(q)&&!q.retry?'p2a-':'p2-')+uid()
}
export function answerPolicy(a:Attempt){
 return a.policy??(a.id.startsWith('p2a-')?'bridge':a.id.startsWith('p2-')?'choice':undefined)
}

// Carry is a narrower remaining-items practice. Persist a v1 focus so a
// device on the previous package can still open every other set. Preserve
// the starting path across an old client editing the draft.
export function assignScope(s:Session,criteria:Config){
 if(criteria.focus!=='carry'){s.criteria=criteria;return}
 s.id='carry-'+(criteria.origin??criteria.grade??0)+'-'+s.id
 s.criteria={...criteria,focus:'remaining'}
}
export function lessonScope(s:Session){
 const start=s.criteria?.focus==='remaining'&&/^carry-([0-6])-/.exec(s.id)
 return start?{...s.criteria!,origin:Number(start[1]),focus:'carry' as const}:s.criteria
}

// Keep the learner-facing model and JSON exports independent of the v1
// transport. Each course/path/grade gets a metadata document that even an
// old client can round-trip. No made-up answers, cards or time entries.
// No material uses this reserved namespace. Older releases filter metadata
// outside their catalogue. The v2 view decodes it before exposing any notes.
const prefix='@dayling-course-v1-'
const encoded=new WeakMap<Decision[],WeakMap<Profile['meta'],Profile['meta']>>()
function courseMeta(meta:Profile['meta'],decisions:Decision[]){
 let collection=encoded.get(decisions)
 if(!collection){collection=new WeakMap();encoded.set(decisions,collection)}
 const cached=collection.get(meta)
 if(cached)return cached
 const result={...meta}
 for(const d of decisions){
  const id=prefix+[d.level,d.start,d.grade].join('-')
  if(Object.hasOwn(result,id))throw Error('승급 경로가 중복됐어요.')
  result[id]={...emptyMeta(),updated:d.at,tags:[d.choice,d.anchor,...d.carry]}
 }
 collection.set(meta,result)
 return result
}
const settings=new WeakMap<Profile['prefs'],Profile['prefs']>()
export function forStorage(p:Profile):Profile{
 const {decisions}=p.prefs
 if(!decisions?.length)return p
 let prefs=settings.get(p.prefs)
 if(!prefs){
  prefs={...p.prefs}
  delete prefs.decisions
  settings.set(p.prefs,prefs)
 }
 return {...p,prefs,meta:courseMeta(p.meta,decisions)}
}

function decision(id:string,m:Meta){
 const [level,start,grade]=id.slice(prefix.length).split('-').map(Number)
 const [choice,anchor,...carry]=m.tags
 if(id!==prefix+[level,start,grade].join('-')||m.saved||m.favorite||m.known||m.custom||m.memo||
    m.manual!==null||m.manualBySense||m.deleted||m.sense||m.folder!==emptyMeta().folder)
  throw Error('승급 기록을 확인해 주세요.')
 return decisionSchema.parse({level,start,grade,choice,anchor,at:m.updated,carry})
}
export function fromStorage(p:Profile):Profile{
 const keys=Object.keys(p.meta).filter(id=>id.startsWith(prefix))
 if(!keys.length)return p
 const meta={...p.meta}
 const rows=keys.map(id=>{
  const row=decision(id,meta[id])
  delete meta[id]
  return row
 })
 const decisions=combineDecisions(p.prefs.decisions,rows)
 return {...p,meta,prefs:{...p.prefs,decisions}}
}
