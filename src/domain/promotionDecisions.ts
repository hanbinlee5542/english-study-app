import type {Decision,Prefs} from './model'

const key=(d:Decision)=>d.level+'/'+d.start+'/'+d.grade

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
