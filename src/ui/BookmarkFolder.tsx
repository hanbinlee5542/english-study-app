import {useMemo,useRef,useState} from 'react'
import {Check,ChevronRight,FolderOpen,FolderPlus,Search} from 'lucide-react'
import {useApp} from '../app'
import {folderName} from '../domain/library'
import type {Item} from '../domain/model'
import {isSavedSense} from '../domain/senses'
import {applyRevisions,organizePreview} from '../storage/organize'
import {Dialog} from './primitives'

export function FolderLink({item}:{item:Item}){
 const {profile,openFolder}=useApp()
 const meta=profile.meta[item.id]
 if(!meta?.saved||meta.deleted)return null
 const folder=folderName(meta)
 return <button type="button" className="text-action accent saved-location" aria-label={'저장한 폴더 열기 · '+folder} title={folder} onClick={()=>openFolder(item)}>
  <FolderOpen size={16}/><span>{folder}</span><ChevronRight size={15}/>
 </button>
}

export function SavedFolder({item}:{item:Item}){
 const {profile,setOverlay}=useApp()
 const meta=profile.meta[item.id]
 if(meta?.deleted||!isSavedSense(item,meta))return null
 return <div className="saved-folder">
   <FolderLink item={item}/>
   <button type="button" className="text-action" aria-haspopup="dialog" onClick={()=>setOverlay({type:'move',item})}>폴더 변경</button>
 </div>
}

const normalize=(name:string)=>name.normalize('NFKC').trim().toLowerCase()

export function MoveBookmark({item,close}:{item:Item,close:()=>void}){
 const {profile,importRecords,notify,temporary}=useApp()
 const [query,setQuery]=useState('')
 const [limit,setLimit]=useState(20)
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState('')
 const pending=useRef(false)
 const meta=profile.meta[item.id]
 const active=meta?.saved&&!meta.deleted&&isSavedSense(item,meta)
 const current=active?folderName(meta):''
 const names=useMemo(()=>{
  const folders=new Set(['기본'])
  for(const value of Object.values(profile.meta)){
    if(value.saved&&!value.deleted)folders.add(folderName(value))
  }
  return Array.from(folders).sort((a,b)=>a.localeCompare(b,'ko'))
 },[profile.meta])
 const search=normalize(query)
 const filtered=names.filter(name=>normalize(name).includes(search))
 const create=search&&!names.some(name=>normalize(name)===search)
 async function move(folder:string){
   if(pending.current||!active||current===folder)return
   const changes=organizePreview(profile.meta,new Set([item.id]),{kind:'move',folder})
   pending.current=true
   setBusy(true)
   setError('')
   let moved=false
   try{
     await importRecords(latest=>{
       const next=applyRevisions(latest,changes)
       moved=next.undo.length===1
       return next.profile
     })
     if(!moved){setError('표현이 변경돼서 옮기지 않았어요. 현재 폴더를 확인한 후 다시 선택해 주세요.');return}
     close()
     notify(temporary?'이 창에서만 폴더가 바뀌었어요.':'저장 폴더를 바꿨어요.')
   }catch{
     setError('폴더를 변경하지 못했어요. 기기 저장 공간을 확인하고 다시 시도해 주세요.')
   }finally{
     pending.current=false
     setBusy(false)
   }
 }
 return <Dialog title="저장 폴더 변경" close={close} pinned busy={busy}>
  {active?<div className="stack tight">
    <p className="folder-subject" lang="en">{item.en}</p>
    <small>현재 폴더 · {current}</small>
    <div className="search"><Search size={18}/><input type="search" aria-label="폴더 검색 또는 새 이름" maxLength={80} value={query}
      placeholder="폴더 검색 또는 새 이름" disabled={busy} onChange={e=>{setQuery(e.target.value);setLimit(20)}}/></div>
    {error&&<p className="danger" role="alert">{error}</p>}
    {create&&<button className="folder-option new" disabled={busy} onClick={()=>void move(query.trim())}>
      <FolderPlus size={18}/><span>‘{query.trim()}’ 만들고 이동</span>
    </button>}
    {filtered.slice(0,limit).map(name=><button className="folder-option" key={name} disabled={busy||current===name}
      aria-current={current===name||undefined} onClick={()=>void move(name)}>
      <FolderOpen size={18}/><span>{name}</span>{current===name&&<Check size={17}/>}
    </button>)}
    {filtered.length>limit&&<button className="minor" disabled={busy} onClick={()=>setLimit(n=>n+20)}>폴더 더 보기 · {filtered.length-limit}개 남음</button>}
  </div>:<p role="status">이 표현의 저장 상태가 바뀌었어요. 닫고 다시 확인해 주세요.</p>}
 </Dialog>
}
