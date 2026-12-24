import {betaBuild,ceilingNotice,introBuild} from './beta/edition'
import { createRoot } from 'react-dom/client'
import { Component, useState, useEffect, lazy, Suspense,type ReactNode } from 'react'
import { House,BookOpen, RotateCcw,Bookmark,ChartNoAxesColumn, Settings, CalendarDays, UserRound, Download, ChevronRight, WifiOff, SlidersHorizontal, GraduationCap, CirclePlay } from 'lucide-react'
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './styles/base.css'
import './styles/home.css'
// The review record covers the visible forms on each sense, including the home screen.
import './content/forms'
import { type Route, Provider,useApp,useStoredHere } from './app'
import { readLocal,emptyHead,downloadFile } from './storage/db'
import { currentUser, forgetErasedAccount,localAccount,watchStartupAccount } from './storage/cloud'
import {prepareLessons,type MissingContent} from './content/startup'
import { MergeNotice } from './ui/Cloud'
import { initialProfile, fullDate, grades } from './domain/model'
import { Home } from './ui/Home'
import { Dialog,LinkRow } from './ui/primitives'
import {Reminders} from './ui/Reminders'
import {useBarHeight} from './ui/barHeight'
import {canReloadLocally,prepareOffline,refreshOffline,useRecoveryStatus,useOffline,useStandalone} from './storage/offline'
import './styles/pages.css'
import './styles/library.css'
import './styles/study.css'

const SettingsPage=lazy(()=>import('./ui/Settings').then(m=>({default:m.SettingsPage})))
const Learn=lazy(()=>import('./ui/Learn').then(m=>({default:m.Learn})))
const Study=lazy(()=>import('./ui/Study').then(m=>({default:m.Study})))
const Results=lazy(()=>import('./ui/Study').then(m=>({default:m.Results})))
const Review=lazy(()=>import('./ui/Review').then(m=>({default:m.Review})))
const Words=lazy(()=>import('./ui/Library').then(m=>({default:m.Words})))
const MoveBookmark=lazy(()=>import('./ui/BookmarkFolder').then(m=>({default:m.MoveBookmark})))
const Detail=lazy(()=>import('./ui/Library').then(m=>({default:m.Detail})))
const Cards=lazy(()=>import('./ui/Cards').then(m=>({default:m.Cards})))
const Stats=lazy(()=>import('./ui/Stats').then(m=>({default:m.Stats})))

