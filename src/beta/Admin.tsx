import {useEffect,useRef,useState} from 'react'
import {ArrowLeft,Copy,Mail,RefreshCcw,UserPlus} from 'lucide-react'
import {client,sendInvitation} from './access'
import type {Release} from './release'

const states={closed:'개방 대기',waiting:'첫 로그인 대기',active:'이용 중',revoked:'회수됨'}
const errors={
 invalid:'이메일 주소를 확인해 주세요.',duplicate:'이미 등록한 주소예요. 아래 목록에서 상태를 확인해 주세요.',
 stale:'등록 상태가 바뀌었어요. 새로고침 후 확인해 주세요.',capacity:'인원 한도에 도달했어요. 기존 초대를 회수하면 자리가 생겨요.',
 limited:'발송 한도에 도달했어요. 남은 한도를 확인해 주세요.',cooldown:'잠시 후 다시 보낼 수 있어요.',
 unavailable:'지금 초대할 수 없어요. 잠시 후 다시 확인해 주세요.',already:'이미 요청했어요. 아래에서 발송 상태를 확인해 주세요.',
 denied:'운영자 권한을 확인할 수 없어요. 다시 로그인해 주세요.'
}
const mailStates={pending:'메일 발송 중',accepted:'메일 발송 접수',failed:'메일 발송 실패',unknown:'발송 결과 미확인'}
type Action='list'|'enroll'|'restore'|'resend'|'revoke'
const events={enroll:'등록',restore:'재초대',revoke:'회수',erase:'탈퇴',trial:'시험판',publish:'배포',rollback:'되돌리기',pause:'일시 중지',capacity:'인원 변경'}
type Member={address:string,registered:string,invited:string,revoked?:string,status:keyof typeof states,version:number,
 mail?:keyof typeof mailStates,mailAt?:string,retryAt?:string}
type ReadinessReport={grades?:{name:string,total:number,complete:number,changed:number}[],blocks?:string[],candidate?:string}
type Report={
 release:Release|null,checked:string,maxFriends:number,offlineHours:number,mailLimit:number,reserved:number,failed:number
 inviteReserved?:number,inviteLimit?:number,members:Member[]
 report:ReadinessReport&{quotaBlocked?:boolean,paused?:{security:boolean},upcoming?:ReadinessReport&{title:string}}
 events:{date:string,address?:string,actor:'operator'|'self'|'system',action:keyof typeof events,detail?:string}[]
}
const date=(s:string)=>new Date(s).toLocaleString('ko-KR',{dateStyle:'short',timeStyle:'short',hour12:false})
const actor={operator:'운영자',self:'본인',system:'시스템'}

function Readiness({report}:{report?:ReadinessReport}){
 return <>
 {report?.grades?.length?<table><thead><tr><th>등급</th><th>검증 완료 / 전체</th><th>재검사</th></tr></thead>
  <tbody>{report.grades.map(g=><tr key={g.name}><td>{g.name}</td><td>{g.complete.toLocaleString()} / {g.total.toLocaleString()} · {g.total?(100*g.complete/g.total).toFixed(2)+'%':'미집계'}</td><td>{g.changed}</td></tr>)}</tbody>
 </table>:<p>검증 집계 대기 중</p>}
 {report?.blocks?.length?<div className="entry-warn"><b>개방 전 확인할 일</b><ul>{report.blocks.map(item=><li key={item}>{item}</li>)}</ul></div>:null}
 </>
}

async function manage(op:Exclude<Action,'resend'>,member?:Member,inbox=member?.address??''):Promise<Report&{error?:string}>{
 const response=await client.rpc('dayling_invites',{
  op,inbox,expected_generation:member?.version??null
 }).abortSignal(AbortSignal.timeout(15000))
 if(response.error||!response.data)throw Error()
 return response.data
}

