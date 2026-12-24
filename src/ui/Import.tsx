import { useMemo,useState } from 'react'
import { ArrowLeft, Download, Share2, Upload, Check } from 'lucide-react'
import {useApp} from '../app'
import {tagNames} from '../storage/organize'
import {extractForms,pairedSpelling} from '../content/forms'
import {bookmark,inSense} from '../domain/senses'
import { type Item,type Meta,emptyMeta,uid,dateKey } from '../domain/model'
import { SheetError,maxRows,parseSheet, splitText, columns, fields, detectColumns, hasHeader, normalizeTerm, levelOf, exportGroups,makeRows, toCSV,toXLSX, type Row } from '../storage/sheet'
import { downloadFile } from '../storage/db'
import {Pager,pageSize} from './Pager'
import { Dialog, Toggle } from './primitives'
type Close={close:()=>void}
export function ExportDialog({list,share,close}:{list:Item[],share:boolean}&Close){
 const {profile:p}=useApp()
 // Keep the inspected selection stable even if an edit arrives from another device.
 const [{groups,header}]=useState(()=>{
  const [titles,...rows]=makeRows(list,p.meta,share)
  const columns=share?3:titles.length
  return {groups:exportGroups(share?rows.map(r=>r.slice(0,columns)):rows),header:titles.slice(0,columns)}
 })
 const [part,setPart]=useState(0)
 const [page,setPage]=useState(0)
 const [excluded,setExcluded]=useState<Set<number>>(new Set())
 const [error,setError]=useState('')
 const batch=groups[part]
 const active=useMemo(()=>batch.rows.filter((_,i)=>!excluded.has(i+batch.first)),[batch,excluded])
 const rows=[header,...active]
 const name='dayling-'+dateKey()+(groups.length>1?'-'+(part+1):'')
 const saveCSV=()=>downloadFile(toCSV(rows),name+'.csv','text/csv;charset=utf-8')
 const saveXLSX=()=>{
  try{downloadFile(toXLSX(rows).slice().buffer,name+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}
  catch{setError('표를 만들 수 없어요. 선택 수를 줄이거나 CSV로 저장해 주세요.')}
 }
 const send=async()=>{
  try{
   const file=new File([toCSV(rows)],name+'.csv',{type:'text/csv'})
   if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'Dayling 단어장'})
   else saveCSV()
   close()
  }catch(e){if((e as DOMException).name!=='AbortError')setError('공유에 실패했어요. 아래에서 파일로 저장해 주세요.')}
 }
 const flip=(id:number)=>{
  const next=new Set(excluded)
  if(next.has(id))next.delete(id)
  else next.add(id)
  setExcluded(next)
 }
 const all=active.length===batch.rows.length
 const switchAll=()=>{
   const next=new Set(excluded)
   batch.rows.forEach((_,i)=>{if(all)next.add(batch.first+i);else next.delete(batch.first+i)})
   setExcluded(next)
 }
 return <Dialog title={share?'단어장 공유':'단어장 내보내기'} close={close} wide>
   <div className="stack">
    <p>{share?'영어, 뜻, 예문만 공유해요. 개인 메모, 폴더, 태그, 학습 기록과 계정 정보는 포함하지 않아요. 받은 사람은 자신의 단어장에 사본을 저장해요.':'영어, 뜻, 예문, 폴더, 태그를 저장해요. 메모와 학습 기록까지 보관하려면 설정에서 전체 백업을 이용하세요.'}</p>
    {groups.length>1&&<label>저장할 파일 · 전체 {list.length.toLocaleString()}개
     <select aria-label="저장할 파일" value={part} onChange={e=>{setPart(Number(e.target.value));setPage(0);setError('')}}>
      {groups.map(({first,rows},i)=><option key={i} value={i}>파일 {i+1} / {groups.length} · {(first+1).toLocaleString()}~{(first+rows.length).toLocaleString()}번째</option>)}
     </select>
     <small>다시 가져올 수 있는 크기로 나눴어요. 파일을 하나씩 선택해서 저장하세요.</small>
    </label>}
    <div className="spread wrap"><strong>선택 {active.length.toLocaleString()} / {batch.rows.length.toLocaleString()}개</strong>
     <button type="button" className="text-action accent" onClick={switchAll}>{all?'선택 해제':'전체 선택'}</button></div>
    <div className="mini-list" key={part+'-'+page}>{batch.rows.slice(page*pageSize,(page+1)*pageSize).map((r,i)=>{
     const n=batch.first+page*pageSize+i
     return <label className="export-row" key={n}>
      <input type="checkbox" aria-label={n+1+'행 선택'} checked={!excluded.has(n)} onChange={()=>flip(n)}/>
      <span><strong lang="en">{r[0]}</strong> · {r[1]||'뜻 없음'}{r[2]&&<small lang="en">{r[2]}</small>}{!share&&(r[3]||r[4])&&<small>{[r[3],r[4]].filter(Boolean).join(' · ')}</small>}</span>
     </label>
    })}</div>
    <Pager count={batch.rows.length} page={page} onChange={setPage}/>
    {error&&<small className="danger" role="alert">{error}</small>}
    <div className="actions"><button className="secondary" disabled={!active.length} onClick={saveCSV}><Download size={17}/>CSV</button><button className="secondary" disabled={!active.length} onClick={saveXLSX}><Download size={17}/>XLSX</button></div>
    {share&&typeof navigator.canShare==='function'&&<button className="primary" disabled={!active.length} onClick={send}><Share2 size={18}/>파일 공유하기</button>}
   </div>
 </Dialog>
}
const normalizedEntries=new WeakMap<Item,string>()
function entryKey(item:Item){
 let key=normalizedEntries.get(item)
 if(key===undefined){
    key=normalizeTerm(item.en)
    normalizedEntries.set(item,key)
 }
 return key
}