const pages = [
 {route:'home',name:'홈',icon:House},{route:'learn',name:'학습',icon:BookOpen},
 {route:'review',name:'복습',icon:RotateCcw},{route:'words',name:'단어장',icon:Bookmark},
 {route:'stats',name:'통계',icon:ChartNoAxesColumn}
] as const
const titles:Record<Route,string>={home:'오늘의 학습',learn:'학습',review:'복습',words:'단어장',stats:'학습 통계',settings:'설정',cards:'플래시카드',player:'연속 듣기',study:'학습 중',result:'학습 결과'}
function Brand(){
 return <a className="brand" href="#home"><img src="./mark.svg" alt="" width={36} height={36}/>Dayling</a>
}
function Shell({children}:{children:ReactNode}){
 const {route,view,profile,go,setOverlay,time,online,cloud,temporary,saveError,active,progress}=useApp()
 const review=route.page==='review'?route.id:view.review
 const navigation=useBarHeight<HTMLElement>('--rail-height')
 const firstVisit=route.page==='home'&&profile.prefs.assessed===null&&profile.prefs.config.grade===null&&!active.length&&!progress.all.length
 const standalone=useStandalone()
 return <div className="shell">
  <aside className="rail" ref={navigation}>
    <Brand/>
    <nav aria-label="주 메뉴">{pages.map(({route:r,name,icon:Icon})=><a href={'#'+r+(r==='review'&&review?'/'+review:'')} key={r} aria-current={route.page===r?'page':undefined}>
      <Icon size={22} strokeWidth={route.page===r?2.45:2.05}/><span>{name}</span>
    </a>)}</nav>
    <div className="rail-bottom">
      {!standalone&&<button className="install" onClick={()=>setOverlay({type:'install'})}><Download size={18}/>앱 설치하기</button>}
      <button className="profile" onClick={()=>go('settings','account')}><span className="avatar"><UserRound size={21}/></span><span><strong>{profile.prefs.name||cloud.user.email||'게스트'}</strong><small>{temporary?'임시 학습':saveError?'기기 저장 확인 필요':cloud.account?cloud.pending||cloud.error?'동기화 대기':'계정 연결됨':'이 기기에 저장 중'}</small></span><ChevronRight size={16}/></button>
    </div>
  </aside>
  <main className={'main page-'+route.page}>
    <header className="top">
     <Brand/>
     {firstVisit?<div className="welcome-title">
      <h1>{titles[route.page]}</h1>
      <button className="text-action accent" aria-haspopup="dialog" onClick={()=>setOverlay({type:'diagnosis'})}><GraduationCap size={18}/>실력 진단</button>
     </div>:<h1>{titles[route.page]}</h1>}
     <div className="tools">{!online&&<span className="offline"><WifiOff size={16}/>오프라인</span>}
      <span className="header-date"><CalendarDays size={17}/>{fullDate(time)}</span>
      <button className="icon settings" onClick={()=>go('settings')} title="설정" aria-label="설정"><Settings size={21}/></button>
     </div>
    </header>
    {route.page==='home'&&(!online||cloud.account&&cloud.error)&&<Availability/>}
    {children}
  </main>
 </div>
}
function Availability(){
 const {online,temporary,saveError,cloud,go}=useApp()
 const pack=useOffline()
 const queued=cloud.account&&!temporary&&!saveError&&(!!cloud.pending||!!cloud.error)
 const stored=useStoredHere(queued)
 const ready=pack.status==='ready'
 const checking=pack.status==='preparing'
 const local=ready?'저장된 문제로 학습할 수 있어요.':checking?'학습 자료를 확인하고 있어요.':
  pack.status==='incomplete'?'일부 자료는 다시 내려받아야 해요.':'다시 열려면 인터넷 연결이 필요해요.'
 const action=!online&&!ready&&!checking
 return <div className="connection-note">
  <div role="status">
   {!online&&<p>{local}</p>}
   {queued&&<p>{stored?'기기에 저장됨':'기기 저장 확인 중'} · {cloud.pending?'동기화 대기 '+cloud.pending+'건':'동기화 보류'}</p>}
  </div>
  {(action||queued)&&<button className="text-action accent" onClick={()=>go('settings',action?'data':'account')}>{action?'자료 확인':'동기화 확인'}</button>}
 </div>
}
interface InstallPrompt extends Event {prompt:()=>Promise<void>}
let installPrompt:InstallPrompt|undefined
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e as InstallPrompt})
window.addEventListener('appinstalled',()=>{installPrompt=undefined})
function Overlay(){
 const {overlay,setOverlay,profile,changePrefs,diagnose,go,active}=useApp()
 const assessment=active.find(s=>s.mode==='test')
 const manual=profile.prefs.config.grade
 const [goal,setGoal]=useState(String(profile.prefs.goal))
 const close=()=>setOverlay(null)
 if(!overlay)return null
 switch(overlay.type){
 case 'move':return <MoveBookmark item={overlay.item} close={close}/>
 case 'detail':return <Detail item={overlay.item} usage={overlay.usage} close={close}/>
 case 'goal':return <Dialog title="하루 학습 목표" close={close}>
  <form className="stack" onSubmit={e=>{e.preventDefault();changePrefs({goal:Number(goal)});close()}}>
   <p>매일 꾸준히 공부할 시간을 정해 보세요.</p>
   <div className="chips">{[10,20,30,60].map(n=><button type="button" key={n} aria-pressed={goal===String(n)} onClick={()=>setGoal(String(n))}>{n}분</button>)}</div>
   <label>직접 입력 (분)<input type="number" inputMode="numeric" min="1" max="720" required value={goal} onChange={e=>setGoal(e.target.value)}/></label>
   <button className="primary">저장하기</button>
  </form></Dialog>
 case 'install':return <Dialog title="Dayling 앱 설치" close={close}>
  <div className="stack">
   <p>홈 화면에 추가하면 브라우저를 열지 않고 바로 학습할 수 있어요.</p>
   {installPrompt?<button className="primary" onClick={()=>{void installPrompt?.prompt();installPrompt=undefined;close()}}>앱 설치하기</button>:
   <><p><strong>iPhone · iPad</strong><br/>Safari에서 공유 버튼을 누르고 ‘홈 화면에 추가’를 선택하세요.</p>
   <p><strong>Android · PC</strong><br/>Chrome 또는 Edge의 주소창이나 메뉴에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택하세요.</p></>}
   <p className="sub">설치 메뉴가 보이지 않는 환경에서도 웹으로 학습할 수 있어요.</p>
  </div></Dialog>
 case 'diagnosis':return <Dialog title="어휘 실력 확인" close={close}>
  <p>단어 14문제를 풀면서 답에 따라 다음 문제의 난이도가 달라져요. {introBuild?ceilingNotice:betaBuild?'검증된 어휘만 포함해요.':'여러 등급의 검토 중인 어휘도 포함해요.'} 모두 풀면 어휘 수준을 추정해 드려요.</p>
  <p className="sub">{manual!==null?'직접 선택한 '+grades[manual]+' 수준은 진단 후에도 유지돼요.':profile.prefs.assessed!==null?'다시 진단하는 동안에는 기존 '+grades[profile.prefs.assessed]+' 결과가 유지돼요.':'진단을 건너뛰고 바로 학습해도 돼요.'}</p>
  {assessment?<LinkRow icon={<GraduationCap/>} heading="진단 이어서 하기" note={assessment.total+'문제 중 '+assessment.cursor+'문제 완료'} onClick={()=>go('study',assessment.id)}/>:
   <LinkRow icon={<GraduationCap/>} heading="진단 시작하기" note="약 3분 · 어휘 영역 참고 등급" onClick={diagnose}/>}
  <LinkRow icon={<SlidersHorizontal/>} heading="수준 직접 선택" onClick={()=>{close();go('learn','settings')}}/>
  <LinkRow icon={<CirclePlay/>} heading="나중에 하기" onClick={close}/>
 </Dialog>
 default:return null
 }
}
const offlineProblem='저장된 화면을 확인하지 못했어요. 인터넷에 연결한 뒤 다시 열어 주세요.'
function PageRecovery(){
 const {online,temporary,saveError,go,storedProfile:profile,flush,route}=useApp()
 const [loading,setLoading]=useState(false)
 const [local,unavailable]=useRecoveryStatus(!online&&!temporary)
 const canRetry=(online||local==='ready')&&!saveError&&!temporary
 const retry=async()=>{
  if(loading||!canRetry)return
  setLoading(true)
  try{
   await flush()
   if(navigator.onLine)await refreshOffline(true)
   else if(!await canReloadLocally()){
    unavailable()
    setLoading(false)
    return
   }
   location.reload()
  }catch{setLoading(false)}
 }
 return <section className="center paper stack" role="alert">
  <h2>화면을 열 수 없어요</h2>
  {!temporary&&<p className="recovery-notice" data-reserve={offlineProblem}><span>{online?'필요한 자료를 다시 받아 화면을 열어 보세요.':
    local==='checking'?'기기에 저장된 화면을 확인하고 있어요.':
    local==='ready'?'저장된 화면을 다시 열 수 있어요.':
    offlineProblem}</span></p>}
  {temporary&&<p>임시 학습은 창을 닫거나 새로고침하면 사라져요. 기록을 먼저 백업해 주세요.</p>}
  {!temporary&&<button className={canRetry?'primary':'secondary'} disabled={!canRetry||loading} onClick={()=>void retry()}>{loading?'다시 준비 중…':'화면 다시 열기'}</button>}
  {route.page!=='home'&&<button className={canRetry?'secondary':'primary'} onClick={()=>go('home')}>홈으로 돌아가기</button>}
  <button className="minor" onClick={()=>downloadFile(JSON.stringify(profile),'Dayling-recovery.json')}>전체 기록 백업</button>
 </section>
}
class PageBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?<PageRecovery/>:this.props.children}
}
function App(){
 const {route,view,message,overlay,saveError,storedProfile:profile,go,retrySave,flush,temporary,cloud}=useApp()
 useEffect(()=>{document.title=titles[route.page]+' · Dayling'},[route.page])
 if(betaBuild&&!cloud.error&&!Object.keys(profile.sessions).length&&navigator.onLine&&globalThis.daylingAccess?.status().connected&&
   (!cloud.initialized||(!cloud.at&&cloud.busy)))return <div className="center" role="status">계정의 학습 기록을 확인하고 있어요.</div>
 const pagesMap:Record<Route,ReactNode>={home:<Home/>,learn:<Learn/>,review:<Review/>,words:<Words key={route.id}/>,stats:<Stats/>,settings:<SettingsPage/>,study:<Study/>,result:<Results/>,cards:<Cards key="cards"/>,player:<Cards key="player"/>}
 const content=pagesMap[route.page]
 return <>
 {cloud.recovery.status==='checking'&&<div className="warning" role="status">로그인 확인이 늦어져 게스트로 열었어요. 지금 공부한 기록은 게스트에 따로 저장돼요.</div>}
 {cloud.recovery.status==='ready'&&<div className="warning" role="status">로그인을 확인했어요. 지금 학습은 게스트로 이어갈 수 있어요. <button disabled={saveError} onClick={cloud.recovery.resume}>계정으로 돌아가기</button></div>}
 {cloud.recovery.status==='expired'&&<div className="warning" role="status">다시 로그인하면 계정 기록을 볼 수 있어요. <button onClick={()=>go('settings','account')}>계정 설정</button></div>}
 {!!missingContent.length&&<div className="warning" role="status">{missingContent.join(', ')} 자료{skipped?' 없이 시작했어요.':'를 받지 못했어요.'} 다시 시도하면 저장 후 새로고침해요. <button disabled={temporary||saveError} onClick={()=>void flush().then(()=>location.reload()).catch(()=>{})}>다시 시도</button></div>}
 {route.page!=='settings'&&!saveError&&!!Object.keys(profile.conflicts).length&&<div className="warning" role="status">서로 다르게 편집한 기록을 보관했어요. <button onClick={()=>go('settings','account')}>사본 비교</button></div>}
 {saveError&&<div className="warning" role="alert">기기에 저장하지 못했어요. 나가기 전에 저장 공간을 확보하거나 백업해 주세요. <button onClick={()=>void retrySave().catch(()=>{})}>다시 저장</button> <button onClick={()=>downloadFile(JSON.stringify(profile),'dayling.json')}>기록 백업</button></div>}
 <PageBoundary key={route.page+'-'+view.generation}>
 <Suspense fallback={<div className="center" role="status">학습 자료를 준비하고 있어요.</div>}>
 {['study','result','cards','player'].includes(route.page)?content:<Shell>{content}</Shell>}
 </Suspense>
 <Suspense fallback={null}>{overlay&&<Overlay key={overlay.type}/>}</Suspense>
 </PageBoundary>
 <Reminders/>
 <MergeNotice/>
 {message&&!saveError&&<div className="toast" role="status">{message}</div>}
 </>
}
const root=createRoot(document.getElementById('root')!)
let missingContent:MissingContent[]=[]
let skipped=false

