import {gradeLimit} from '../beta/edition'
import { useLayoutEffect,useMemo,useRef,useState } from 'react'
import { ArrowLeft,BookMarked, BookOpen,Headphones,Download, Filter, Layers3, Plus, Play, Search, Share2, Star, Pencil, Trash2, X } from 'lucide-react'
import { useApp } from '../app'
import {useListField,useListScroll} from './listView'
import { emptyMeta, grades,levels,topics,mastery,skills,taskLabel, type Meta,type Item,type Task } from '../domain/model'
import { automaticMastery,nextLabel,summarize } from '../domain/progress'
import {manualChange,manualFor} from '../domain/manualMastery'
import {shuffle} from '../domain/plan'
import {folderCounts,folderName,masteryState,libraryMatches,matchedExcerpt,matchingLabel} from '../domain/library'
import {formCandidates} from '../content/forms'
import {searchText} from '../domain/search'
import {expressionAt} from '../content/anchors'
import {canStudy,materialState} from '../domain/validation'
import type {Usage} from '../content/reading'
import {bookmark,favoriteChange,inSense,savedItem} from '../domain/senses'
import {Grammar} from './Grammar'
import {Folders} from './Folders'
import {FolderLink} from './BookmarkFolder'
import {Organize} from './Organize'
import {tagNames} from '../storage/organize'
import {same} from '../storage/merge'
import {removePersonal} from '../domain/personal'
import { Dialog,Empty,Listen,Save,Toggle } from './primitives'
import { Explanation,type ReadingPosition } from './Feedback'
import { ImportDialog,ExportDialog } from './Import'


