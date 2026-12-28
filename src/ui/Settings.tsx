import { useEffect, useLayoutEffect, useRef,useState } from 'react'
import { Bell,Check, ChevronRight,Database, Download, GraduationCap, Headphones, Laptop, Moon, Palette, Sun, Timer, Trash2, Upload, UserRound, Volume2 } from 'lucide-react'
import { useApp, useCourse } from '../app'
import {dateKey, initialProfile,grades,type Profile} from '../domain/model'
import {downloadFile,verify} from '../storage/db'
import {useOffline,refreshOffline,useStandalone} from '../storage/offline'
import {reminderPermission} from '../storage/reminders'
import {mergeBackup} from '../storage/merge'
import {preferredVoice,say,silence,voices} from '../voice'
import {appleMobile,hasMedia,mediaVoice,usesMedia} from '../media/clips'
import {sampleLine} from '../media/lines'
import {Dialog,LinkRow,Toggle} from './primitives'
import {DeviceDetails} from '../beta/Details'
import {betaBuild} from '../beta/edition'
import {Connection,ConflictList} from './Cloud'
import '../styles/settings.css'

function Appearance(){
 const {profile:{prefs},changePrefs}=useApp()
 return <section className="paper pad stack">
  <h2 tabIndex={-1} id="setting-screen"><Palette/>화면</h2>
  <div className="theme-picker">{([['light','라이트',Sun],['dark','다크',Moon],['system','기기 설정',Laptop]] as const).map(([v,label,Icon])=>
   <button key={v} aria-pressed={prefs.theme===v} onClick={()=>changePrefs({theme:v})}><Icon size={21}/>{label}</button>)}</div>
 </section>
}
function Schedule(){
 const {profile:{prefs},changePrefs,notifyStored,setOverlay}=useApp()
 const course=useCourse()
 const shown=course.advanced?'승급 · '+grades[course.grade]:course.manual?
   (course.selected===course.grade?'직접 선택 · ':'시작 · ')+grades[course.grade]:prefs.assessed!==null?grades[course.grade]:'진단 전'
 const [error,setError]=useState('')
 const [permission,setPermission]=useState(reminderPermission)
 const [requesting,setRequesting]=useState(false)
 useEffect(()=>{
  const refresh=()=>{setPermission(reminderPermission());setError('')}
  window.addEventListener('focus',refresh)
  document.addEventListener('visibilitychange',refresh)
  return ()=>{
   window.removeEventListener('focus',refresh)
   document.removeEventListener('visibilitychange',refresh)
  }
 },[])
 const toggle=async(on:boolean)=>{
  setError('')
  if(!on){changePrefs({reminder:''});return}
  if(requesting)return
  setRequesting(true)
  try{
    const current=reminderPermission()
    const access=current==='default'?await Notification.requestPermission():current
    setPermission(access)
    if(access==='default')setError('알림 권한을 허용하면 설정할 수 있어요.')
    if(access!=='granted')return
    if(!prefs.reminder)changePrefs({reminder:'19:00'})
    notifyStored('앱이 열려 있으면 '+(prefs.reminder||'19:00')+'에 알려드릴게요.')
  }catch{setError('알림을 허용할 수 없어요. 브라우저 설정을 확인해 주세요.')}
  finally{setRequesting(false)}
 }
 const blocked=permission==='denied'||permission==='unsupported'
 const note=permission==='unsupported'?'이 브라우저는 기기 알림을 지원하지 않아요.':
  permission==='denied'?'알림이 차단됐어요. 브라우저 설정에서 허용해 주세요.':
  permission==='default'&&prefs.reminder?'이 기기에서도 알림을 받으려면 권한이 필요해요.':
  '앱이 열려 있을 때만 기기 알림을 보내요.'
 return <section className="paper pad stack">
  <h2 tabIndex={-1} id="setting-study"><Timer/>학습</h2>
  <button className="spread pref-row" onClick={()=>setOverlay({type:'goal'})}>하루 학습 목표 <span>{prefs.goal}분<ChevronRight size={16}/></span></button>
  <button className="spread pref-row" onClick={()=>setOverlay({type:'diagnosis'})}>어휘 실력 진단 <span>{shown}<GraduationCap size={19}/></span></button>
  <Toggle label="엄격하게 채점" checked={prefs.strict} note="입력 문제에서 대소문자와 구두점까지 확인해요." onChange={strict=>changePrefs({strict})}/>
  <Toggle label="학습 알림" checked={!!prefs.reminder} disabled={requesting||(!prefs.reminder&&blocked)} note={note} onChange={toggle}/>
  {prefs.reminder&&permission==='default'&&<button className="secondary" disabled={requesting} onClick={()=>toggle(true)}>이 기기에서 알림 허용</button>}
  {prefs.reminder&&<label className="spread"><span className="row"><Bell size={16}/>알림 시간</span><input type="time" aria-label="알림 시간" value={prefs.reminder} onChange={e=>{if(e.target.value)changePrefs({reminder:e.target.value})}}/></label>}
  {error&&<p role="alert" className="danger">{error}</p>}
 </section>
}
function Sound(){
 const {profile:{prefs},changePrefs,online}=useApp()
 const [list,setList]=useState(()=>voices())
 const [preview,setPreview]=useState(false)
 const supported=!!(window.speechSynthesis&&window.SpeechSynthesisUtterance)
 const selected=preferredVoice(list,prefs.voice,online)
 const media=hasMedia(),useClips=usesMedia(prefs.voice)
 const option=useClips?mediaVoice:list.some(v=>v.voiceURI===prefs.voice)?prefs.voice:''
 const voiceLabel=(v:SpeechSynthesisVoice)=>v.name+(v.localService?' · 기기 내장':' · 온라인')
 function sample(){
   setError('')
   if(preview){silence();return}
   setPreview(true)
   void say(sampleLine,prefs,{once:true}).catch(()=>setError('음성을 재생할 수 없어요. 연결 상태와 기기 음성을 확인해 주세요.')).finally(()=>setPreview(false))
 }
 const [error,setError]=useState('')
 useEffect(()=>{
   const update=()=>setList(voices())
   window.speechSynthesis?.addEventListener('voiceschanged',update)
   return ()=>window.speechSynthesis?.removeEventListener('voiceschanged',update)
 },[])
 return <section className="paper pad stack">
   <h2 tabIndex={-1} id="setting-sound"><Headphones/>음성</h2>
   {list.length>1||media?<label>미국식 영어 음성<select value={option} onChange={e=>{
     silence()
     setError('')
     changePrefs({voice:e.target.value})
   }}>
    {media&&<option value={mediaVoice}>Dayling 미디어 음성</option>}
    {!usesMedia('')&&<option value="">기기 추천 음성</option>}
    {list.map(v=><option value={v.voiceURI} key={v.voiceURI} disabled={!online&&!v.localService}>{voiceLabel(v)}</option>)}
   </select></label>:<div className="stack tight"><strong>미국식 영어 음성</strong>
    {list.length===1?<p>{voiceLabel(list[0])}</p>:<small>{!supported?'이 브라우저는 음성 재생을 지원하지 않아요.':'목록을 불러오지 못하면 기기의 기본 설정으로 재생을 시도해요.'}</small>}
   </div>}
   {useClips&&prefs.voice&&prefs.voice!==mediaVoice&&<small role="status">저장한 목소리를 사용할 수 없어 이 기기에서는 미디어 음성으로 재생해요.</small>}
   {useClips?<small>AI로 합성한 음성을 미디어 볼륨으로 재생해요. 영어 단어는 K3로, 미리 듣기는 문장 음성으로 들려요. 개인 단어나 연결이 어려울 때는 기기 음성을 사용해요.</small>:
    list.length>0&&!selected?<small role="status">오프라인에서 사용할 수 있는 미국식 영어 음성이 없어요.</small>:
     selected&&prefs.voice&&selected.voiceURI!==prefs.voice?<small role="status">저장된 음성을 사용할 수 없어 {selected.name} 음성으로 재생해요.</small>:null}
   {media&&appleMobile()&&!useClips&&<small>기기 음성은 무음 모드에서 들리지 않을 수 있어요. 미디어 볼륨을 쓰려면 Dayling 미디어 음성을 선택해 주세요.</small>}
   {selected&&!selected.localService&&<small>온라인 음성은 재생할 텍스트를 기기의 음성 서비스로 전송할 수 있어요.</small>}
   <label>재생 속도 · {prefs.audioRate.toFixed(1)}배<input type="range" value={prefs.audioRate} onChange={e=>changePrefs({audioRate:+e.target.value})} min=".5" max="1.5" step=".1"/></label>
   <div className="spread wrap"><span>반복 재생</span><div className="chips">{[1,2,3,4,5].map(n=><button key={n} aria-pressed={prefs.repeats===n} onClick={()=>changePrefs({repeats:n})}>{n}회</button>)}</div></div>
   <button className="secondary" disabled={!useClips&&(!supported||list.length>0&&!selected)} onClick={sample}><Volume2 size={18}/>{preview?'미리 듣기 중지':'미리 듣기'}</button>
   {error&&<p role="alert" className="danger">{error}</p>}
   <hr/>
   <Toggle label="문제 자동 재생" note="영어가 보이는 문제에서 발음을 들려줘요." checked={prefs.playQuestion} onChange={playQuestion=>changePrefs({playQuestion})}/>
   <Toggle label="정답 자동 재생" checked={prefs.playAnswer} onChange={playAnswer=>changePrefs({playAnswer})}/>
   <Toggle label="영어 → 한국어 → 영어" checked={prefs.bilingual} note="단어장 연속 듣기에 적용돼요." onChange={bilingual=>changePrefs({bilingual})}/>
 </section>
}
function Account(){
 const {profile:{prefs},changePrefs,cloud}=useApp()
 // A slow first sync must not overwrite a name already being typed.
 const [draftName,setName]=useState<string>()
 const name=draftName??prefs.name
 return <section id="account" className="paper pad stack">
  <h2 tabIndex={-1} id="setting-account"><UserRound/>내 정보</h2>
  <form className="stack tight" onSubmit={e=>{e.preventDefault();changePrefs({name:name.trim()});setName(undefined)}}>
   <label>표시 이름<input value={name} maxLength={24} placeholder={betaBuild?'표시 이름':'게스트'} onChange={e=>setName(e.target.value)}/></label>
   {prefs.name!==name.trim()&&<button className="secondary">이름 저장</button>}
  </form>
  {!cloud.account&&<p className="sub">게스트 기록은 이 브라우저의 사이트 데이터를 지우면 사라져요.</p>}
  <ConflictList/>
  <Connection/>
  {betaBuild&&<DeviceDetails/>}
 </section>
}
function OfflineInfo({installed}:{installed:boolean}){
 const data=useOffline()
 const {online,temporary,saveError,flush}=useApp()
 const [saving,setSaving]=useState(false)
 const reopen=async(button:HTMLButtonElement)=>{
   if(saving||temporary||saveError||!online)return
   setSaving(true)
   try{
     await flush()
     // Leaving this section or a late controller change removes the button.
     if(button.isConnected&&navigator.onLine)location.reload()
   }catch{/* The app-wide storage warning keeps backup and retry available. */}
   finally{setSaving(false)}
 }
 const messages={
   development:'개발 중인 화면에서는 인터넷 연결이 필요해요. 설치용 버전에서 오프라인 학습을 준비해요.',
   unsupported:'이 브라우저에서는 오프라인 저장을 지원하지 않아요.',
   preparing:'문제와 해설을 기기에 준비하고 있어요.',
   connecting:temporary?'오프라인 학습을 준비하고 있어요. 임시 학습 기록은 창을 닫으면 사라져요.':
     online?'자료를 저장했어요. 이 창에서 준비가 끝날 때까지 인터넷 연결을 유지해 주세요. 오래 걸리면 아래 버튼으로 다시 열어 주세요.':
     '자료를 저장했지만 이 창에는 아직 연결되지 않았어요. 인터넷 연결을 확인해 주세요.',
   ready:'오프라인 학습 준비 완료',
   incomplete:'학습 자료 '+data.missing+'개가 기기에 없어요.',
   failed:'오프라인 준비를 확인하지 못했어요. 연결 상태와 기기 저장 공간을 확인해 주세요.'
 }
 const retry=data.status==='incomplete'||data.status==='failed'
 return <div className="offline-info stack tight">
   <strong>오프라인 학습</strong>
   <small>{installed?'홈 화면 앱으로 실행 중':'브라우저에서 실행 중'}</small>
   <p role="status">{messages[data.status]}</p>
   {data.status==='connecting'&&!temporary&&<button className="minor" disabled={saving||!online||saveError} onClick={event=>void reopen(event.currentTarget)}>{saving?'저장 중…':'저장하고 다시 열기'}</button>}
   {data.status==='ready'&&<small>학습 자료 약 {((data.bytes??0)/1024/1024).toFixed(1)}MB · 음성은 기기에 따라 인터넷 연결이 필요해요.</small>}
   {data.update&&<small>새 버전이 준비됐어요. 학습을 저장하고 이 앱의 모든 창을 닫았다가 다시 열면 적용돼요.</small>}
   {retry&&<button className="minor" disabled={!online} onClick={()=>void refreshOffline(true)}>{online?'다시 준비하기':'인터넷에 연결한 뒤 다시 시도하세요'}</button>}
 </div>
}
function DataSettings(){
 const installed=useStandalone()
 const {storedProfile:profile,items,importRecords,temporary,replace:replaceStored,notify,setOverlay,go,cloud}=useApp()
 const [busy,setBusy]=useState(false)
 const [pending,setPending]=useState<Profile|null>(null)
 const [merge,setMerge]=useState(cloud.account)
 const [settings,setSettings]=useState(false)
 const [reset,setReset]=useState(false)
 const [error,setError]=useState('')
 const file=useRef<HTMLInputElement>(null)
 const selection=useRef(0)
 const [reading,setReading]=useState(false)
 const [sourceName,setSourceName]=useState('')
 async function load(source:File){
   if(reset||busy)return
   const id=++selection.current
   setSourceName(source.name)
   setReading(true)
   setError('')
   setPending(null)
   setMerge(cloud.account)
   setSettings(false)
   try{
    if(source.size>100*1024*1024)throw new Error('size')
    const text=await source.text()
    if(id!==selection.current)return
    setPending(verify(JSON.parse(text),items))
   }catch{
    if(id===selection.current)setError('올바른 Dayling 백업이 아니거나 지원하지 않는 버전이에요. 현재 기록은 유지했어요.')
   }finally{if(id===selection.current)setReading(false)}
 }
 const backup=()=>downloadFile(JSON.stringify(profile),'Dayling-backup-'+dateKey()+'.json')
 async function replace(value:Profile){
   if(busy)return
   setBusy(true)
   setError('')
   try{
    if(!reset&&merge)await importRecords(p=>mergeBackup(p,value,settings))
    else await replaceStored(value)
   }catch{
    setError('저장하지 못했어요. 저장 공간을 확인하고 다시 시도해 주세요. 기존 기록은 유지했어요.')
    return
   }finally{setBusy(false)}
   setReset(false);setPending(null)
   notify(temporary?'이 창에서만 유지돼요.':reset?'기기 기록을 초기화했어요.':merge?'백업과 현재 기록을 합쳤어요.':'학습 기록을 복원했어요.')
   go('home')
 }
 return <section className="paper pad">
   <h2 tabIndex={-1} id="setting-data"><Database/>기기와 데이터</h2>
   <LinkRow icon={<Download size={20}/>} heading="전체 기록 백업" note="개인 메모와 학습 진도를 포함한 JSON 파일" onClick={backup}/>
   <input type="file" aria-label="백업 파일" ref={file} accept=".json" hidden onChange={e=>{const selected=e.target.files?.[0];if(selected)void load(selected);e.target.value=''}}/>
   <LinkRow icon={<Upload size={20}/>} heading="백업 불러오기" onClick={()=>file.current?.click()}/>
   {reading&&<p role="status" className="sub"><bdi>{sourceName}</bdi> 파일을 확인하고 있어요.</p>}
   {error&&!pending&&!reset&&<p role="alert" className="danger">{error}</p>}
   {!installed&&<LinkRow icon={<Download size={20}/>} heading="앱 설치 안내" onClick={()=>setOverlay({type:'install'})}/>}
   {!cloud.account&&<LinkRow danger icon={<Trash2 size={20}/>} heading="기기 기록 초기화" onClick={()=>{selection.current++;setReading(false);setPending(null);setError('');setReset(true)}}/>}
   {cloud.account&&!betaBuild&&<p className="sub">로그아웃한 뒤 기기에 남아 있는 게스트 기록을 초기화할 수 있어요.</p>}
   <OfflineInfo installed={installed}/>
   <details className="notices"><summary>학습 자료와 오픈소스 안내</summary>
    <p>어휘 수준은 학습용 추정치예요. 확장 어휘의 미국식 발음은 CMUdict 자료에서 간략하게 변환해 발음과 강세가 문맥에 따라 달라질 수 있어요.</p>
    <a href="./licenses/cmudict.txt" target="_blank" rel="noreferrer">CMUdict 이용 조건</a>
    <a href="./licenses/pretendard.txt" target="_blank" rel="noreferrer">Pretendard 이용 조건</a>
    <a href="./licenses/packages.txt" target="_blank" rel="noreferrer">오픈소스 및 글꼴 라이선스</a>
   </details>
   {(pending||reset)&&<Dialog busy={busy} title={reset?'기기 기록을 지울까요?':cloud.account?'백업을 계정에 합칠까요?':'백업을 복원할까요?'} close={()=>{if(!busy){setPending(null);setReset(false)}}}>
    <div className="stack">
     {pending&&<p className="sub">선택한 파일 · <bdi>{sourceName}</bdi></p>}
     {pending&&<strong>풀이 기록 {Object.keys(pending.attempts).length}개 · 저장한 표현 {Object.values(pending.meta).filter(m=>m.saved).length}개</strong>}
     {pending&&!cloud.account&&<Toggle label="현재 학습 기록과 합치기" checked={merge} onChange={setMerge}/>}
     {pending&&merge?<><p>지금까지 푼 문제는 유지하고 같은 풀이 기록은 한 번만 반영해요. 다른 내용의 메모는 사본으로 보관해요.</p>
      {cloud.account&&<div className="info-box"><strong>{cloud.user.email}</strong><p>개인 메모와 저장한 표현, 진행 중인 학습도 포함돼요. 연결되면 이 계정으로 동기화해요.</p></div>}
      <Toggle label="백업의 설정도 가져오기" note="표시 이름, 목표, 진단 결과와 환경 설정이 바뀌어요." checked={settings} onChange={setSettings}/></>:
      <p>{reset?'현재 기기의 게스트 학습 기록, 개인 자료와 설정이 모두 삭제돼요.':'현재 학습 기록, 메모, 설정을 선택한 파일의 내용으로 교체해요.'} 이전 기록이 필요하다면 먼저 백업해 주세요.</p>}
     {error&&<p className="danger" role="alert">{error}</p>}
     <button className="secondary" onClick={backup}>현재 기록 백업</button>
     <div className="actions"><button className="minor" disabled={busy} onClick={()=>{setPending(null);setReset(false)}}>취소</button><button className="primary" disabled={busy} onClick={()=>void replace(pending??initialProfile())}><Check size={17}/>{reset?'초기화':merge?cloud.account?'계정에 합치기':'합치기':'복원하기'}</button></div>
    </div>
   </Dialog>}
 </section>
}
const links=[
 ['account','계정','계정과 동기화'],
 ['study','학습','학습 목표와 알림'],
 ['screen','화면','화면 테마'],
 ['sound','음성','음성 설정'],
 ['data','백업','백업과 기기 데이터']
] as const