export function ImportDialog({close,initialQuery='',onAdded}:Close&{initialQuery?:string,onAdded?:(ids:string[])=>void}){
 const {profile:p,bank,update,notifyStored}=useApp()
 const koreanQuery=/[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(initialQuery)
 const [method,setMethod]=useState<'single'|'lines'|'sentences'|'words'|'file'>('single')
 const [input,setInput]=useState(koreanQuery?'':initialQuery)
 const [sentences,setSentences]=useState<string>()
 const boundaries=method==='sentences'&&sentences!==undefined
 const divided=boundaries?sentences.split(/\r?\n/).map(v=>v.trim()).filter(Boolean):[]
 const [korean,setKorean]=useState(koreanQuery?initialQuery:'')
 const [example,setExample]=useState('')
 const [folder,setFolder]=useState('기본')
 const [reading,setReading]=useState(false)
 const [data,setData]=useState<string[][]>([])
 const width=useMemo(()=>data.reduce((size,row)=>Math.max(size,row.length),0),[data])
 const [mapping,setMapping]=useState([0,1,2,3,4])
 const [roots,setRoots]=useState(true)
 const [header,setHeader]=useState(false)
 const [changes,setChanges]=useState<Record<number,Partial<Row>>>({})
 const [skip,setSkip]=useState<Set<number>>(new Set())
 const [page,setPage]=useState(0)
 const [review,setReview]=useState<'all'|'issue'|'missing'|'selected'>('all')
 const [reviewRows,setReviewRows]=useState<number[]>([])
 const [error,setError]=useState('')
 const preview=data.length>0
 const lookup=useMemo(()=>new Map(preview?bank.map(i=>[entryKey(i),i]):[]),[bank,preview])
 const saved=useMemo(()=>new Set(preview?bank.filter(i=>p.meta[i.id]?.saved).map(entryKey):[]),[bank,p.meta,preview])
 const rows=useMemo(()=>{
   const seen=new Set<string>()
   return data.slice(header?1:0).map((cells,i)=>{
    const values=Object.fromEntries(columns.map((field,j)=>[field,cells[mapping[j]]?.trim()??''])) as Row
    const key=normalizeTerm(changes[i]?.en??values.en)
    const term=lookup.get(key)
    const base=term?inSense(term,(changes[i]?.ko??values.ko).trim()):undefined
    const row={...values,ko:values.ko||base?.ko||'',...changes[i]}
    const duplicate=seen.has(key)||saved.has(key)
    const problem=!key||!/[a-z]/i.test(key)?'영문 확인':Object.values(row).some(v=>v.includes('\u0000'))?'문자 확인':Object.values(row).some(v=>v.length>3000)?'길이 초과':duplicate?'중복':''
    const checked=!problem&&!skip.has(i)
    if(checked)seen.add(key)
    return {row,problem,checked,base,index:i}
   })
 },[data,header,changes,skip,mapping,lookup,saved])
 const overLimit=rows.length>maxRows
 const ready=rows.filter(r=>r.checked)
 const problems=rows.filter(r=>r.problem).length
 const missing=rows.filter(r=>!r.problem&&!r.row.ko.trim()).length
 // Keep the current filter's rows stable while the learner edits an empty cell.
 const visible=review==='all'?rows:reviewRows.map(i=>rows[i]).filter(Boolean)
 function chooseFilter(value:typeof review){
  setPage(0)
  setReview(value)
  const matches=value==='issue'?rows.filter(r=>r.problem):value==='selected'?ready:rows.filter(r=>!r.problem&&!r.row.ko.trim())
  setReviewRows(value==='all'?[]:matches.map(r=>r.index))
 }
 const activePage=Math.min(page,Math.max(0,Math.ceil(visible.length/pageSize)-1))
 const resetFields=()=>{setPage(0);setReview('all');setChanges({});setSkip(new Set())}
 const start=(sheet:string[][])=>{
   setError('')
   if(!sheet.length||sheet.length>maxRows+(method==='file'?1:0)){setError('자료를 1~10,000개 입력하세요.');return}
   setData(sheet)
   resetFields()
   const head=method==='file'&&hasHeader(sheet)
   setMapping(head?detectColumns(sheet[0]):columns.map((_,i)=>i<sheet.reduce((n,r)=>Math.max(n,r.length),0)?i:-1))
   setHeader(head)
 }
 async function loadFile(file:File){
   setReading(true)
   setError('')
   try{start(await parseSheet(file))}
   catch(error){setError(error instanceof SheetError?error.message:'파일을 읽지 못했어요. 암호나 손상된 내용이 있는지 확인해 주세요.')}
   finally{setReading(false)}
 }
 function loadText(){
  if(method==='file')return
  if(method==='sentences'){
    if(boundaries)start(divided.map(line=>[line,'']))
    else setSentences(splitText(input,'sentences').map(([en])=>en).join('\n'))
    return
  }
  const rows=method==='single'?[[input.trim(),korean.trim(),example.trim()]]:splitText(input,method,roots?pairedSpelling:undefined)
  start(method==='words'&&roots?extractForms(rows):rows)
 }
 function register(){
  if(overLimit||!ready.length)return
  const entries:Record<string,Meta>={}
  for(const {row,base} of ready){
    const {en,ko,example}=row
    const custom=!base||en.trim()!==base.en||ko.trim()!==base.ko||!!example&&example!==base.example
    const id=!custom&&base?base.id:'user-'+uid()
    const m=p.meta[id]??emptyMeta()
    entries[id]={...m,updated:Date.now(),...(!custom&&base?bookmark(base):{saved:true}),folder:row.folder.trim()||folder.trim()||'기본',
     tags:tagNames(row.tags),
     ...(custom?{custom:{id,en:en.trim(),ko:ko.trim(),example:example.trim(),topic:'내 자료',grade:base?.grade??1,level:levelOf(en)}}:{})}
  }
  update(prev=>({...prev,meta:{...prev.meta,...entries}}))
  onAdded?.(Object.keys(entries))
  close()
  notifyStored(ready.length+'개를 단어장에 추가했어요.')
 }
 const single=method==='single'
 const folders=[...new Set(Object.values(p.meta).filter(m=>m.saved).map(m=>m.folder))]
 return <Dialog title={data.length?'추가할 표현 확인':'단어 · 문장 추가'} close={close} wide>
  <div className="stack">
   {!data.length?<><div className="chips">
    {([['single','직접 입력'],['lines','여러 줄'],['sentences','문장 분리'],['words','단어 추출'],['file','파일']] as const).map(([id,label])=><button key={id} disabled={reading} aria-pressed={method===id} onClick={()=>{setMethod(id);setError('')}}>{label}</button>)}
   </div>
   {method==='file'?<>
    <p>CSV, TSV 또는 XLSX에서 첫 번째로 보이는 시트를 읽어요. 첫 행에 영어, 뜻, 예문, 폴더, 태그를 적으면 자동으로 연결해요.</p>
    <label className="file-control"><Upload/>{reading?'파일을 읽고 있어요…':'파일 고르기'}<input type="file" accept=".csv,.tsv,.xlsx" disabled={reading} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void loadFile(f)}}/></label>
    <small>한 번에 16MB, 10,000행까지 가능해요. 수식을 실행하지 않고 엑셀 수식 셀은 건너뛰어요.</small>
   </>:<>
    {single?<><label>영어<input value={input} maxLength={3000} onChange={e=>setInput(e.target.value)} placeholder="예: take a break" lang="en"/></label>
     <label>뜻 또는 해석<input value={korean} maxLength={3000} onChange={e=>setKorean(e.target.value)} placeholder="예: 잠시 쉬다"/></label>
     <label>예문 (선택)<input value={example} maxLength={3000} onChange={e=>setExample(e.target.value)} placeholder="Let's take a break."/></label>
    </>:boundaries?<div className="stack tight">
      <div className="spread wrap"><strong>분리한 문장 {divided.length}개</strong>
       <button type="button" className="text-action" onClick={()=>{setSentences(undefined);setError('')}}><ArrowLeft size={16}/>원문으로</button>
      </div>
      <label>한 줄에 한 문장씩 확인하세요
       <textarea rows={8} lang="en" value={sentences} maxLength={100000} onChange={e=>setSentences(e.target.value)}/>
      </label>
      <small>줄을 바꾸면 문장이 나뉘고, 줄바꿈을 지우면 한 문장으로 합쳐져요. 다음 화면에서 뜻을 추가할 수 있어요.</small>
    </div>:<label>{method==='lines'?'한 줄에 하나씩 입력하세요':'영어 지문을 붙여 넣으세요'}<textarea rows={7} value={input} maxLength={100000} onChange={e=>setInput(e.target.value)} placeholder={method==='lines'?'coffee | 커피\nmorning | 아침':'I love coffee. I drink it every morning.'}/></label>}
    {method==='words'&&<Toggle label="원형으로 묶기" note="went는 go로, cell phone은 cellphone으로 묶어요." checked={roots} onChange={setRoots}/>}
    <button className="primary" disabled={boundaries?!divided.length:!input.trim()} onClick={loadText}>{method==='sentences'&&!boundaries?'문장별로 나누기':'추가할 내용 확인'}</button>
   </>}
   </>:<>
    <button className="text-action" onClick={()=>setData([])}><ArrowLeft size={16}/> 다시 입력하기</button>
    {method==='file'&&<details><summary>열 연결 · 첫 행 설정</summary>
     <Toggle label="첫 행은 제목" checked={header} onChange={value=>{setHeader(value);resetFields()}}/>
     <div className="filter-panel">{columns.map((field,i)=><label key={field}>{fields[field]}<select value={mapping[i]??-1} onChange={e=>{setMapping(mapping.map((v,j)=>i===j?+e.target.value:v));resetFields()}}>
       <option value={-1}>건너뛰기</option>{Array.from({length:width},(_,i)=><option key={i} value={i}>{i+1}열 · {data[0][i]?.slice(0,25)||'제목 없음'}</option>)}
     </select></label>)}</div>
    </details>}
    {overLimit&&<p className="danger" role="alert">10,000행을 넘었어요. 제목이 있다면 위에서 첫 행을 제목으로 설정하고, 자료만 있다면 파일을 나눠 주세요.</p>}
    <label>기본 폴더<input list="folder-names" value={folder} maxLength={80} onChange={e=>setFolder(e.target.value)}/></label>
    <datalist id="folder-names">{folders.map(f=><option key={f}>{f}</option>)}</datalist>
    <div className="spread"><strong>선택 {ready.length} / {rows.length}개</strong><button className="text-action" onClick={()=>setSkip(skip.size?new Set():new Set(rows.map((_,i)=>i)))}>{skip.size?'전체 선택':'선택 해제'}</button></div>
    {(problems>0||missing>0||rows.length>pageSize||review!=='all')&&<select aria-label="가져올 행 보기" value={review} onChange={e=>chooseFilter(e.target.value as typeof review)}>
      <option value="all">전체 {rows.length}개</option>
      <option value="issue">중복·오류 {problems}개</option>
      <option value="missing">뜻 없음 {missing}개</option>
      <option value="selected">선택한 표현 {ready.length}개</option>
    </select>}
    <div className="mini-list" key={review+'-'+activePage}>
      {!visible.length&&<p>해당하는 행이 없어요.</p>}
      {visible.slice(activePage*pageSize,(activePage+1)*pageSize).map(({row,problem,checked,index:i})=>
      <div key={i} className="preview-item">
       <input aria-label={(i+1)+'행 선택'} type="checkbox" disabled={!!problem} checked={checked} onChange={()=>{const n=new Set(skip);if(n.has(i))n.delete(i);else n.add(i);setSkip(n)}}/>
       {(['en','ko'] as const).map(k=><input key={k} aria-label={(i+1)+'행 '+fields[k]} placeholder={fields[k]} maxLength={3000} value={row[k]} onChange={e=>setChanges({...changes,[i]:{...changes[i],[k]:e.target.value}})}/>)}
       {method==='file'&&<details className="preview-more"><summary>{i+1}행 예문 · 폴더 · 태그</summary>
        {(['example','folder','tags'] as const).map(field=><label key={field}>{fields[field]}<input aria-label={(i+1)+'행 '+fields[field]} maxLength={3000} value={row[field]} onChange={e=>setChanges({...changes,[i]:{...changes[i],[field]:e.target.value}})}/></label>)}
       </details>}
       {problem&&<small className="danger">{problem}</small>}
      </div>)}
    </div>
    <Pager count={visible.length} page={activePage} onChange={setPage}/>
    <small>중복과 오류 행은 건너뛰어요. 뜻이 없는 표현은 뜻을 채우기 전까지 채점 문제에 나오지 않아요.</small>
    <button className="primary" disabled={overLimit||!ready.length} onClick={register}><Check size={17}/>{ready.length}개 저장하기</button>
   </>}
   {error&&<p className="danger" role="alert">{error}</p>}
  </div>
 </Dialog>
}