const tabs=['저장한 표현','전체 자료','문법 사전']
const categories=['모두','단어','짧은 표현','문장']
export function Words(){
 const {profile:p,bank,items,progress,start,setOverlay,openList,route,cloud,go}=useApp()
 const [visit]=useState(()=>{
  if(route.id!=='folder')return
  const from=history.state?.bookmark
  if(from?.owner!==cloud.user.id||typeof from.item!=='string')return
  const meta=p.meta[from.item]
  return {folder:meta?.saved&&!meta.deleted?folderName(meta):'',session:typeof from.session==='string'?from.session as string:''}
 })
 const resume=visit?.session&&Object.hasOwn(p.sessions,visit.session)?p.sessions[visit.session]:undefined
 useListScroll()
 const [tab,setTab]=useListField('tab',0)
 const [query,setQuery]=useListField('query','')
 const [examples,setExamples]=useListField('examples',false)
 const [max,setMax]=useListField('max',25)
 const [filter,setFilter]=useListField('filter',false)
 const [folderFilter,setFolder]=useListField('folderFilter',visit?.folder??'')
 const [hide,setHide]=useListField('hide',false)
 const [tagFilter,setTag]=useListField('tagFilter','')
 const [modal,setModal]=useState<'import'|'export'|'share'|'organize'|null>(null)
 const [kind,setKind]=useListField('kind',0)
 const [favorite,setFavorite]=useListField('favorite',false)
 const [topic,setTopic]=useListField('topic','')
 const [grade,setGrade]=useListField<number|null>('grade',null)
 const [level,setLevel]=useListField('level',0)
 const isGrammar=tab===2
 const saved=useMemo(()=>Object.entries(p.meta).flatMap(([id,m])=>{
  const item=items.get(id)
  return m.saved&&item?[savedItem(item,m)]:[]
 }).sort((a,b)=>p.meta[b.id].updated-p.meta[a.id].updated),[p.meta,items])
 const all=tab===1
 const source=useMemo(()=>all?bank.map(i=>i.senses?savedItem(i,p.meta[i.id]):i):saved,[all,bank,saved,p.meta])
 const counts=useMemo(()=>folderCounts(saved,p.meta,progress.states,progress.history),[saved,p.meta,progress])
 const folders=useMemo(()=>Array.from(counts.folders.keys()),[counts])
 const tags=useMemo(()=>[...new Set(saved.flatMap(i=>p.meta[i.id].tags))],[p.meta,saved])
 const folder=folders.includes(folderFilter)?folderFilter:''
 const tag=tags.includes(tagFilter)?tagFilter:''
 const activeFilters=[topic,grade===null?'':grades[grade],level?'Lv. '+level:'',all?folder:'',tag?'#'+tag:'',hide?'암기 완료 숨김':''].filter(Boolean)
 const advanced=activeFilters.length>0
 const constrained=!!(advanced||folder||kind||favorite)
 const state=(item:Item)=>masteryState(item,p.meta,progress)
 const filtered=useMemo(()=>isGrammar?[]:source.filter(i=>{
  const m=p.meta[i.id]
  return (!folder||m?.saved&&folderName(m)===folder)&&(!tag||m?.tags.includes(tag))&&
   (!kind||(kind===3?i.level>=3:i.level===kind))&&(!level||i.level===level)&&(!favorite||m?.favorite)
 }),[source,p.meta,folder,tag,kind,level,favorite,isGrammar])
 const forms=useMemo(()=>{
  const words=searchText(query).split(' ')
  if(!words[0])return []
  const spellings=formCandidates(words.join(' '))
  if(words.length===1||spellings.length)return spellings
  const match=expressionAt(words,0)
  return match?.parts.length===words.length?[inSense(match.entry,match.gloss)]:[]
 },[query])
 const matches=useMemo(()=>{
  const result=libraryMatches(filtered,p.meta,query,{allSenses:all,forms,grade,topic})
  if(!hide)return result
  const visible=(i:Item)=>state(i)<4
  return {direct:result.direct.filter(visible),examples:result.examples.filter(visible)}
 },[filtered,p.meta,query,all,forms,grade,topic,hide,progress])
 const list=useMemo(()=>!matches.direct.length?matches.examples:
  examples?[...matches.direct,...matches.examples]:matches.direct,[matches,examples])
 const complete=useMemo(()=>list.filter(i=>state(i)>=4).length,[list,p.meta,progress])
 function practice(){
  const selected=shuffle(list.filter(i=>canStudy(i))).slice(0,10)
  start('단어장 학습',selected.map((item,index)=>({item,type:index%2===0?'choice':item.level<3?'spelling':'order'})),undefined,true)
 }
 function clearAdvanced(keepFolder=false){
  setMax(25);if(!keepFolder)setFolder('');setTag('');setHide(false)
  setTopic('');setGrade(null);setLevel(0)
 }
 function clearFilters(){clearAdvanced();setKind(0);setFavorite(false);setExamples(false)}
 function switchTab(i:number,search=''){setTab(i);setQuery(search);setFilter(false);clearFilters()}
 return <div className="stack loose">
   {resume&&!resume.finished&&<button type="button" className="text-action accent resume-lesson" onClick={()=>go('study',resume.id)}><ArrowLeft size={17}/>학습으로 돌아가기</button>}
   <div className="spread wrap">
    <div className="row">
     <button className="primary" onClick={()=>setModal('import')}><Plus size={18}/>표현 추가</button>
     <button className="minor" disabled={isGrammar||!list.length} onClick={()=>setModal('export')}><Download size={17}/>내보내기</button>
     <button className="minor" disabled={isGrammar||!list.length} onClick={()=>setModal('share')}><Share2 size={17}/>공유</button>
    </div>
    <span className="sub saved-total">저장한 표현 {saved.length}개</span>
   </div>
   <section className="paper pad stack">
     <div className="tabs" role="group" aria-label="자료 범위">{tabs.map((label,i)=><button aria-pressed={i===tab} onClick={()=>switchTab(i)} key={label}>{label}</button>)}</div>
     <div className="stack tight">
     {tab===0&&folders.length>0&&<Folders {...counts} folder={folder} select={name=>{setFolder(name);setMax(25)}}/>}
     <div className="row filters">
      <div className="search"><Search size={18}/><input type="search" aria-label="단어장 검색" placeholder={isGrammar?'문법, 영어 단어, 예문 검색':'영어, 뜻, 메모 검색'} value={query} onChange={e=>{setQuery(e.target.value);setExamples(false);setMax(25)}}/></div>
      {!isGrammar&&<button aria-expanded={filter} className={'minor'+(advanced?' applied':'')} onClick={()=>setFilter(!filter)}><Filter size={17}/>필터</button>}
     </div>
     {!isGrammar&&(all||saved.length>0)&&<div className="chips library-kinds" role="group" aria-label="자료 종류">
      {categories.map((label,i)=><button key={label} aria-pressed={kind===i} onClick={()=>{setKind(i);setExamples(false);setLevel(0);setMax(25)}}>{label}</button>)}
      <button aria-label="즐겨찾기" title="즐겨찾기만 표시" aria-pressed={favorite} onClick={()=>{setFavorite(!favorite);setMax(25)}}>
       <Star size={16} fill={favorite?'currentColor':'none'}/><span>즐겨찾기</span>
      </button>
     </div>}
     {!filter&&advanced&&<button className="text-action active-filter" onClick={()=>clearAdvanced(!all)} aria-label={activeFilters.join(', ')+' 필터 해제'}>
       <span>{activeFilters.join(' · ')}</span><X size={15}/>
     </button>}
     </div>
     {!isGrammar&&filter&&<div className="filter-panel" onChange={()=>setMax(25)}>
      <label>주제<select value={topic} onChange={e=>setTopic(e.target.value)}><option value="">전체</option>{topics.map(t=><option key={t}>{t}</option>)}<option>내 자료</option></select></label>
      <label>어휘 수준<select value={grade??-1} onChange={e=>setGrade(+e.target.value===-1?null:+e.target.value)}><option value="-1">전체</option>{grades.map((g,n)=><option value={n} disabled={n>gradeLimit} key={g}>{g}</option>)}</select></label>
      {kind===3&&<label>문장 단계<select value={level} onChange={e=>setLevel(+e.target.value)}><option value="0">전체</option>{levels.slice(2).map((label,i)=><option key={label} value={i+3}>Lv. {i+3} · {label}</option>)}</select></label>}
      {folders.length>0&&<label>폴더<select value={folder} onChange={e=>setFolder(e.target.value)}><option value="">전체</option>{folders.map(f=><option key={f}>{f}</option>)}</select></label>}
      {tags.length>0&&<label>태그<select value={tag} onChange={e=>setTag(e.target.value)}><option value="">전체</option>{tags.map(f=><option key={f}>{f}</option>)}</select></label>}
      <Toggle checked={hide} label="암기 완료 숨기기" onChange={setHide}/>
      <button className="text-action accent" onClick={clearFilters} disabled={!constrained}>필터 초기화</button>
     </div>}
     {isGrammar?<Grammar query={query}/>:list.length?<><div className="spread wrap">
      <div className="library-summary">
       {list.some(i=>materialState(i)==='pending')&&<small>검토 중인 자료 포함</small>}
       <strong>{!matches.direct.length?'예문·해설 검색 결과':query?'검색 결과':folder||(!all?'저장한 표현':'전체 자료')} {list.length.toLocaleString('ko-KR')}개</strong>
       {!all&&<button className="text-action accent" onClick={()=>setModal('organize')}><Pencil size={15}/>선택 편집</button>}
       {!!complete&&(all||!!query||advanced||!!kind||favorite)&&<small>암기 완료 {complete.toLocaleString('ko-KR')}개</small>}
       {!!matches.direct.length&&!!matches.examples.length&&<button className="text-action accent" aria-pressed={examples} onClick={()=>{setExamples(!examples);setMax(25)}}>
        예문·해설 {matches.examples.length.toLocaleString('ko-KR')}개 {examples?'제외':'포함'}
       </button>}
      </div>
      <div className="row">
       <button className="minor" onClick={()=>openList(list,'cards')}><Layers3 size={17}/>카드</button>
       <button className="minor" onClick={()=>openList(list,'player')}><Headphones size={17}/>연속 듣기</button>
       <button className="secondary" disabled={!list.some(i=>canStudy(i))} onClick={practice}><Play size={16}/>학습</button>
      </div>
     </div>
     <div className="items">{list.slice(0,max).map((item,n)=>{
      const m=p.meta[item.id]
      const match=matchingLabel(item,query,forms)
      const status=materialState(item)
      const excerpt=n>=matches.direct.length&&matchedExcerpt(item,query)
      return <div className="entry spread" key={item.id} data-list-row={item.id}>
       <button className="entry-main" onClick={event=>{event.currentTarget.focus({preventScroll:true});setOverlay({type:'detail',item})}}>
        <strong lang="en">{m?.favorite&&<Star size={15} color="#ecaa34" fill="#ffbc46"/>}{item.en}</strong>
        <span>{item.ko||'뜻을 추가해 주세요'}{match&&<span className="match-label"> · {match}</span>}</span>
        {excerpt&&<small className="match-excerpt">{excerpt}</small>}
        <small>{m?.saved?folderName(m):item.topic} · {mastery[state(item)]}{status==='pending'?' · 검토 중':status==='excluded'&&!m?.custom?' · 출제 보류':''} {m?.tags.map(t=>' #'+t)}</small>
       </button>
       <div className="row entry-tools"><Listen phrase={item.en} ipa={item.ipa}/><Save item={item}/></div>
      </div>
     })}</div>
     {list.length>max&&<button className="minor" onClick={()=>setMax(max+25)}>더 보기</button>}</>:
     <Empty icon={query?<Search/>:<BookMarked/>} title={query||advanced||kind?'일치하는 표현이 없어요':favorite?'즐겨찾기가 비어 있어요':'첫 표현을 저장해 보세요'}
      note={query||advanced||kind?'다른 검색어나 필터를 사용해 보세요.':favorite?'표현 상세에서 별표를 누르면 이곳에 모여요.':'표현을 직접 추가하거나 학습 중 북마크 아이콘을 누르면 이곳에 모여요.'}>
       {constrained?<button className="secondary" onClick={clearFilters}>모든 필터 해제</button>:
       <button className="secondary" onClick={()=>switchTab(1,!all?query:'')}><BookOpen size={18}/>{!all&&query.trim()?'전체 자료에서 검색':'전체 자료 둘러보기'}</button>}
     </Empty>}
   </section>
   {modal==='import'&&<ImportDialog close={()=>{setModal(null);switchTab(0)}}/>}
   {modal==='organize'&&<Organize list={list} folders={folders} tags={tags} close={()=>setModal(null)} viewFolder={folder=>{setModal(null);switchTab(0);setFolder(folder)}}/>}
   {(modal==='export'||modal==='share')&&<ExportDialog list={list} share={modal==='share'} close={()=>setModal(null)}/>}
 </div>
}

