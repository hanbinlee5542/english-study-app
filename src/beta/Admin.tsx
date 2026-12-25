import {useEffect,useState} from 'react'
import {ArrowRight,Copy,RefreshCcw,UserPlus} from 'lucide-react'
import {client} from './access'
import type {Release} from './release'

const states={closed:'개방 대기',waiting:'첫 로그인 대기',active:'이용 중',revoked:'회수됨'}
const errors={invalid:'이메일을 확인해 주세요.',duplicate:'이미 등록한 주소예요. 회수한 주소는 목록에서 재초대해 주세요.',stale:'상태가 바뀌었어요. 새로고침 후 다시 확인해 주세요.',capacity:'등록 한도에 도달했어요.',limited:'무료 한도를 확인할 때까지 새 초대를 중지해요.'}
const events={enroll:'등록',restore:'재초대',revoke:'회수',erase:'탈퇴',trial:'시험판',publish:'배포',rollback:'되돌리기',pause:'일시 중지',capacity:'인원 변경'}
type Member={address:string,registered:string,invited:string,revoked?:string,status:keyof typeof states,version:number}
type ReadinessReport={grades?:{name:string,total:number,complete:number,changed:number}[],blocks?:string[],candidate?:string}
type Report={
 release:Release|null,checked:string,maxFriends:number,offlineHours:number,mailLimit:number,reserved:number,failed:number
 members:Member[]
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

export function Admin(){
 const [data,setData]=useState<Report>()
 const [busy,setBusy]=useState(false)
 const [filter,setFilter]=useState('')
 const [search,setSearch]=useState('')
 const [note,setNote]=useState('')
 const [email,setEmail]=useState('')
 const [confirm,setConfirm]=useState<Member>()
 const [manual,setManual]=useState('')
 async function run(op:'list'|'enroll'|'restore'|'revoke'='list',member?:Member){
  if(busy)return
  setBusy(true)
  setNote('')
  try{
   const response=await client.rpc('dayling_invites',{
    op,inbox:member?.address??(op==='enroll'?email.trim().toLowerCase():''),expected_generation:member?.version??null
   }).abortSignal(AbortSignal.timeout(15000))
   if(response.error||!response.data)throw Error()
   const value=response.data
   if(value.error){setNote(errors[value.error as keyof typeof errors]??errors.stale);setConfirm(undefined);return}
   setData(value)
   setManual('')
   setConfirm(undefined)
   if(op!=='list')setNote(op==='enroll'?'등록했어요. 메일은 자동으로 발송되지 않아요.':op==='restore'?'재초대했어요. 새 인증번호로 로그인할 수 있어요.':'회수했어요. 계정과 학습 기록은 보존해요.')
   if(op==='enroll'){setEmail('');setFilter('');setSearch('')}
  }catch{setNote('결과를 확인하지 못했어요. 연결 후 새로고침으로 상태를 먼저 확인해 주세요.')}
  finally{setBusy(false)}
 }
 useEffect(()=>{void run()},[])
 useEffect(()=>{
  if(!note)return
  const timer=setTimeout(()=>setNote(''),6000)
  return ()=>clearTimeout(timer)
 },[note])
 const report=data?.report
 const release=data?.release
 const assigned=data?.members.filter(m=>m.status!=='revoked')??[]
 const list=data?.members.filter(m=>(!filter||filter===m.status)&&m.address.includes(search.trim().toLowerCase()))??[]
 const disabled=busy||!!report?.quotaBlocked||!!data&&data.reserved>=data.mailLimit
 const invite=async()=>{
  if(!release)return
  const message='Dayling 영어 학습 베타에 초대했어요. '+location.origin+'/ 에서 초대받은 이메일로 인증하면 '+
   (release.scope==='intro'?'입문부터 A2까지 공부할 수 있어요. B1~C2는 다음 업데이트에서 함께 열려요.':'입문부터 C2까지 공부할 수 있어요.')+
   ' 문제가 있으면 앱 버전과 문항 번호를 카톡으로 알려 주세요.'
  try{await navigator.clipboard.writeText(message);setNote('안내를 복사했어요. 등록한 분에게 직접 공유해 주세요.')}
  catch{setManual(message)}
 }
 return <div className="entry-grid">
  <div className="entry-line"><h1>베타 관리</h1><button className="entry-link" disabled={busy} onClick={()=>void run()}><RefreshCcw size={15}/>새로고침</button></div>
  {!data&&<div role="status" className="entry-notice">{busy?'서버에서 확인 중이에요.':note}</div>}
  {data&&<>
   <section className="entry-card">
    <div className="entry-line"><h2>배포 현황</h2><span className="entry-badge">{release?'운영 중':report?.paused?'일시 중지':'개방 대기'}</span></div>
    <p>{release?release.app+' · 자료 '+release.content+' · '+(release.scope==='intro'?'Pre-A1 ~ A2':'Pre-A1 ~ C2'):report?.paused?'점검을 마칠 때까지 지인용 학습을 중지했어요. 기존 기록은 유지돼요.':'개방 전에는 등록된 지인도 학습할 수 없어요.'}</p>
    <small>{report?.candidate&&'후보 '+report.candidate+' · '}마지막 점검 {date(data.checked)}</small>
    <Readiness report={report}/>
    {release&&<a className="entry-link" href="/" onClick={e=>{e.preventDefault();history.replaceState(null,'','/');location.reload()}}>학습 화면 열기<ArrowRight size={16}/></a>}
   </section>
   {report?.upcoming&&<section className="entry-card" aria-label="다음 배포">
    <div className="entry-line"><h2>다음 배포</h2><span className="entry-badge">시험 중</span></div>
    <p>{report.upcoming.title} · {report.upcoming.candidate}</p>
    <small>{release?'지인은 현재 운영 중인 버전으로 계속 학습할 수 있어요.':'지인용 학습을 닫은 상태에서 수정본을 시험하고 있어요.'}</small>
    <Readiness report={report.upcoming}/>
   </section>}
   <section className="entry-card">
    <div className="entry-line"><h2>초대 관리</h2><span className="entry-badge">등록 {assigned.length} / {data.maxFriends} · 이용 중 {assigned.filter(m=>m.status==='active').length}</span></div>
    <p>최근 24시간 메일 요청 {data.reserved} / {data.mailLimit}건 · 실패 {data.failed}건</p>
    <form className="entry-add" onSubmit={e=>{e.preventDefault();void run('enroll')}}>
     <label>초대할 이메일<input type="email" required disabled={disabled} value={email} autoComplete="off" maxLength={254} placeholder="name@example.com" onChange={e=>setEmail(e.target.value)}/></label>
     <button className="entry-primary" type="submit" disabled={disabled}><UserPlus size={17}/>등록</button>
    </form>
    <div role="status" className="entry-notice">{busy?'서버에서 확인 중이에요.':note}</div>
    {disabled&&!busy&&<p className="entry-error">현재 새 초대와 재초대를 보류하고 있어요. 무료 한도를 확인해 주세요.</p>}
    <button type="button" disabled={busy||!release||!assigned.length} className="entry-link" onClick={()=>void invite()}><Copy size={16}/>초대 안내 복사</button>
    {!release&&<small>개방 후에 안내를 복사할 수 있어요.</small>}
    {manual&&<textarea aria-label="지인에게 공유할 안내" rows={5} readOnly value={manual} onFocus={e=>e.currentTarget.select()}/>}
    <div className="entry-filter">
     <input type="search" aria-label="초대 이메일 검색" placeholder="이메일 검색" value={search} onChange={e=>setSearch(e.target.value)}/>
     <select aria-label="초대 상태" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">전체 상태</option>{Object.entries(states).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select>
    </div>
    {list.length===0&&<p className="entry-empty">{data.members.length?'조건에 맞는 주소가 없어요.':'아직 등록한 지인이 없어요.'}</p>}
    {list.map(m=><div className="entry-person" key={m.address}>
      <div className="entry-line"><bdi>{m.address}</bdi><small>{states[m.status]}</small></div>
      <small>등록 {date(m.registered)}{m.revoked?' · 회수 '+date(m.revoked):m.version>1?' · 재초대 '+date(m.invited):''}</small>
      {confirm===m?<div className="entry-warn" role="group" aria-label="초대 회수 확인"><b>{m.address} 님의 초대를 회수할까요?</b>
       <p>서버 접근은 즉시 중지하고 기록은 보존해요. 오프라인 기기는 마지막 확인 후 최대 {data.offlineHours}시간까지 이용할 수 있어요.</p>
       <div className="entry-line"><button className="entry-link" disabled={busy} onClick={()=>setConfirm(undefined)}>취소</button><button className="entry-link entry-error" disabled={busy} onClick={()=>void run('revoke',m)}>회수 확정</button></div>
      </div>:m.status==='revoked'?<button className="entry-link" disabled={disabled} onClick={()=>void run('restore',m)}>재초대</button>:
       <button className="entry-link entry-error" disabled={busy} onClick={()=>setConfirm(m)}>초대 회수</button>}
    </div>)}
   </section>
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