function MailAction({member,disabled,onSend}:{member:Member,disabled:boolean,onSend:()=>void}){
 const until=Date.parse(member.retryAt??'')
 const [now,setNow]=useState(Date.now)
 useEffect(()=>{
  if(!(until>now))return
  const timer=setTimeout(()=>setNow(Date.now()),Math.max(100,until-Date.now()+100))
  return ()=>clearTimeout(timer)
 },[until,now])
 const waiting=until>now||member.mail==='pending'&&!until
 const action=member.status==='revoked'?'재초대 및 메일 발송':'메일 재발송'
 return <button className="entry-link entry-resend" disabled={disabled||waiting} onClick={onSend}>
  <Mail size={16}/>{waiting&&until>now?new Date(until).toLocaleTimeString('ko-KR',{hour12:false})+' 이후 가능':action}
 </button>
}

export function Admin(){
 const [data,setData]=useState<Report>()
 const [busy,setBusy]=useState(false)
 const sending=useRef(false)
 const [filter,setFilter]=useState('')
 const [search,setSearch]=useState('')
 const [note,setNote]=useState('')
 const [email,setEmail]=useState('')
 const [confirm,setConfirm]=useState<Member>()
 const [manual,setManual]=useState('')
 const report=data?.report
 const release=data?.release
 const assigned=data?.members.filter(m=>m.status!=='revoked')??[]
 const list=data?.members.filter(m=>(!filter||filter===m.status)&&m.address.includes(search.trim().toLowerCase()))??[]
 const lastSlot=!!data&&!!release&&data.reserved+1===data.mailLimit
 const limited=data&&(report?.quotaBlocked||lastSlot||data.reserved>=data.mailLimit||
  !!release&&data.inviteLimit!=null&&(data.inviteReserved??0)>=data.inviteLimit)
 const full=!!data&&assigned.length>=data.maxFriends
 const disabled=busy||limited||full
 async function run(op:Action='list',member?:Member){
  if(sending.current)return
  sending.current=true
  setBusy(true)
  setNote('')
  setManual('')
  setConfirm(undefined)
  const address=member?.address??email.trim().toLowerCase()
  let result=''
  try{
   let value:Report&{error?:string}
   if(op==='list'||op==='revoke'){
    value=await manage(op,member)
    if(op==='revoke')result='초대를 회수했어요. 계정과 학습 기록은 보존해요.'
   }else if(release){
    // A lost response may mean the grant or the mail already succeeded.
    // Only re-read the roster. Never repeat a submission on a timeout.
    const reply=await sendInvitation(op,address,member?.version??null).catch(()=>({status:'unknown' as const,error:undefined}))
    if(reply.error==='denied'){setData(undefined);setNote(errors.denied);return}
    const action=op==='enroll'?'등록했어요. ':op==='restore'?'이용 권한을 복원했어요. ':''
    if(reply.error)result=errors[reply.error as keyof typeof errors]??errors.unavailable
    else if(reply.status==='accepted')result=action+'메일 발송이 접수됐어요. 받은편지함 도착 여부는 별도 확인이 필요해요.'
    else if(reply.status==='failed')result=action+'메일 발송에 실패했어요. 다시 등록하지 말고 목록에서 메일을 재발송해 주세요.'
    else result='발송 결과를 확인하지 못했어요. 다시 보내기 전에 목록과 수신 여부를 확인해 주세요.'
    value=await manage('list')
    if(op==='enroll'&&value.members?.some(m=>m.address===address)&&!reply.error)setEmail('')
   }else{
    // A pre-launch grant has no production link to send.
    if(op==='resend')return
    value=await manage(op,member,address)
    if(!value.error){
     result='등록했어요. 개방 후 목록에서 초대 메일을 보낼 수 있어요.'
     if(op==='enroll')setEmail('')
    }
   }
   if(value.error)setNote(errors[value.error as keyof typeof errors]??errors.stale)
   else{
    setData(value)
    setNote(result)
    if(op==='enroll'||op==='restore'){setSearch('');setFilter('')}
   }
  }catch{
   setData(undefined)
   setNote(result+' 목록을 불러오지 못했어요. 새로고침으로 상태를 먼저 확인해 주세요.')
  }finally{sending.current=false;setBusy(false)}
 }
 useEffect(()=>{void run()},[])
 const invite=async()=>{
  if(!release)return
  const message='Dayling 하루 영어에 초대했어요. '+location.origin+'/ 에서 초대받은 이메일로 인증해 주세요. '+
   '입문부터 고급까지 원하는 난이도를 고르거나 진단을 받아 시작할 수 있어요.'+
   ' 문제가 있으면 앱 버전과 문항 번호를 카톡으로 알려 주세요.'
  try{await navigator.clipboard.writeText(message);setNote('안내를 복사했어요. 등록한 분에게 직접 공유해 주세요.')}
  catch{setManual(message)}
 }
 return <div className="entry-grid">
  <div className="entry-line">
   <h1>운영자 화면</h1>
   {release&&<a className="entry-link entry-study" href="/" onClick={e=>{e.preventDefault();history.replaceState(null,'','/');location.reload()}}><ArrowLeft size={16}/>학습 화면 열기</a>}
  </div>
  {!data&&<div className="entry-line"><div role="status" className="entry-notice">{busy?'서버에서 확인 중이에요.':note}</div>
   {!busy&&<button className="entry-link" onClick={()=>void run()}>새로고침</button>}
  </div>}
  {data&&<>
   <section className="entry-card">
    <div className="entry-line">
     <h2>초대 관리</h2>
     <button className="entry-link" disabled={busy} onClick={()=>void run()}><RefreshCcw size={15}/>새로고침</button>
    </div>
    <div className="entry-counts">
     <div><span>등록 인원</span><b>{assigned.length} / {data.maxFriends}명</b></div>
     {data.inviteLimit!=null&&<div><span>초대 메일</span><b>{data.inviteReserved??0} / {data.inviteLimit}건</b></div>}
     <div><span>전체 메일</span><b>{data.reserved} / {data.mailLimit}건</b></div>
    </div>
    <small>최근 24시간 무료 한도 · 인증 및 초대 메일 포함 · 실패 {data.failed}건</small>
    <form className="entry-add" onSubmit={e=>{e.preventDefault();if(!disabled)void run('enroll')}}>
     <label>초대할 이메일<input type="email" required disabled={disabled} value={email} autoComplete="off" autoCapitalize="none" spellCheck={false} inputMode="email" maxLength={254} placeholder="name@example.com" onChange={e=>setEmail(e.target.value)}/></label>
     <button className="entry-primary" type="submit" disabled={disabled}><UserPlus size={17}/>{release?'등록 및 초대 메일 발송':'등록'}</button>
    </form>
    <div role="status" className="entry-notice">{busy?'서버에서 확인 중이에요.':note}</div>
    {lastSlot?<p className="entry-error">로그인용 메일 1건을 남겨 둬요. 한도가 회복되면 초대할 수 있어요.</p>:limited&&<p className="entry-error">무료 발송 한도를 확인할 때까지 새 초대와 재발송을 중지해요.</p>}
    {full&&<p className="entry-error">등록 인원이 가득 찼어요. 기존 초대를 회수하면 자리가 생겨요.</p>}
    {!release&&<small>개방 후에 안내를 복사할 수 있어요.</small>}
    <button type="button" disabled={busy||!release||!assigned.length} className="entry-link entry-copy" onClick={()=>void invite()}><Copy size={16}/>초대 안내 복사</button>
    {manual&&<textarea aria-label="지인에게 공유할 안내" rows={5} readOnly value={manual} onFocus={e=>e.currentTarget.select()}/>}
   </section>
   <section className="entry-card" aria-label="지인 목록">
    <div className="entry-line"><h2>지인 목록</h2><span className="entry-badge">이용 중 {assigned.filter(m=>m.status==='active').length}명</span></div>
    <div className="entry-filter">
     <input type="search" aria-label="초대 이메일 검색" placeholder="이메일 검색" value={search} onChange={e=>setSearch(e.target.value)}/>
     <select aria-label="초대 상태" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">전체 상태</option>{Object.entries(states).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select>
    </div>
    {list.length===0&&<p className="entry-empty">{data.members.length?'조건에 맞는 주소가 없어요.':'아직 등록한 지인이 없어요.'}</p>}
    {list.map(m=><div className="entry-person" key={m.address}>
      <div className="entry-line"><bdi>{m.address}</bdi><span className="entry-badge">{states[m.status]}</span></div>
      <small>등록 {date(m.registered)}{m.revoked?' · 회수 '+date(m.revoked):m.version>1?' · 재초대 '+date(m.invited):''}</small>
      {!m.revoked&&m.mail&&<small className={m.mail==='failed'||m.mail==='unknown'?'entry-error':''}>{mailStates[m.mail]}{m.mailAt?' · '+date(m.mailAt):''}</small>}
      {confirm===m?<div className="entry-warn" role="group" aria-label="초대 회수 확인"><b>{m.address} 님의 초대를 회수할까요?</b>
       <p>서버 접근은 즉시 중지하고 기록은 보존해요. 오프라인 기기는 마지막 확인 후 최대 {data.offlineHours}시간까지 이용할 수 있어요.</p>
       <div className="entry-line"><button className="entry-link" disabled={busy} onClick={()=>setConfirm(undefined)}>취소</button><button className="entry-link entry-error" disabled={busy} onClick={()=>void run('revoke',m)}>회수 확정</button></div>
      </div>:m.status==='revoked'?
       release?<MailAction member={m} disabled={disabled} onSend={()=>void run('restore',m)}/>:
       <button className="entry-link" disabled={disabled} onClick={()=>void run('restore',m)}>재초대</button>:
       <div className="entry-line entry-actions">
        {release&&<MailAction member={m} disabled={busy||!!limited} onSend={()=>void run('resend',m)}/>}
        <button className="entry-link entry-error" disabled={busy} onClick={()=>setConfirm(m)}>초대 회수</button>
       </div>}
    </div>)}
   </section>
   <section className="entry-card">
    <div className="entry-line"><h2>배포 현황</h2><span className="entry-badge">{release?'운영 중':report?.paused?'일시 중지':'개방 대기'}</span></div>
    <p>{release?release.app+' · 자료 '+release.content+' · Pre-A1 ~ C2':report?.paused?'점검을 마칠 때까지 지인용 학습을 중지했어요. 기존 기록은 유지돼요.':'개방 전에는 등록된 지인도 학습할 수 없어요.'}</p>
    <small>{report?.candidate&&'후보 '+report.candidate+' · '}마지막 점검 {date(data.checked)}</small>
    <Readiness report={report}/>
   </section>
   {report?.upcoming&&<section className="entry-card" aria-label="다음 배포">
    <div className="entry-line"><h2>다음 배포</h2><span className="entry-badge">시험 중</span></div>
    <p>{report.upcoming.title} · {report.upcoming.candidate}</p>
    <small>{release?'지인은 현재 운영 중인 버전으로 계속 학습할 수 있어요.':'지인용 학습을 닫은 상태에서 수정본을 시험하고 있어요.'}</small>
    <Readiness report={report.upcoming}/>
   </section>}
   <section className="entry-card"><h2>운영 기록</h2>
    {data.events.map((e,n)=><div className="entry-person" key={n}>
     <div><b>{events[e.action]}</b> {e.address??e.detail??''}</div>
     <small>{actor[e.actor]} · {date(e.date)}</small>
    </div>)}
    {!data.events.length&&<p>아직 변경 기록이 없어요.</p>}
   </section>
  </>}
 </div>
}