type DetailEntry={item:Item,position?:ReadingPosition,usage?:Usage}
export function Detail({item,usage,close}:DetailEntry&{close:()=>void}){
 const [path,setPath]=useState<DetailEntry[]>([{item,usage}])
 const active=path.at(-1)!
 function inspect(target:Item,position:ReadingPosition,usage?:Usage){
   const found=path.findIndex(({item:i})=>i.id===target.id&&i.ko===target.ko)
   setPath(found<0?[...path.slice(0,-1),{...active,position},{item:target,usage}]:path.slice(0,found+1))
 }
 const back=()=>setPath(stack=>stack.length>1?stack.slice(0,-1):stack)
 const earlier=path.at(-2)?.item
 const [editing,setEditing]=useState<Meta|null>(null)
 return <Dialog title={editing?'표현 편집':'표현 상세'} close={close} wide pinned
  navigation={earlier&&!editing&&<button type="button" className="text-action accent back-word" onClick={back}><ArrowLeft size={17}/><span>이전 표현 · {earlier.en} ({earlier.ko})</span></button>}>
   <WordSheet key={active.item.id+'|'+active.item.ko} {...active} close={close} inspect={inspect} editing={editing} setEditing={setEditing}/>
 </Dialog>
}

function keepReadingButtonVisible(dialog:HTMLDialogElement,button:HTMLButtonElement){
 const {top,bottom,height}=button.getBoundingClientRect(),bounds=dialog.getBoundingClientRect()
 const start=dialog.querySelector('header')?.getBoundingClientRect().bottom??bounds.top
 if(top<start-1||height>bounds.bottom-start)dialog.scrollTop+=Math.floor(top-start)-5
 else if(bottom>bounds.bottom+1)dialog.scrollTop+=Math.ceil(bottom-bounds.bottom)+5
}

