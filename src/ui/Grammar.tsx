import {useState} from 'react'
import {createPortal} from 'react-dom'
import {BookOpen,ChevronDown,ChevronRight,Search} from 'lucide-react'
import {searchGrammar,grammarIndex,type GrammarEntry} from '../content/grammar'
import {Dialog,Empty,Listen} from './primitives'
import {useListField} from './listView'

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
 const [opened,setOpened]=useListField<string[]>('grammar',[])
 function toggle(term:string,open:boolean){
  setOpened(prev=>prev.includes(term)===open?prev:open?[...prev,term]:prev.filter(t=>t!==term))
 }
 return list.length?<div className="grammar-list">{list.map(entry=>
  <details key={entry[0]} data-list-row={entry[0]} open={opened.includes(entry[0])} onToggle={e=>toggle(entry[0],e.currentTarget.open)}><summary>{entry[0]}<ChevronDown size={18}/></summary>
  <GrammarNote entry={entry}/></details>)}</div>:<Empty icon={<Search/>} title="검색 결과가 없어요" note="다른 문법 이름이나 영어 표현으로 검색해 보세요."/>
}

export function GrammarLink({name,showName=false,back='해설로 돌아가기',cue}:{name:string,showName?:boolean,back?:string,cue?:string}){
 const [open,setOpen]=useState(false)
 const entry=grammarIndex.get(name)
 if(!entry)return null
 return <>
   <button type="button" className={cue?'grammar-cue':'grammar-link text-action accent'} aria-haspopup="dialog" aria-label={(cue?cue+' · ':'')+name+' 문법 사전 열기'} onClick={event=>{
     event.currentTarget.focus({preventScroll:true})
     setOpen(true)
   }}>
     {cue?<><span lang="en">{cue}</span> · {name}<BookOpen size={15}/></>:
       <><BookOpen size={17}/><span>{showName?name+' 문법 보기':'문법 사전에서 보기'}</span><ChevronRight size={16}/></>}
   </button>
   {open&&createPortal(<Dialog title={name} close={()=>setOpen(false)}>
     <div className="stack">
       {cue&&<div className="grammar-context"><small>이 문장에서</small><div className="spread"><strong lang="en">{cue}</strong><Listen phrase={cue} label="이 문장 속 표현 듣기"/></div></div>}
       <GrammarNote entry={entry}/>
       <button type="button" className="secondary" onClick={()=>setOpen(false)}>{back}</button>
     </div>
   </Dialog>,document.body)}
 </>
}
