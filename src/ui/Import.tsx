import { useMemo,useState } from 'react'
import { ArrowLeft, Download, Share2, Upload, Check } from 'lucide-react'
import {useApp} from '../app'
import {extractForms} from '../content/forms'
import { type Item,type Meta,emptyMeta,uid,dateKey } from '../domain/model'
import { parseSheet, splitText, columns, fields, detectColumns, hasHeader, normalizeTerm, levelOf, makeRows, toCSV,toXLSX, type Row } from '../storage/sheet'
import { downloadFile } from '../storage/db'
import { Dialog, Toggle } from './primitives'
type Close={close:()=>void}
export function ExportDialog({list,share,close}:{list:Item[],share:boolean}&Close){
 const {profile:p,notify}=useApp()
 const rows=makeRows(list,p.meta,share)
 const trimmed=share?rows.map(r=>r.slice(0,3)):rows
 const name='dayling-'+dateKey()
 const saveCSV=()=>downloadFile(toCSV(trimmed),name+'.csv','text/csv;charset=utf-8')
 const saveXLSX=()=>downloadFile(toXLSX(trimmed).slice().buffer,name+'.xlsx','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
 const send=async()=>{
  const file=new File([toCSV(trimmed)],name+'.csv',{type:'text/csv'})
  try{
   if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:'Dayling 단어장'})
   else saveCSV()
   close()
  }catch(e){if((e as DOMException).name!=='AbortError')notify('공유할 수 없어 파일로 저장해 주세요.')}
 }
 return <Dialog title={share?'단어장 공유':'단어장 내보내기'} close={close}>
   <div className="stack"><strong>현재 목록 {list.length}개</strong>
    <p>{share?'영어, 뜻, 예문만 공유해요. 개인 메모, 폴더, 태그, 학습 기록과 계정 정보는 포함하지 않아요. 파일을 받은 사람은 자신의 단어장으로 가져올 수 있어요.':'영어, 뜻, 예문, 폴더, 태그를 저장해요. 메모와 학습 기록을 함께 보관하려면 설정에서 전체 백업을 이용하세요.'}</p>
    <div className="mini-list">{trimmed.slice(1).map((r,i)=><div key={i}><strong>{r[0]}</strong> · {r[1]||'뜻 없음'}{r[2]&&<small>{r[2]}</small>}</div>)}</div>
    <div className="actions"><button className="secondary" onClick={saveCSV}><Download size={17}/>CSV</button><button className="secondary" onClick={saveXLSX}><Download size={17}/>XLSX</button></div>
    {share&&typeof navigator.canShare==='function'&&<button className="primary" onClick={send}><Share2 size={18}/>파일 공유하기</button>}
   </div>
 </Dialog>
}
export function ImportDialog({close}:{close:()=>void}){
 const {profile:p,bank,update,notifyStored}=useApp()
 const [method,setMethod]=useState<'single'|'lines'|'sentences'|'words'|'file'>('single')
 const [input,setInput]=useState('')
 const [korean,setKorean]=useState('')
 const [example,setExample]=useState('')
 const [folder,setFolder]=useState('기본')
 const [data,setData]=useState<string[][]>([])
 const [mapping,setMapping]=useState([0,1,2,3,4])
 const [roots,setRoots]=useState(true)
 const [header,setHeader]=useState(false)
 const [changes,setChanges]=useState<Record<number,Partial<Row>>>({})
 const [skip,setSkip]=useState<Set<number>>(new Set())
 const [limit,setLimit]=useState(30)
 const [error,setError]=useState('')
 const lookup=useMemo(()=>new Map(bank.map(i=>[normalizeTerm(i.en),i])),[bank])
 const saved=useMemo(()=>new Set(bank.filter(i=>p.meta[i.id]?.saved).map(i=>normalizeTerm(i.en))),[bank,p.meta])
 const rows=useMemo(()=>{
   const seen=new Set<string>()
   return data.slice(header?1:0).map((cells,i)=>{
    const values=Object.fromEntries(columns.map((field,j)=>[field,cells[mapping[j]]?.trim()??''])) as Row
    const base=lookup.get(normalizeTerm(changes[i]?.en??values.en))
    const row={...values,ko:values.ko||base?.ko||'',...changes[i]}
    const key=normalizeTerm(row.en)
    const duplicate=seen.has(key)||saved.has(key)
    const problem=!key||!/[a-z]/i.test(key)?'영문 확인':Object.values(row).some(v=>v.length>3000)?'길이 초과':duplicate?'중복':''
    const checked=!problem&&!skip.has(i)
    if(checked)seen.add(key)
    return {row,problem,checked,base}
   })
 },[data,header,changes,skip,mapping,lookup,saved])
 const ready=rows.filter(r=>r.checked)
 const start=(sheet:string[][])=>{
   setError('')
   if(!sheet.length||sheet.length>10001){setError('자료를 1~10,000개 입력하세요.');return}
   setData(sheet)
   setSkip(new Set())
   setChanges({})
   setLimit(30)
   const head=method==='file'&&hasHeader(sheet)
   setMapping(head?detectColumns(sheet[0]):[0,1,2,3,4])
   setHeader(head)
 }
 function loadText(){
  if(method==='file')return
  const rows=method==='single'?[[input.trim(),korean.trim(),example.trim()]]:splitText(input,method)
  start(method==='words'&&roots?extractForms(rows):rows)
 }
 function register(){
  const entries:Record<string,Meta>={}
  for(const {row,base} of ready){
    const {en,ko,example}=row
    const custom=!base||en.trim()!==base.en||ko.trim()!==base.ko||!!example&&example!==base.example
    const id=!custom&&base?base.id:'user-'+uid()
    const m=p.meta[id]??emptyMeta()
    entries[id]={...m,updated:Date.now(),saved:true,folder:row.folder.trim()||folder.trim()||'기본',
     tags:row.tags.split(/[,#]/).map(t=>t.trim()).filter(Boolean),
     ...(custom?{custom:{id,en:en.trim(),ko:ko.trim(),example:example.trim(),topic:'내 자료',grade:base?.grade??1,level:levelOf(en)}}:{})}
  }
  update(prev=>({...prev,meta:{...prev.meta,...entries}}))
  close()
  notifyStored(ready.length+'개를 단어장에 추가했어요.')
 }
 const single=method==='single'
 const folders=[...new Set(Object.values(p.meta).filter(m=>m.saved).map(m=>m.folder))]
 return <Dialog title={data.length?'추가할 표현 확인':'단어 · 문장 추가'} close={close} wide>
  <div className="stack">
   {!data.length?<><div className="chips">
    {([['single','직접 입력'],['lines','여러 줄'],['sentences','문장 분리'],['words','단어 추출'],['file','파일']] as const).map(([id,label])=><button key={id} aria-pressed={method===id} onClick={()=>{setMethod(id);setError('')}}>{label}</button>)}
   </div>
   {method==='file'?<>
    <p>CSV 또는 XLSX의 첫 번째 시트를 읽어요. 첫 행에 영어, 뜻, 예문, 폴더, 태그를 적으면 자동으로 연결해요. 수식은 실행하지 않아요.</p>
    <label className="file-control"><Upload/>파일 고르기<input type="file" accept=".csv,.xlsx" onChange={async e=>{const f=e.target.files?.[0];e.target.value='';if(f)try{start(await parseSheet(f))}catch{setError('파일을 읽지 못했어요. CSV 또는 XLSX 형식과 용량을 확인해 주세요.')}}}/></label>
   </>:<>
    {single?<><label>영어<input value={input} maxLength={3000} onChange={e=>setInput(e.target.value)} placeholder="예: take a break" lang="en"/></label>
     <label>뜻 또는 해석<input value={korean} maxLength={3000} onChange={e=>setKorean(e.target.value)} placeholder="예: 잠시 쉬다"/></label>
     <label>예문 (선택)<input value={example} maxLength={3000} onChange={e=>setExample(e.target.value)} placeholder="Let's take a break."/></label>
    </>:<label>{method==='lines'?'한 줄에 하나씩 입력하세요':'영어 지문을 붙여 넣으세요'}<textarea rows={7} value={input} maxLength={100000} onChange={e=>setInput(e.target.value)} placeholder={method==='lines'?'coffee | 커피\nmorning | 아침':'I love coffee. I drink it every morning.'}/></label>}
    {method==='words'&&<Toggle label="원형으로 묶기" note="사전에 등록된 활용형은 같은 단어로 묶어요. 예를 들어 went는 go로 저장해요." checked={roots} onChange={setRoots}/>}
    <button className="primary" disabled={!input.trim()} onClick={loadText}>추가할 내용 확인</button>
   </>}
   </>:<>
    <button className="text-action" onClick={()=>setData([])}><ArrowLeft size={16}/> 다시 입력하기</button>
    {method==='file'&&<details><summary>열 연결 · 첫 행 설정</summary>
     <Toggle label="첫 행은 제목" checked={header} onChange={setHeader}/>
     <div className="filter-panel">{columns.map((field,i)=><label key={field}>{fields[field]}<select value={mapping[i]??-1} onChange={e=>{setMapping(mapping.map((v,j)=>i===j?+e.target.value:v));setChanges({})}}>
       <option value={-1}>건너뛰기</option>{data[0].map((c,i)=><option key={i} value={i}>{i+1}열 · {c.slice(0,25)}</option>)}
     </select></label>)}</div>
    </details>}
    <label>기본 폴더<input list="folder-names" value={folder} maxLength={80} onChange={e=>setFolder(e.target.value)}/></label>
    <datalist id="folder-names">{folders.map(f=><option key={f}>{f}</option>)}</datalist>
    <div className="spread"><strong>선택 {ready.length} / {rows.length}개</strong><button className="text-action" onClick={()=>setSkip(skip.size?new Set():new Set(rows.map((_,i)=>i)))}>{skip.size?'전체 선택':'선택 해제'}</button></div>
    <div className="mini-list">{rows.slice(0,limit).map(({row,problem,checked},i)=>
      <div key={i} className="preview-item">
       <input aria-label={(i+1)+'행 선택'} type="checkbox" disabled={!!problem} checked={checked} onChange={()=>{const n=new Set(skip);if(n.has(i))n.delete(i);else n.add(i);setSkip(n)}}/>
       {(['en','ko'] as const).map(k=><input key={k} aria-label={(i+1)+'행 '+fields[k]} placeholder={fields[k]} maxLength={3000} value={row[k]} onChange={e=>setChanges({...changes,[i]:{...changes[i],[k]:e.target.value}})}/>)}
       {problem&&<small className="danger">{problem}</small>}
      </div>)}
      {rows.length>limit&&<button className="secondary" onClick={()=>setLimit(limit+50)}>더 보기</button>}
    </div>
    <small>중복과 오류 행은 건너뛰어요. 뜻이 없는 표현은 뜻을 채우기 전까지 채점 문제에 나오지 않아요.</small>
    <button className="primary" disabled={!ready.length} onClick={register}><Check size={17}/>{ready.length}개 저장하기</button>
   </>}
   {error&&<p className="danger" role="alert">{error}</p>}
  </div>
 </Dialog>
}