function WordSheet({item,usage,position,close,inspect,editing,setEditing}:DetailEntry&{
 close:()=>void,inspect:(other:Item,position:ReadingPosition,usage?:Usage)=>void,editing:Meta|null,setEditing:(meta:Meta|null)=>void
}){
 const body=useRef<HTMLDivElement>(null)
 useLayoutEffect(()=>{
   const sheet=body.current
   const dialog=sheet?.closest('dialog')
   if(!sheet||!dialog?.open)return
   // Keep the same modal while following a word, so native focus and backdrop
   // transitions do not scroll the reader or expose the page behind the dialog.
   if(!position){
    dialog.scrollTop=0
    dialog.querySelector<HTMLButtonElement>('header button')?.focus({preventScroll:true})
    return
   }
   const opener=Array.from(sheet.querySelectorAll<HTMLButtonElement>('button[data-lookup]')).find(b=>b.dataset.lookup===position.lookup)
   opener?.focus({preventScroll:true})
   dialog.scrollTop=position.scroll
   if(opener)keepReadingButtonVisible(dialog,opener)
 },[position])
 useLayoutEffect(()=>{
   const sheet=body.current,dialog=sheet?.closest('dialog')
   if(!sheet||!dialog)return
   // A zoom change or rotation can move a focused word under the sticky
   // header. Expanding a section or scrolling manually should not pull it back.
   const metrics=()=>[dialog.clientWidth,dialog.clientHeight,getComputedStyle(sheet).fontSize].join('|')
   let previous=metrics()
   const observer=new ResizeObserver(()=>{
    const next=metrics()
    if(next===previous)return
    previous=next
    const focused=document.activeElement
    if(dialog.open&&focused instanceof HTMLButtonElement&&sheet.contains(focused)){
     keepReadingButtonVisible(dialog,focused)
    }
   })
   observer.observe(sheet)
   observer.observe(dialog)
   return ()=>observer.disconnect()
 },[editing])
 const {profile:p,progress,changeMeta,start,route}=useApp()
 const m=p.meta[item.id]??emptyMeta()
 const stored=savedItem(item,m)
 const [memo,setMemo]=useState(m.memo),[folder,setFolder]=useState(m.folder),[tags,setTags]=useState(m.tags.join(', '))
 const [ko,setKo]=useState(item.ko),[example,setExample]=useState(item.example??'')
 const tracks=progress.byItem.get(item.id)??[]
 const log=progress.history.get(item.id)??[]
 const summary=summarize(log)
 const automatic=automaticMastery(item,progress)
 const manual=manualFor(m,item)
 const folders=[...new Set(Object.values(p.meta).filter(v=>v.saved).map(v=>v.folder))]
 const earliest=manual===4?undefined:tracks.map(t=>t.card.due).sort((a,b)=>+a-+b)[0]
 function startEditing(){
   setMemo(m.memo)
   setFolder(m.folder)
   setTags(m.tags.join(', '))
   setKo(m.custom?.ko??item.ko)
   setExample(m.custom?.example??item.example??'')
   setEditing(m)
 }
 const save=()=>{
   changeMeta(item.id,{...(!editing?.saved?bookmark(item):{}),folder:folder.trim()||'기본',memo,tags:tagNames(tags),
    ...(editing?.custom?{custom:{...editing.custom,ko:ko.trim(),example:example.trim()}}:{})},editing??undefined)
   setEditing(null)
   close()
 }
 const focus=(type:Task)=>{close();start('집중 학습',[{item,type}],undefined,true)}
 if(m.deleted&&!editing)return <div className="stack">
  <p role="status">이미 삭제된 개인 자료예요.</p>
  <button className="secondary" onClick={close}>목록으로</button>
 </div>
 return <div className="stack" ref={body}>
    <div className="spread wrap">
     <h2 lang="en">{item.en}</h2>
     <div className="row entry-tools"><Listen phrase={item.en} ipa={item.ipa}/><button type="button" aria-label="즐겨찾기" aria-pressed={m.favorite} className="icon" onClick={()=>changeMeta(item.id,favoriteChange(item,m))}><Star size={20} fill={m.favorite?'#ffbc46':'none'} color={m.favorite?'#ecaa34':'currentColor'}/></button><Save item={item}/></div>
    </div>
    {editing?<form className="stack" onSubmit={e=>{e.preventDefault();save()}}>
     {m.deleted&&<p role="status" className="sub">다른 창에서 삭제된 표현이에요. 저장하면 편집한 내용은 설정에서 사본으로 확인할 수 있어요.</p>}
     {editing.custom&&<><label>뜻 또는 해석<input value={ko} maxLength={3000} onChange={e=>setKo(e.target.value)}/></label><label>예문<input value={example} maxLength={3000} onChange={e=>setExample(e.target.value)}/></label></>}
     <label>폴더<input list="folders" maxLength={80} value={folder} onChange={e=>setFolder(e.target.value)}/></label>
     <datalist id="folders">{folders.map(f=><option key={f}>{f}</option>)}</datalist>
     <label>태그<input value={tags} maxLength={500} onChange={e=>setTags(e.target.value)} placeholder="쉼표로 구분하세요"/></label>
     <label>개인 메모<textarea maxLength={3000} value={memo} onChange={e=>setMemo(e.target.value)} placeholder="나만의 기억 방법이나 예문을 적어 보세요."/></label>
     <div className="actions"><button type="button" className="minor" onClick={()=>setEditing(null)}>취소</button><button className="primary">단어장에 저장</button></div>
    </form>:<>
     {usage&&<p className="usage-here"><strong>이 문장에서는</strong> <span lang="en">{usage.token}</span> · {usage.gloss}</p>}
     <div><p>{usage&&<small>사전 뜻 · </small>}{item.ko||'뜻을 추가한 뒤 문제로 연습할 수 있어요.'}</p><small>Lv. {item.level} · {m.custom?'직접 추가':grades[item.grade]+' · '+item.topic+' · '+(materialState(item)==='verified'?'검증 완료':materialState(item)==='excluded'?'출제 보류':'검토 중')}</small></div>
     {stored.ko!==item.ko&&<small>저장된 뜻은 ‘{stored.ko}’예요. 북마크를 누르면 지금 보고 있는 뜻으로 바뀌어요.</small>}
     <div className="spread wrap">{(m.saved||m.tags.length>0)&&<div className="row bookmark-tags">
      {m.saved&&(route.page==='study'?<FolderLink item={stored}/>:<span className="sub">{folderName(m)}</span>)}
      {m.tags.length>0&&<span className="sub">{m.tags.map(t=>' #'+t)}</span>}
     </div>}
      <button className="text-action accent" onClick={startEditing}><Pencil size={15}/> {m.custom?'뜻 · ':''}폴더 · 메모 편집</button></div>
     {m.memo&&<blockquote>{m.memo}</blockquote>}
     <Explanation item={item} onInspect={inspect} position={position}/>
     <hr/>
     <div className="spread wrap"><strong>학습 기록</strong><small>{log.length}회 · {summary.rate===null?'정답률 기록 없음':summary.rate+'%'} {earliest?'· 다음 복습 '+nextLabel(earliest):''}</small></div>
     {tracks.map(t=>{
      const rate=summarize(t.attempts).rate
      return <div className="spread wrap" key={t.skill}><span>{skills[t.skill]} · {rate===null?'직접 확인':rate+'%'}</span><button className="minor" disabled={!canStudy(item)} onClick={()=>focus(t.last)}>{taskLabel(t.last)} 연습</button></div>
     })}
     <label>암기 상태<select value={manual??-1} onChange={e=>changeMeta(item.id,manualChange(m,item,+e.target.value===-1?null:+e.target.value))}>
      <option value="-1">자동 · {mastery[automatic]}</option>{mastery.map((v,i)=><option value={i} key={v}>{v}</option>)}
     </select></label>
     {manual===4&&<small>이 뜻은 자동 출제에서 제외돼요. ‘자동’을 선택하면 학습 기록에 따라 다시 출제돼요.</small>}
     <Toggle label="이미 아는 표현" note="복습 기한은 유지하고 추천 빈도만 줄여요." checked={m.known} onChange={known=>changeMeta(item.id,{known})}/>
     {route.page!=='study'&&<button className="primary" disabled={!canStudy(item)} onClick={()=>focus(item.level<3?'spelling':'write')}>집중 학습</button>}
     {route.page==='words'&&m.custom&&<RemovePersonal target={m} close={close}/>}
    </>}
   </div>
}

