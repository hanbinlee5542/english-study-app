import {asWords} from './normalize'
import {emptyMeta,type Item,type Meta,type Profile,type Question} from './model'

export function levelOf(en:string){
 const n=asWords(en).length
 return n===1?1:n<=3&&!/[.?!]$/.test(en)?2:n<=3?3:n<=6?4:n<=9?5:n<=13?6:n<=19?7:8
}

// A question already issued keeps its original wording. This temporary
// view never goes back into the library, the review queue or a share.
export function issuedPersonal(q:Question,meta:Meta|undefined):Item|undefined{
 if(!meta?.deleted||!q.item.startsWith('user-'))return
 const prompt=q.personal??meta.custom
 if(!prompt?.ko)return
 return {id:q.item,en:prompt.en,ko:prompt.ko,level:levelOf(prompt.en),grade:0,topic:'이전 학습'}
}

export function removePersonal(profile:Profile,id:string,now=Date.now()){
 const before=profile.meta[id]
 const item=before?.custom
 if(!id.startsWith('user-')||!item||item.id!==id||before.deleted)return profile
 // Current questions carry a copy already. Upgrade a legacy unfinished
 // set before removing its only copy of the prompt.
 let sessions=profile.sessions
 for(const s of Object.values(sessions)){
  if(s.finished||!s.queue.some(q=>q.item===id&&!q.personal))continue
  if(!item.ko.trim()||s.queue.some(q=>q.item===id&&!q.personal&&q.choices.length&&!q.choices.includes(item.ko))){
   throw new Error('진행 중인 세트의 뜻을 확인해 주세요.')
  }
  const queue=s.queue.map(q=>q.item===id&&!q.personal?{...q,personal:{en:item.en,ko:item.ko}}:q)
  if(sessions===profile.sessions)sessions={...sessions}
  sessions[s.id]={...s,queue,updated:Math.max(now,s.updated+1)}
 }
 // Only a deletion marker is synced, so another device cannot reinsert
 // a stale entry. The expression, notes, folder and tags are not retained.
 const marker:Meta={...emptyMeta(),updated:Math.max(now,before.updated+1),deleted:true}
 return {...profile,sessions,meta:{...profile.meta,[id]:marker}}
}
