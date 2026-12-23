import type { Meta, Profile } from '../domain/model'
import { same } from './merge'

export type Operation =
  | { kind:'move'; folder:string }
  | { kind:'addTags'|'removeTags'; tags:string[] }
  | { kind:'star'|'unstar'|'unsave' }

export type Revision={id:string; before:Meta; after:Meta}

function revise(m:Meta,operation:Operation):Meta{
  switch(operation.kind){
    case 'move':return {...m,folder:operation.folder.trim()||m.folder}
    case 'addTags':return {...m,tags:[...new Set([...m.tags,...operation.tags])]}
    case 'removeTags':return {...m,tags:m.tags.filter(t=>!operation.tags.includes(t))}
    case 'star':return {...m,favorite:true}
    case 'unstar':return {...m,favorite:false}
    case 'unsave':return {...m,saved:false}
  }
}

export function organizePreview(meta:Profile['meta'], ids:Set<string>, operation:Operation) {
  const revisions:Revision[]=[]
  for(const id of ids){
    const before=meta[id]
    if(!before?.saved||before.deleted)continue
    const after=revise(before,operation)
    if(!same(after,before))revisions.push({id,before,after})
  }
  return revisions
}

// Each change is conditional on the exact version the user saw. Reverse revisions
// have the same guard, so a later edit or deletion cannot be erased by undo.
export function applyRevisions(profile:Profile,revisions:Revision[],now=Date.now()){
  const undo:Revision[]=[]
  const meta={...profile.meta}
  for(const {id,before,after} of revisions){
    if(!same(meta[id],before))continue
    const updated={...after,updated:Math.max(now,before.updated+1)}
    meta[id]=updated
    undo.push({id,before:updated,after:before})
  }
  return {profile:undo.length?{...profile,meta}:profile,undo,skipped:revisions.length-undo.length}
}

export function tagNames(value:string){
  return [...new Set(value.split(/[,#]/).map(v=>v.trim()).filter(Boolean))]
}