function RemovePersonal({target,close}:{target:Meta,close:()=>void}){
 const {profile,importRecords,temporary,cloud,notify,go}=useApp()
 const [pending,setPending]=useState<Meta|null>(null)
 const [busy,setBusy]=useState(false)
 const [failed,setFailed]=useState(false)
 const [stale,setStale]=useState(false)
 if(!target.custom||target.deleted)return null
 const id=target.custom.id
 const conflict=Object.values(profile.conflicts).some(c=>c.item===id)
 const changed=stale||!same(pending,target)
 function review(){
  setPending(target)
  setStale(false)
  setFailed(false)
 }
 async function confirm(){
  if(busy||!pending||changed||conflict)return
  setBusy(true)
  setFailed(false)
  let removed=false
  try{
   await importRecords(p=>{
    if(!same(p.meta[id],pending)||Object.values(p.conflicts).some(c=>c.item===id))return p
    const next=removePersonal(p,id)
    removed=next!==p
    return next
   })
   if(!removed){setStale(true);return}
   close()
   notify(temporary?'이 창에서 개인 자료를 삭제했어요.':'개인 자료를 삭제했어요.')
  }catch{setFailed(true)}
  finally{setBusy(false)}
 }
 return <div className="remove-personal stack tight">
  <button type="button" className="text-action danger" onClick={event=>{event.currentTarget.focus({preventScroll:true});review()}}><Trash2 size={16}/>개인 자료 삭제</button>
  {target.saved&&<small>북마크만 해제하면 전체 자료에서 다시 찾을 수 있어요.</small>}
  {pending?.custom&&<Dialog title="개인 자료를 삭제할까요?" busy={busy} close={()=>setPending(null)}>
   <div className="stack">
    <div className="info-box">
     <strong lang="en">{pending.custom.en}</strong>
     {pending.custom.ko&&<p>{pending.custom.ko}</p>}
     {pending.saved&&<small>폴더 · {folderName(pending)}</small>}
    </div>
    <p>이 표현과 뜻, 예문, 개인 메모, 태그를 삭제해요. 이미 만든 학습 세트의 문제와 답안, 성적은 남아요.</p>
    {cloud.account&&<p className="sub">연결되면 같은 계정을 쓰는 다른 기기에도 적용돼요.</p>}
    {conflict?<p role="alert">다른 기기에서 편집한 사본이 있어요. 설정에서 남길 사본을 먼저 선택해 주세요.</p>:
     changed?<p role="alert">표현이 바뀌었어요. 최신 내용을 확인한 뒤 다시 시도해 주세요.</p>:
     failed?<p role="alert">삭제하지 못했어요. 기존 자료를 유지했어요. 저장 공간을 확인하고 다시 시도해 주세요.</p>:null}
    <div className="actions">
     <button className="minor" disabled={busy} onClick={()=>setPending(null)}>취소</button>
     {conflict?<button className="secondary" onClick={()=>{close();go('settings','account')}}>사본 확인</button>:
      <button className="primary destructive" disabled={busy||changed} onClick={()=>void confirm()}>{busy?'삭제 중…':'삭제하기'}</button>}
    </div>
   </div>
  </Dialog>}
 </div>
}
