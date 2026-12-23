import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, Undo2 } from 'lucide-react'
import { useApp } from '../app'
import type {Item} from '../domain/model'
import {applyRevisions,organizePreview,tagNames,type Operation,type Revision} from '../storage/organize'
import {Dialog} from './primitives'
import {Pager,pageSize} from './Pager'

const labels={move:'폴더 이동',addTags:'태그 추가',removeTags:'태그 빼기',star:'즐겨찾기 추가',unstar:'즐겨찾기 해제',unsave:'저장 해제'}
type Result={count:number;skipped:number;undo:Revision[];reversed:boolean}
type Props={list:Item[];folders:string[];tags:string[];close:()=>void;viewFolder:(folder:string)=>void}

export function Organize({list,folders,tags,close,viewFolder}:Props) {
  const {profile,importRecords,temporary}=useApp()
  const [{entries,meta}]=useState(()=>({entries:list,meta:profile.meta}))
  const [checked,setChecked]=useState(new Set<string>())
  const [page,setPage]=useState(0)
  const [editing,setEditing]=useState(false)
  const [kind,setKind]=useState<Operation['kind']>('move')
  const [folder,setFolder]=useState('')
  const [input,setInput]=useState('')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [result,setResult]=useState<Result>()
  const pending=useRef(false)
  const selected=useMemo(()=>entries.filter(item=>checked.has(item.id)),[entries,checked])
  const tagMode=kind==='addTags'||kind==='removeTags'
  const changes=useMemo(()=>{
    if(!editing)return []
    const operation:Operation=kind==='move'?{kind,folder}:kind==='addTags'||kind==='removeTags'?{kind,tags:tagNames(input)}:{kind}
    return organizePreview(meta,checked,operation)
  },[meta,checked,editing,kind,folder,input])

  function toggle(id:string){
    const next=new Set(checked)
    if(next.has(id))next.delete(id)
    else next.add(id)
    setChecked(next)
  }
  async function commit(rows:Revision[],reversed=false) {
    if(!rows.length||pending.current)return
    pending.current=true
    setBusy(true)
    setError('')
    let undo:Revision[]=[]
    try {
      await importRecords(current=>{
        const next=applyRevisions(current,rows)
        undo=next.undo
        return next.profile
      })
      setResult({count:undo.length,skipped:rows.length-undo.length,undo:reversed?[]:undo,reversed})
    }catch{
      setError('변경을 저장하지 못했어요. 선택한 항목은 그대로예요. 저장 공간을 확인한 후 다시 시도해 주세요.')
    }finally{
      pending.current=false
      setBusy(false)
    }
  }

  return <Dialog title="단어장 정리" close={()=>{if(!pending.current)close()}}>
    {result?<div className="stack">
      <div role="status" className="stack tight">
        <strong>{result.count?result.count+'개 '+(result.reversed?'되돌렸어요':kind==='move'?'‘'+folder.trim()+'’ 폴더로 옮겼어요':labels[kind]+' 완료'):'변경한 표현이 없어요'}</strong>
        {!!result.skipped&&<p>선택 후 내용이 바뀐 {result.skipped}개는 그대로 두었어요.</p>}
        {temporary&&<p>이 창에서만 유지돼요. 나가기 전에 백업해 주세요.</p>}
      </div>
      {!!result.undo.length&&<button type="button" className="text-action" disabled={busy} onClick={()=>commit(result.undo,true)}><Undo2 size={16}/>변경 되돌리기</button>}
      <div className="actions">
        {kind==='move'&&!!result.undo.length&&<button className="secondary" disabled={busy} onClick={()=>viewFolder(folder.trim())}>폴더 보기</button>}
        <button className="primary" disabled={busy} onClick={close}>완료</button>
      </div>
    </div>:editing?
    <form className="stack" onSubmit={e=>{e.preventDefault();void commit(changes)}}>
      <button className="text-action organize-back" type="button" disabled={busy} onClick={()=>{setEditing(false);setError('')}}><ArrowLeft size={16}/>선택한 표현 {checked.size}개</button>
      <small className="organize-preview">{selected.slice(0,3).map(i=>i.en).join(' · ')}{selected.length>3?' 외 '+(selected.length-3)+'개':''}</small>
      <label>변경할 내용
        <select value={kind} disabled={busy} onChange={e=>{setKind(e.target.value as Operation['kind']);setError('')}}>
          {Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {kind==='move'&&<label>이동할 폴더
        <input value={folder} disabled={busy} list="target-folders" onChange={e=>setFolder(e.target.value)} maxLength={80} placeholder="기존 폴더 선택 또는 새 이름 입력"/>
        <datalist id="target-folders">{folders.map(name=><option key={name} value={name}/>)}</datalist>
      </label>}
      {tagMode&&<label>태그
        <input value={input} disabled={busy} list="target-tags" onChange={e=>setInput(e.target.value)} maxLength={500} placeholder="쉼표로 구분해 주세요"/>
        <datalist id="target-tags">{tags.map(name=><option key={name} value={name}/>)}</datalist>
      </label>}
      {kind==='unsave'&&<p>저장한 표현 목록에서만 빠져요. 메모와 학습 기록은 남고, 전체 자료에서 다시 저장할 수 있어요.</p>}
      {checked.size!==changes.length&&(kind!=='move'||folder.trim())&&(!tagMode||tagNames(input).length>0)&&<small>바꿀 내용이 없는 {checked.size-changes.length}개는 제외해요.</small>}
      <button type="submit" className="primary" disabled={busy||!changes.length}>{busy?'저장 중…':(changes.length||checked.size)+'개 '+labels[kind]}</button>
    </form>:<div className="stack">
      <div className="spread">
        <strong aria-live="polite">선택 {checked.size} / {entries.length}개</strong>
        <button type="button" className="text-action accent" onClick={()=>setChecked(checked.size===entries.length?new Set():new Set(entries.map(i=>i.id)))}>{checked.size===entries.length?'전체 해제':'전체 선택'}</button>
      </div>
      <div key={page} className="mini-list organize-list">
        {entries.slice(page*pageSize,(page+1)*pageSize).map(item=>
          <label key={item.id} className="export-row">
            <input type="checkbox" checked={checked.has(item.id)} onChange={()=>toggle(item.id)}/>
            <span><strong lang="en">{item.en}</strong><small>{item.ko||'뜻 없음'} · {meta[item.id].folder}</small></span>
          </label>)}
      </div>
      <Pager count={entries.length} page={page} onChange={setPage}/>
      <button className="primary" disabled={!checked.size} onClick={()=>setEditing(true)}>{checked.size?checked.size+'개 편집하기':'표현을 선택해 주세요'}</button>
    </div>}
    {error&&<p className="danger" role="alert">{error}</p>}
  </Dialog>
}