async function startApp() {
  const loading=document.getElementById('startup')!
  const status=loading.querySelector<HTMLElement>('[role=status]')!
  const action=loading.querySelector('button')!
  const controller=new AbortController()
  let ready=false
  const slow=window.setTimeout(()=>{
    action.hidden=false
    if (ready) {
      status.textContent='기기에 저장된 학습 기록을 여는 중이에요.'
      action.textContent='다시 열기'
      action.onclick=()=>location.reload()
    } else {
      status.textContent='자료를 받는 데 시간이 걸리고 있어요.'
      action.onclick=()=>{
        action.hidden=true
        skipped=true
        controller.abort()
      }
    }
  },4000)

  const materials=prepareLessons(controller.signal).then(missing=>{
    ready=true
    missingContent=missing
    if (!action.hidden||skipped) {
      status.textContent='기기에 저장된 학습 기록을 여는 중이에요.'
      action.hidden=false
      action.textContent='다시 열기'
      action.onclick=()=>location.reload()
    }
  })
  let changed=false
  const stop=watchStartupAccount(()=>{changed=true})
  const openProfile=async()=>{
    const user=await currentUser()
    const initial=await readLocal(user.id)
    if(initial.erased&&user.id!==localAccount.id){
      if(betaBuild)throw Error('이 계정은 삭제되었어요.')
      forgetErasedAccount(user.id)
      return {user:localAccount,initial:await readLocal(localAccount.id)}
    }
    return {user,initial}
  }
  const [snapshot,library]=await Promise.allSettled([openProfile(),materials])
  let data=snapshot
  // Discard snapshots captured under the previous account before React can paint.
  while(changed){
    changed=false
    const [updated]=await Promise.allSettled([openProfile()])
    data=updated
  }
  stop()
  clearTimeout(slow)
  if(library.status==='rejected')missingContent=['확장 어휘','문장 연습']
  if(data.status==='fulfilled'){
    const {user,initial}=data.value
    root.render(<Provider initial={initial} user={user}><App/></Provider>)
  } else {
    if(betaBuild){
     root.render(<section className="center paper stack"><h2>계정 기록을 열 수 없어요</h2><p>기기의 저장 공간과 계정 상태를 확인한 뒤 다시 시도해 주세요.</p><button className="primary" onClick={()=>location.reload()}>다시 시도</button><button className="secondary" onClick={()=>void globalThis.daylingAccess?.logout()}>로그아웃</button></section>)
     return
    }
    root.render(<section className="center paper stack"><h2>기기 저장소를 열 수 없어요</h2><p>브라우저의 저장소 설정을 확인하거나 일반 창으로 다시 열어 주세요. 임시 학습은 새로고침하면 기록이 사라져요.</p><button className="primary" onClick={()=>location.reload()}>다시 시도</button><button className="secondary" onClick={()=>root.render(<Provider temporary initial={{...emptyHead,profile:initialProfile()}}><App/></Provider>)}>임시로 학습하기</button></section>)
  }
  prepareOffline()
}
void startApp()
