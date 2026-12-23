import {useState} from 'react'
import {BookOpen,ChevronDown,ChevronRight,Search} from 'lucide-react'
import {searchGrammar,grammarIndex,type GrammarEntry} from '../content/grammar'
import {Dialog,Empty,Listen} from './primitives'

// Keep a suffix such as -selves on one line, including in large text.
function readable(text:string){
 return text.replace(/(^|\s)-(?=[a-z])/g,'$1\u2011')
}

function GrammarNote({entry}:{entry:GrammarEntry}){
 const [,structure,description,sample,ko]=entry
 return <div className="stack grammar-note">
  <strong className="accent">{readable(structure)}</strong>
  <p>{readable(description)}</p>
  <div className="model-sentence">
    <div className="spread"><span lang="en">{sample}</span><Listen phrase={sample} label="문법 예문 듣기"/></div>
    <small>{ko}</small>
  </div>
 </div>
}

export function Grammar({query}:{query:string}){
 const list=searchGrammar(query)
 return list.length?<div className="grammar-list">{list.map(entry=>
  <details key={entry[0]}><summary>{entry[0]}<ChevronDown size={18}/></summary>
  <GrammarNote entry={entry}/></details>)}</div>:<Empty icon={<Search/>} title="검색 결과가 없어요" note="다른 문법 이름이나 영어 표현으로 검색해 보세요."/>
}

export function GrammarLink({name,showName=false,back='해설로 돌아가기'}:{name:string,showName?:boolean,back?:string}){
 const [open,setOpen]=useState(false)
 const entry=grammarIndex.get(name)
 if(!entry)return null
 return <>
   <button type="button" className="grammar-link text-action accent" aria-haspopup="dialog" aria-label={name+' 문법 사전 열기'} onClick={event=>{
     event.currentTarget.focus({preventScroll:true})
     setOpen(true)
   }}>
     <BookOpen size={17}/><span>{showName?name+' 문법 보기':'문법 사전에서 보기'}</span><ChevronRight size={16}/>
   </button>
   {open&&<Dialog title={name} close={()=>setOpen(false)}>
     <div className="stack">
       <GrammarNote entry={entry}/>
       <button type="button" className="secondary" onClick={()=>setOpen(false)}>{back}</button>
     </div>
   </Dialog>}
 </>
}