function jumpTo(id:string){
 if(!links.some(([name])=>name===id)||document.querySelector('dialog[open]'))return
 const title=document.getElementById('setting-'+id)
 title?.focus({preventScroll:true})
 title?.closest('section')?.scrollIntoView({block:'start'})
}

function SettingsIndex(){
 const {route}=useApp()
 const menu=useRef<HTMLDivElement>(null)
 const [current,setCurrent]=useState<string>('account')
 useLayoutEffect(()=>{
  const index=menu.current!
  const sections=links.map(([key])=>[key,document.getElementById('setting-'+key)!.closest('section')!] as const)
  let frame=0
  function highlight(){
   frame=0
   if(!index.offsetHeight)return
   const nearEnd=window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-2
   const top=index.getBoundingClientRect().bottom+24
   const active=nearEnd?sections.at(-1):sections.findLast(([,section])=>section.getBoundingClientRect().top<=top)
   setCurrent(active?.[0]??'account')
  }
  function queue(){if(!frame)frame=requestAnimationFrame(highlight)}
  const observer=new ResizeObserver(()=>{
   const sticky=getComputedStyle(index).position==='sticky'
   index.parentElement!.style.setProperty('--settings-top',(sticky?index.offsetHeight+10:10)+'px')
   queue()
  })
  observer.observe(index)
  for(const [,section] of sections)observer.observe(section)
  window.addEventListener('scroll',queue,{passive:true})
  window.addEventListener('resize',queue)
  return ()=>{
   observer.disconnect()
   cancelAnimationFrame(frame)
   window.removeEventListener('scroll',queue)
   window.removeEventListener('resize',queue)
  }
 },[])
 useLayoutEffect(()=>{
  if(!route.id)return
  const frame=requestAnimationFrame(()=>jumpTo(route.id))
  return ()=>cancelAnimationFrame(frame)
 },[route.id])
 return <div className="settings-index" role="navigation" aria-label="설정 바로가기" ref={menu}>
  {links.map(([id,text,label])=><a key={id} aria-label={label} href={'#settings/'+id}
    aria-current={current===id?'location':undefined}
    onClick={e=>{if(route.id===id&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();jumpTo(id)}}}>{text}</a>)}
 </div>
}

export function SettingsPage(){
 return <div className="settings-content">
  <SettingsIndex/>
  <div className="settings-layout">
   <div className="stack"><Account/><Schedule/><Appearance/></div>
   <div className="stack"><Sound/><DataSettings/></div>
  </div>
 </div>
}
