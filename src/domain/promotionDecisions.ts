import type {Decision,Prefs} from './model'

const key=(d:Decision)=>d.level+'/'+d.start+'/'+d.grade

// A one-course reassessment travels in the existing private course slot.
// A reserved anchor is never a submitted question. An old client round-trips
// it as "stay". A copied backup cannot reassign a different account.
const wordReview='@dayling-reassess-words-v2:'
export const isReviewSlot=(d:Decision)=>d.level===1&&d.start===0&&d.grade===0&&d.choice==='stay'&&
 !d.carry.length&&d.anchor.startsWith(wordReview)
export function reassessment(d:Decision|undefined){
 const owner=globalThis.daylingAccess?.account?.id
 if(!owner||!d||!isReviewSlot(d))return
 const anchor=wordReview+owner
 if(d.anchor===anchor)return 'assigned'
 if(d.anchor===anchor+':stay')return 'deferred'
}

// A completed step survives a concurrent "practise more", an old settings
// snapshot, and changes to another course. Keep manual starting paths separate.
export function combineDecisions(...sets:(Decision[]|undefined)[]){
 const rows=new Map<string,Decision>()
 for(const set of sets)for(const d of set??[]){
  const id=key(d)
  const other=rows.get(id)
  if(!other){rows.set(id,d);continue}
  if(other.choice!==d.choice){
   if(d.choice==='advance')rows.set(id,d)
   continue
  }
  // A learner's later "practise more" must survive merging a device that
  // still has the initial assignment. Neither one can undo an advance.
  if(isReviewSlot(d)&&isReviewSlot(other)){
   if(d.anchor===other.anchor+':stay'){rows.set(id,d);continue}
   if(other.anchor===d.anchor+':stay')continue
  }
  const first=d.at<other.at||d.at===other.at&&d.anchor<other.anchor?d:other
  // Both offline devices may have chosen the same grade with different
  // remaining sets. Already submitted attempts discharge the union on replay.
  const carry=[...new Set([...other.carry,...d.carry])].sort()
  rows.set(id,{...first,carry})
 }
 return [...rows.values()].sort((a,b)=>a.level-b.level||a.start-b.start||a.grade-b.grade)
}

export function preserveDecisions(prefs:Prefs,...sources:Prefs[]){
 const decisions=combineDecisions(prefs.decisions,...sources.map(p=>p.decisions))
 return decisions.length?{...prefs,decisions}:prefs
}
