import { createRoot } from 'react-dom/client'
import { useState, useEffect, type ReactNode } from 'react'
import { House,BookOpen, RotateCcw,Bookmark,ChartNoAxesColumn, Settings, CalendarDays, UserRound, Download, ChevronRight, WifiOff, SlidersHorizontal, GraduationCap, CirclePlay } from 'lucide-react'
import '@fontsource-variable/plus-jakarta-sans/wght.css'
import 'pretendard/dist/web/variable/pretendardvariable.css'
import './styles/base.css'
import './styles/home.css'
import { type Route, Provider,useApp } from './app'
import { guest, readProfile,downloadFile } from './storage/db'
import { initialProfile, fullDate } from './domain/model'
import { Home } from './ui/Home'
import { Dialog,LinkRow } from './ui/primitives'
import { Learn } from './ui/Learn'
import { Study, Results } from './ui/Study'
import { Review, Words, Detail, Cards } from './ui/Library'
import { Stats } from './ui/Stats'
import { SettingsPage, Reminders } from './ui/Settings'
import './styles/pages.css'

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
 const {route,profile,go,setOverlay,time,online}=useApp()
 const standalone=window.matchMedia('(display-mode: standalone)').matches
 return <div className="shell">
  <aside className="rail">
    <Brand/>
    <nav aria-label="주 메뉴">{pages.map(({route:r,name,icon:Icon})=><a href={'#'+r} key={r} aria-current={route.page===r?'page':undefined}>
      <Icon size={22} strokeWidth={route.page===r?2.45:2.05}/><span>{name}</span>
    </a>)}</nav>
    <div className="rail-bottom">
      {!standalone&&<button className="install" onClick={()=>setOverlay({type:'install'})}><Download size={18}/>앱 설치하기</button>}
      <button className="profile" onClick={()=>go('settings','account')}><span className="avatar"><UserRound size={21}/></span><span><strong>{profile.prefs.name||'게스트'}</strong><small>이 기기에 저장 중</small></span><ChevronRight size={16}/></button>
    </div>
  </aside>
  <main className={'main page-'+route.page}>
    <header className="top">
     <Brand/>
     <h1>{titles[route.page]}</h1>
     <div className="tools">{!online&&<span className="offline"><WifiOff size={16}/>오프라인</span>}
      <span className="header-date"><CalendarDays size={17}/>{fullDate(time)}</span>
      <button className="icon settings" onClick={()=>go('settings')} title="설정" aria-label="설정"><Settings size={21}/></button>
     </div>
    </header>
    {children}
  </main>
 </div>
}
interface InstallPrompt extends Event {prompt:()=>Promise<void>}
let installPrompt:InstallPrompt|undefined
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e as InstallPrompt})
window.addEventListener('appinstalled',()=>{installPrompt=undefined})
function Overlay(){
 const {overlay,setOverlay,profile,changePrefs,diagnose,go}=useApp()
 const [goal,setGoal]=useState(String(profile.prefs.goal))
 const close=()=>setOverlay(null)
 if(!overlay)return null
 switch(overlay.type){
 case 'detail':return <Detail item={overlay.item} close={close}/>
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
  <p>14개의 단어를 풀면 답에 따라 난이도가 달라져요. 결과는 추천 학습에 반영되며, 중간에 멈춰도 이전 결과는 유지돼요.</p>
  <LinkRow icon={<GraduationCap/>} heading="진단 시작하기" note="약 3분 · 어휘 영역 참고 등급" onClick={diagnose}/>
  <LinkRow icon={<SlidersHorizontal/>} heading="수준 직접 선택" onClick={()=>{close();go('learn','settings')}}/>
  <LinkRow icon={<CirclePlay/>} heading="나중에 하기" onClick={close}/>
 </Dialog>
 default:return null
 }
}
function App(){
 const {route,message,overlay,saveError,profile}=useApp()
 useEffect(()=>{document.title=titles[route.page]+' · Dayling'},[route.page])
 const pagesMap:Record<Route,ReactNode>={home:<Home/>,learn:<Learn/>,review:<Review/>,words:<Words/>,stats:<Stats/>,settings:<SettingsPage/>,study:<Study/>,result:<Results/>,cards:<Cards/>,player:<Cards/>}
 const content=pagesMap[route.page]
 return <>
 {saveError&&<div className="warning" role="alert">저장하지 못했어요. 저장 공간을 확인해 주세요. <button onClick={()=>downloadFile(JSON.stringify(profile),'dayling.json')}>기록 백업</button></div>}
 {['study','result','cards','player'].includes(route.page)?content:<Shell>{content}</Shell>}
 <Reminders/>
 {overlay&&<Overlay key={overlay.type}/>}
 {message&&<div className="toast" role="status">{message}</div>}
 </>
}
const root=createRoot(document.getElementById('root')!)
readProfile(guest).then(initial=>root.render(<Provider initial={initial}><App/></Provider>)).catch(()=>{
 root.render(<section className="center paper stack"><h2>기기 저장소를 열 수 없어요</h2><p>브라우저의 저장소 설정을 확인하거나 일반 창으로 다시 열어 주세요.</p><button className="primary" onClick={()=>location.reload()}>다시 시도</button><button className="secondary" onClick={()=>root.render(<Provider initial={initialProfile()}><App/></Provider>)}>임시로 학습하기</button></section>)
})
if(import.meta.env.PROD&&'serviceWorker' in navigator){
 window.addEventListener('load',()=>{void navigator.serviceWorker.register('./sw.js').catch(()=>console.warn('오프라인 학습 준비 실패'))})
}
