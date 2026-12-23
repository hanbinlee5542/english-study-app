import {useState} from 'react'
import {BookOpen,ChevronDown,ChevronRight,Search} from 'lucide-react'
import {grammar,grammarIndex,type GrammarEntry} from '../content/grammar'
import {Dialog,Empty,Listen} from './primitives'

function GrammarNote({entry}:{entry:GrammarEntry}){
 const [,structure,description,sample,ko]=entry
 return <div className="stack grammar-note">
  <strong className="accent">{structure}</strong>
  <p>{description}</p>
  <div className="model-sentence">
    <div className="spread"><span lang="en">{sample}</span><Listen phrase={sample} label="문법 예문 듣기"/></div>
    <small>{ko}</small>
  </div>
 </div>
}

export function Grammar({query}:{query:string}){
 const term=query.toLowerCase().replaceAll(' ','').trim()
 const list=grammar.filter(row=>row.join(' ').toLowerCase().replaceAll(' ','').includes(term))
 return list.length?<div className="grammar-list">{list.map(entry=>
  <details key={entry[0]}><summary>{entry[0]}<ChevronDown size={18}/></summary>
  <GrammarNote entry={entry}/></details>)}</div>:<Empty icon={<Search/>} title="검색 결과가 없어요" note="다른 문법 이름이나 영어 표현으로 검색해 보세요."/>
}

export function GrammarLink({name}:{name:string}){
 const [open,setOpen]=useState(false)
 const entry=grammarIndex.get(name)
 if(!entry)return null
 return <>
   <button type="button" className="grammar-link text-action accent" aria-haspopup="dialog" aria-label={name+' 문법 사전 열기'} onClick={()=>setOpen(true)}>
     <BookOpen size={17}/>문법 사전에서 보기<ChevronRight size={16}/>
   </button>
   {open&&<Dialog title={name} close={()=>setOpen(false)}>
     <div className="stack">
       <GrammarNote entry={entry}/>
       <button type="button" className="secondary" onClick={()=>setOpen(false)}>해설로 돌아가기</button>
     </div>
   </Dialog>}
 </>
}
