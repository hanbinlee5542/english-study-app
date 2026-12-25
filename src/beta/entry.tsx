import {createRoot} from 'react-dom/client'
import {useEffect,useRef,useState,useSyncExternalStore} from 'react'
import {ArrowRight,ChevronDown,Mail,KeyRound,RotateCw,LockKeyhole,Smartphone,LogOut} from 'lucide-react'
import {launch,snapshot,subscribe,check,login,logout,channel} from './access'
import {Admin} from './Admin'
import './entry.css'

const promptKey='dayling.challenge'
type RequestState={email:string,challenge:string,sent:number}
function pending(){
 try{
  const previous=JSON.parse(sessionStorage.getItem(promptKey)??'null') as RequestState|null
  if(previous?.challenge&&previous.email&&Date.now()-previous.sent<600000)return previous
 }catch{/* A code is usable in the requesting window even without session storage. */}
}
function persist(value?:RequestState){
 try{
  if(value)sessionStorage.setItem(promptKey,JSON.stringify(value))
  else sessionStorage.removeItem(promptKey)
 }catch{/* Keep the request only in memory. */}
}
function Login(){
 const [receipt,setReceipt]=useState(pending)
 const [email,setEmail]=useState(receipt?.email??'')
 const [code,setCode]=useState('')
 const [time,setTime]=useState(Date.now)
 const [error,setError]=useState('')
 const [busy,setBusy]=useState(false)
 const input=useRef<HTMLInputElement>(null)
 useEffect(()=>{
  if(!receipt)return
  input.current?.focus()
  const timer=setInterval(()=>setTime(Date.now()),1000)
  return ()=>clearInterval(timer)
 },[receipt])
 const wait=receipt?Math.max(0,Math.ceil((receipt.sent+60000-time)/1000)):0
 const expired=!!receipt&&time-receipt.sent>=600000
 const submit=async(resend=false)=>{
  if(busy||resend&&wait)return
  if(!navigator.onLine){setError('처음 로그인할 때는 인터넷 연결이 필요해요.');return}
  const inbox=email.trim().toLowerCase()
  setBusy(true)
  setError('')
  try{
   const challenge=await login(inbox,resend?undefined:receipt?.challenge,code)
   if(challenge){
    const sent=Date.now()
    const next={email:inbox,challenge,sent}
    setTime(sent)
    persist(next)
    setCode('')
    setReceipt(next)
   }else persist()
  }catch(error){
   setError(error instanceof Error&&/[가-힣]/.test(error.message)?error.message:'연결 상태를 확인한 뒤 다시 시도해 주세요.')
   setCode('')
  }finally{setBusy(false)}
 }
 return <>
  <h1>{receipt?'메일을 확인해 주세요':'초대받은 이메일로 시작해요'}</h1>
  {receipt?<p>등록된 주소라면 메일을 보내드려요. 받은 번호를 이 창에 10분 안에 입력해 주세요.</p>:
   <p>{channel==='check'?'지정된 시험 계정으로만 로그인할 수 있어요.':'새 기기에서는 한 번만 인증해 주세요. 같은 이메일을 쓰면 학습 기록이 이어져요.'}</p>}
  <form className="entry-form" onSubmit={event=>{event.preventDefault();void submit()}}>
   {!receipt?<label>이메일<span className="entry-field"><Mail size={19} aria-hidden="true"/><input type="email" maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} inputMode="email" required placeholder="name@example.com" disabled={busy} value={email} onChange={e=>setEmail(e.target.value)}/></span></label>:
    <>
     <div className="entry-line"><bdi>{receipt.email}</bdi><button type="button" className="entry-link" disabled={busy} onClick={()=>{setReceipt(undefined);setCode('');setError('');persist()}}>주소 변경</button></div>
     <label>인증번호<span className="entry-field"><KeyRound size={19}/><input ref={input} type="text" autoComplete="one-time-code" placeholder="메일로 받은 숫자" inputMode="numeric" pattern="[0-9]{6,10}" maxLength={10} required disabled={busy||expired} value={code} onChange={e=>setCode(e.target.value.replace(/[^0-9]/g,''))}/></span></label>
    </>}
   {(error||expired)&&<p className="entry-error" role="alert">{error||'인증 시간이 지났어요. 새 번호를 요청해 주세요.'}</p>}
   <button className="entry-primary" disabled={busy||expired}>{busy?'확인 중…':receipt?'인증하고 시작하기':'인증번호 받기'}<ArrowRight size={18}/></button>
   {receipt&&<>
     <button type="button" className="entry-link" disabled={!!wait||busy} onClick={()=>void submit(true)}>번호 다시 받기{wait?' · '+wait+'초':''}</button>
     <small>메일이 안 보이면 스팸함과 초대받은 주소를 확인해 주세요. 최근에 받은 번호만 한 번 쓸 수 있어요.</small>
   </>}
  </form>
  {!receipt&&<small>Dayling 미디어 음성은 AI로 합성한 학습용 음성이에요.</small>}
  {!receipt&&<details className="entry-install">
    <summary><Smartphone size={18}/>홈 화면에 추가하기<ChevronDown size={16}/></summary>
    <p>휴대폰에 설치하려면 로그인 전에 추가한 뒤 홈 화면 아이콘에서 인증해 주세요.</p>
    <p><b>iPhone</b> Safari 공유 메뉴에서 ‘홈 화면에 추가’를 선택해요.</p>
    <p><b>Android</b> Chrome 메뉴에서 ‘홈 화면에 추가’ 또는 ‘앱 설치’를 선택해요.</p>
  </details>}
 </>
}
function Gate(){
 const {view,message,reauth}=useSyncExternalStore(subscribe,snapshot)
 useEffect(()=>{
  if(view!=='open')document.title=(view==='admin'?'초대 관리':channel==='check'?'기기 시험':'지인 전용 베타')+' · Dayling'
 },[view])
 const [issue,setIssue]=useState('')
 if(view==='open')return null
 const admin=view==='admin'
 return <main className={'entry-page'+(admin?' entry-wide':'')}>
  <div className="entry-body">
   <header className="entry-head"><div className="entry-brand"><img src="/mark.svg" alt="" width="34" height="34"/>Dayling</div>
    {admin?<button className="entry-link" onClick={()=>void logout()}><LogOut size={16}/>로그아웃</button>:<span className="entry-badge">{channel==='check'?'기기 시험용':'지인 전용 베타'}</span>}
   </header>
   {admin?<Admin/>:<section className="entry-card">
    {view==='login'?<Login/>:view==='locked'?<>
     <LockKeyhole size={25} color="#6342d8"/>
     <h1>이용 권한을 확인해 주세요</h1>
     <p role="alert">{message}</p>
     <div className="entry-form">
      {!reauth&&<button className="entry-primary" onClick={()=>void check()}><RotateCw size={17}/>다시 확인</button>}
      <button className="entry-link" onClick={()=>void logout().catch(()=>setIssue('저장할 공간을 확보한 후 다시 시도해 주세요.'))}>로그아웃하고 다시 인증</button>
      {issue&&<p className="entry-error" role="alert">{issue}</p>}
     </div>
    </>:<div className="entry-progress" role="status"><span className="entry-ring"/>{message}</div>}
   </section>}
   {view==='login'&&<footer className="entry-foot"><LockKeyhole size={14}/>인증번호는 다른 사람에게 공유하지 마세요.</footer>}
  </div>
 </main>
}
createRoot(document.getElementById('gate')!).render(<Gate/>)
launch()
