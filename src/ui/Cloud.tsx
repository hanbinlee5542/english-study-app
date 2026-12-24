import {useEffect,useRef,useState} from 'react'
import { Cloud,RefreshCcw,LogIn, LogOut } from 'lucide-react'
import { useApp,useStoredHere } from '../app'
import {requestCode,signIn,loginWarning} from '../storage/cloud'
import {betaBuild} from '../beta/edition'
import {pendingErasures,removeProfile} from '../storage/db'
import {discardAccountDraft} from '../storage/pending'
import {resolveConflict} from '../storage/merge'
import { Dialog } from './primitives'

export function MergeNotice(){
 const {cloud}=useApp()
 const source=cloud.mergeCandidate
 if(!source)return null
 return <Dialog busy={cloud.busy} title="기기 기록을 합칠까요?" close={()=>void cloud.decideMerge(false)}>
  <div className="stack">
   <p>이 브라우저에서 게스트로 공부한 기록을 {cloud.user.email} 계정에 복사할 수 있어요. 개인 메모와 설정도 포함돼요.</p>
   <div className="info-box">풀이 기록 {Object.keys(source.attempts).length}개 · 저장한 표현 {Object.values(source.meta).filter(m=>m.saved).length}개</div>
   <p>원래 게스트 기록은 기기에 유지돼요. 공용 기기라면 본인의 기록인지 확인해 주세요.</p>
   {cloud.mergeError&&<p className="danger" role="alert">선택을 저장하지 못했어요. 기기 저장 공간을 확인하고 다시 시도해 주세요.</p>}
   <button className="primary" disabled={cloud.busy} onClick={()=>void cloud.decideMerge(true)}>계정에 합치기</button>
   <button className="secondary" disabled={cloud.busy} onClick={()=>void cloud.decideMerge(false)}>게스트 기록을 따로 유지</button>
  </div>
 </Dialog>
}
function UnfinishedErasure(){
 const [copies,setCopies]=useState<string[]>([])
 const [status,setStatus]=useState<'ready'|'busy'|'failed'|'done'>('ready')
 useEffect(()=>{
  let active=true
  void pendingErasures().then(ids=>{if(active)setCopies(ids)}).catch(()=>{if(active)setStatus('failed')})
  return ()=>{active=false}
 },[])
 async function retry(){
  if(status==='busy')return
  setStatus('busy')
  try{
   for(const id of copies){
    await removeProfile(id,'retry')
    discardAccountDraft(id)
   }
   const remaining=await pendingErasures()
   setCopies(remaining)
   setStatus(remaining.length?'failed':'done')
  }catch{setStatus('failed')}
 }
 if(status==='done')return <p role="status">삭제한 계정의 기기 사본을 모두 정리했어요.</p>
 if(!copies.length&&status==='ready')return null
 return <div className="info-box stack tight">
  {copies.length>0&&<p role="alert">서버에서 계정을 삭제했지만 이 브라우저에 사본이 남아 있어요. 게스트 기록은 유지돼요.</p>}
  {status==='failed'&&<small className="danger" role="alert">기기 저장소를 확인한 뒤 다시 시도해 주세요.</small>}
  <button className="secondary" disabled={status==='busy'} onClick={()=>void retry()}>
   {status==='busy'?'확인 중…':copies.length?'남은 기기 사본 지우기':'저장소 다시 확인'}
  </button>
 </div>
}
export function Connection(){
 const {cloud,online,temporary,saveError}=useApp()
 const [prompt,setPrompt]=useState<'login'|'logout'|'delete'|null>(null)
 const [email,setEmail]=useState(''),[code,setCode]=useState('')
 const [sent,setSent]=useState(false),[error,setError]=useState(''),[pending,setPending]=useState(false)
 const promptId=useRef(0)
 function close(){promptId.current++;setPrompt(null);setError('');setCode('');setSent(false)}
 const locked=pending&&(prompt!=='login'||sent)
 const disabled=pending||prompt==='delete'&&(email!==cloud.user.email||!online)
 async function submit(){
  if(disabled)return
  const id=promptId.current
  setPending(true);setError('')
  try{
   if(prompt==='logout'||prompt==='delete')await cloud.logout(prompt==='delete')
   else if(!sent){await requestCode(email.trim());if(id===promptId.current)setSent(true)}
   else await signIn(email.trim(),code.trim())
  }catch(e){
   if(id!==promptId.current)return
   const code=(e as {code?:string}).code
   if(code==='email_address_not_authorized')setError('현재 서비스에서는 등록된 팀의 이메일만 사용할 수 있어요. 게스트로 계속 학습할 수 있어요.')
   else if(code==='over_email_send_rate_limit'||code==='over_request_rate_limit')setError('메일 발송 한도에 도달했어요. 잠시 후 다시 시도해 주세요.')
   else if(prompt==='delete')setError('계정 삭제를 확인하지 못했어요. 연결 상태와 로그인 정보를 확인해 주세요.')
   else setError(prompt!=='login'?'요청을 처리하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.':!sent?'코드를 보낼 수 없어요. 이메일 주소와 연결 상태를 확인해 주세요.':'코드가 올바른지, 만료되지 않았는지 확인해 주세요.')
  }finally{setPending(false)}
 }
 const progress=cloud.received?'기록 받는 중 · '+cloud.received+'건':
  cloud.transfer?'동기화 중 · '+cloud.transfer.sent+' / '+cloud.transfer.total+'건':'동기화 중…'
 const stored=useStoredHere(cloud.account&&(!online||!!cloud.error))
 const storageLabel=stored?'기기에 저장됨':'기기 저장 확인 중'
 const syncLabel=saveError?'기기 저장 확인 필요':!online?'오프라인 · '+storageLabel:cloud.busy?progress:
  cloud.error?'동기화 보류 · '+storageLabel:'미전송 '+cloud.pending+'건'
 if(temporary)return <p className="danger">임시 학습 중이에요. 창을 닫으면 기록이 사라지니 백업을 먼저 해 주세요.</p>
 if(!cloud.enabled)return <p className="sub">현재 이 기기에만 저장돼요. 다른 기기에서 이어가려면 아래에서 전체 기록을 백업하고 불러오세요.</p>
 return <>
  {!cloud.account&&<UnfinishedErasure/>}
  {!cloud.account&&loginWarning&&<p className="danger" role="alert">{loginWarning}</p>}
  {cloud.account?<div className="stack">
    <div className="row"><Cloud size={18}/><strong>{cloud.user.email}</strong></div>
    <small>{syncLabel}{(!online||cloud.error)&&!cloud.busy&&!saveError&&cloud.pending>0?' · 미전송 '+cloud.pending+'건':''}{cloud.at?' · 최종 완료 '+new Date(cloud.at).toLocaleString('ko-KR'):''}</small>
    <button className="secondary" disabled={!online||cloud.busy} onClick={()=>void cloud.sync()}><RefreshCcw size={17}/>지금 동기화</button>
    <div className="spread"><button className="text-action" disabled={cloud.busy} onClick={()=>setPrompt('logout')}><LogOut size={16}/>로그아웃</button>
    <button className="text-action danger" disabled={cloud.busy||!online} onClick={()=>{setEmail('');setPrompt('delete')}}>계정 삭제</button></div>
   </div>:cloud.recovery.status==='checking'&&cloud.user.link?<p className="sub">로그인 링크를 확인하고 있어요. 기다리는 동안 게스트로 공부할 수 있어요.</p>:
    cloud.recovery.status==='ready'?<button className="secondary" disabled={saveError} onClick={cloud.recovery.resume}>로그인한 계정 열기</button>:
    <button className="secondary" disabled={!online||pending} onClick={()=>setPrompt('login')}><LogIn size={17}/>{online?'이메일로 로그인':'온라인에서 로그인할 수 있어요'}</button>}
  {prompt&&<Dialog busy={locked} title={prompt==='login'?'이메일로 로그인':prompt==='delete'?'계정을 삭제할까요?':'로그아웃할까요?'} close={close}>
   <form data-signin={prompt==='login'?'':undefined} className="stack" onSubmit={e=>{e.preventDefault();void submit()}}>
    {prompt==='login'?<><p>{sent?'이메일의 로그인 링크를 이 브라우저에서 열어 주세요. 숫자 코드가 왔다면 아래에 입력하세요.':'이메일로 가입하거나 로그인할 수 있어요. 계정에 연결한 학습 기록은 동기화 서버에 저장돼요.'}</p>
      <label>이메일<input type="email" value={email} onChange={e=>setEmail(e.target.value)} disabled={sent||pending} autoComplete="email" required/></label>
      {sent&&<label>인증 코드<input inputMode="numeric" autoComplete="one-time-code" value={code} disabled={pending} onChange={e=>setCode(e.target.value)} pattern="[0-9]{6,12}" maxLength={12} required/></label>}</>:
      prompt==='delete'?<><p>이 계정의 서버 기록과 현재 브라우저에 저장된 계정 자료가 삭제돼요. {!betaBuild&&'게스트 기록은 남아요. '}다른 기기의 로컬 사본은 별도로 지워야 해요. 삭제 후 복원할 수 없어요.</p><label>이메일을 입력해 확인하세요<input type="email" disabled={pending} value={email} onChange={e=>setEmail(e.target.value)} required/></label></>:
      <p>{betaBuild?'이 기기에서 로그아웃해요. ':'기존 게스트 화면으로 돌아가요. '}{cloud.pending>0?'아직 전송하지 못한 기록은 이 기기에서 다시 로그인하면 동기화할 수 있어요.':''}</p>}
    {prompt==='delete'&&!online&&<small role="status">인터넷에 연결하면 계정을 삭제할 수 있어요.</small>}
    {error&&<span className="danger" role="alert">{error}</span>}
    <button type="submit" className="primary" disabled={disabled}>{pending?'처리 중…':prompt==='login'?sent?'로그인':'로그인 메일 받기':prompt==='delete'?'계정과 학습 기록 영구 삭제':'로그아웃'}</button>
    <button className="minor" type="button" disabled={locked} onClick={close}>취소</button>
   </form>
  </Dialog>}
 </>
}

export function ConflictList(){
 const {profile,items,update}=useApp()
 const conflicts=Object.values(profile.conflicts)
 if(!conflicts.length)return null
 return <div className="stack" id="copies">
  {conflicts.map(c=><div key={c.id} className="info-box copies stack tight">
   <strong>{items.get(c.item)?.en??c.version.custom?.en??'저장한 표현'} · 변경사항 선택</strong>
   <p>같은 표현을 여러 곳에서 수정했어요. 남길 사본을 선택해 주세요.</p>
   {[true,false].map(mine=>{
     const version=mine?c.version:profile.meta[c.item]
     if(!version)return null
     return <button key={String(mine)} className="minor stack tight" onClick={()=>update(p=>resolveConflict(p,c,mine))}>
       <strong>{mine?'보관한 수정본':'현재 표시 중인 사본'}</strong>
       <small>{version.deleted?'개인 자료 삭제':version.saved?version.folder:'저장 해제'}{version.tags.length?' · '+version.tags.join(', '):''}</small>
       {version.custom?.ko&&<span>{version.custom.ko}</span>}
       {version.custom?.example&&<span>{version.custom.example}</span>}
       {version.memo&&<span>{version.memo}</span>}
     </button>
   })}
  </div>)}
 </div>
}
