import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {ArrowLeft,ChevronLeft,ChevronRight,Pause,Play,RotateCcw,Shuffle} from 'lucide-react'
import {useApp,useStudyTimer} from '../app'
import { type Item } from '../domain/model'
import {shuffle} from '../domain/plan'
import {betaBuild} from '../beta/edition'
import {visibleMeaning} from '../beta/visibility'
import {recordedItem,savedItem} from '../domain/senses'
import {say,silence,voices,SpeechInterrupted,startPlaylist,skipTrack,endPlaylist} from '../voice'
import {usesMedia} from '../media/clips'
import {elapsedByDay} from '../domain/activity'
import {makeList,rememberList,rememberedList,readPosition,rememberPosition,readCardProgress,rememberCardProgress} from '../storage/player'
import {Empty,Listen,Save,Toggle} from './primitives'
export function Cards(){
 const {route,playlist,items,go,profile,changePrefs,setOverlay,tick,cloud,overlay}=useApp()
 const audio=route.page==='player'
 const view=audio?'player':'cards'
 const owner=cloud.user.id
 const [selection,setSelection]=useState(()=>rememberedList(owner,view)??
   (playlist?.owner===owner&&playlist.view===view?playlist:makeList(owner,view,[])))
 const {ids,senses}=selection
 const list=useMemo(()=>ids.map(id=>items.get(id)).filter((i):i is Item=>!!i&&(!betaBuild||visibleMeaning(i,senses?.[i.id])))
   .map(i=>i.senses?recordedItem(savedItem(i,profile.meta[i.id]),senses?.[i.id]):i),[ids,senses,items,profile.meta])
 const [resume]=useState(()=>audio?undefined:readCardProgress(owner,list.map(i=>i.id)))
 const [position,setPosition]=useState(()=>audio?readPosition(owner,list.map(i=>i.id)):resume?.position??0)
 const [flip,setFlip]=useState(resume?.flip??false),[playing,setPlaying]=useState(false)
 const [finished,setFinished]=useState(resume?.finished??false),[ko,setKo]=useState(false)
 const [audioNote,setAudioNote]=useState('')
 const textOnly=useRef(false)
 const playingList=useRef<symbol|undefined>(undefined)
 const [marker,setMarker]=useState([0,0])
 const [review,setReview]=useState<string[]>(resume?.review??[])
 const item=list[position]
 const touch=useRef(0)
 useStudyTimer(!audio&&!finished&&!!item&&!overlay)
 useLayoutEffect(()=>{
  if(!audio&&item&&owner===selection.owner)rememberCardProgress({owner,item:item.id,flip,finished,review})
 },[audio,selection,owner,item?.id,flip,finished,review])
 function togglePlayback(){
  if(!playing){
   playingList.current=startPlaylist(profile.prefs)
   setAudioNote('')
   textOnly.current=false
  }
  setPlaying(!playing)
 }
 function seek(i:number){
  if(i<0||i===position&&!finished)return
  skipTrack(playing?playingList.current:undefined)
  setFlip(false)
  if(audio)rememberPosition(owner,list[i]?.id)
  if(!playing)setAudioNote('')
  if(i>=list.length){setPlaying(false);setFinished(true)}
  else{setFinished(false);setPosition(Math.max(0,i))}
 }
 const active=audio&&playing&&!!item
 useEffect(()=>{
  if(!active)return
  const handle=playingList.current
  return ()=>endPlaylist(handle)
 },[active,owner])
 useEffect(()=>{
   if(!playing||!audio||!item)return
   const handle=playingList.current
   let live=true
   rememberPosition(owner,item.id)
   const elapsed=(ms:number)=>tick(elapsedByDay(ms))
   const interrupted=()=>{
     if(!live)return
     setPlaying(false)
     setAudioNote('재생이 중단됐어요. 재생을 누르면 이 표현부터 다시 들을 수 있어요.')
   }
   let timer:ReturnType<typeof setTimeout>|undefined
   const delay=(n:number)=>new Promise<void>(resolve=>{timer=setTimeout(resolve,n)})
   window.addEventListener('pagehide',interrupted)
   const run=async()=>{
    const prefs=profile.prefs
    const english=()=>say(item.en,prefs,{playlist:handle,ipa:item.ipa,elapsed,chunks:item.chunks?.map(([part])=>part),boundary:(start,length)=>{if(live)setMarker([start,start+length])}})
    setKo(false)
    if(!await english()||!live){interrupted();return}
    setMarker([0,0])
    if(prefs.bilingual&&item.ko){
      setKo(true)
      const showTranslation=()=>delay(Math.min(15000,Math.max(1400,item.ko.length*120)))
      if(!textOnly.current&&(usesMedia(prefs.voice)||voices(true).some(v=>navigator.onLine!==false||v.localService))){
       try{
        if(!await say(item.ko,prefs,{playlist:handle,ko:true,once:true,elapsed})||!live){interrupted();return}
       }catch(error){
        if(!live)return
        if(error instanceof SpeechInterrupted){interrupted();return}
        textOnly.current=true
        setAudioNote('한국어 음성을 재생할 수 없어 번역을 화면에 표시해요.')
        await showTranslation()
       }
      }else await showTranslation()
      if(!live)return
      setKo(false)
      if(!await english()||!live){interrupted();return}
    }
    setMarker([0,0])
    await delay(500)
    if(live)seek(position+1)
   }
   run().catch(error=>{
    if(!live)return
    if(error instanceof SpeechInterrupted){interrupted();return}
    setPlaying(false)
    setAudioNote('영어 음성을 재생하지 못했어요. 기기의 미국식 영어 음성을 확인하고 다시 시도해 주세요.')
   })
   return ()=>{live=false;clearTimeout(timer);window.removeEventListener('pagehide',interrupted);skipTrack(handle);setMarker([0,0]);setKo(false)}
 },[audio,playing,position,item?.id,item?.en,item?.ko,profile.prefs.bilingual,owner,tick])
 useEffect(()=>{
   const handler=(e:KeyboardEvent)=>{
    if(document.querySelector('dialog[open]')||e.target instanceof HTMLInputElement)return
    if(e.key==='ArrowRight')seek(position+1)
    if(e.key==='ArrowLeft')seek(finished?position:position-1)
    if(e.code==='Space'&&!(e.target instanceof HTMLButtonElement)){
      e.preventDefault()
      if(!finished){if(audio)togglePlayback();else setFlip(!flip)}
    }
   }
   window.addEventListener('keydown',handler)
   return ()=>window.removeEventListener('keydown',handler)
 })
 const reset=(newIds:string[])=>{
  const available=new Map(list.map(i=>[i.id,i]))
  const next=makeList(owner,view,newIds.map(id=>available.get(id)).filter((i):i is Item=>!!i))
  setAudioNote('')
  setSelection(next)
  setPosition(0);setFinished(false);setReview([]);setFlip(false)
  rememberList(next,true)
 }
 const exit=()=>{silence();go('words')}
 if(!item)return <div className="center paper"><Empty icon={<RotateCcw/>} title="학습할 표현이 없어요" note="단어장에서 표현을 선택해 주세요."><button onClick={exit} className="secondary">단어장으로</button></Empty></div>
 return <main className="study-shell">
   <header className="study-nav"><button className="icon" aria-label="단어장으로" onClick={exit}><ArrowLeft/></button><strong>{audio?'연속 듣기':'플래시카드'}</strong><div className="progress-track"><span style={{width:((position+1)/list.length*100)+'%'}}/></div>
   <small aria-live="polite">{position+1} / {list.length}</small></header>
   <article className="paper exercise card-exercise">
    {finished?<><h1>마지막 표현까지 마쳤어요!</h1>
      {!!review.length&&<button className="secondary" onClick={()=>reset(review)}>다시 볼 표현 {review.length}개 연습</button>}
      <button className="primary" onClick={()=>reset(ids)}>처음부터 다시</button><button className="minor" onClick={exit}>단어장으로</button></>:
    <>
     <div className="spread">
       <button className="text-action" disabled={playing} onClick={()=>reset(shuffle(ids))}><Shuffle size={17}/> 섞기</button>
       <div className="row">{!playing&&<Listen phrase={item.en} ipa={item.ipa}/>}<Save item={item}/></div>
     </div>
     <button className="flash" disabled={audio&&playing} onClick={()=>audio?setOverlay({type:'detail',item}):setFlip(!flip)} onTouchStart={e=>touch.current=e.touches[0].clientX} onTouchEnd={e=>{const diff=e.changedTouches[0].clientX-touch.current;if(Math.abs(diff)>60)seek(position+(diff>0?-1:1))}}>
      {audio||!flip?<strong lang="en">{item.en.slice(0,marker[0])}<mark>{item.en.slice(marker[0],marker[1])}</mark>{item.en.slice(marker[1])}</strong>:<strong>{item.ko||'뜻 미등록'}</strong>}
      {audio?<p className={ko?'accent':''}>{item.ko}</p>:<small>눌러서 {flip?'영어':'뜻'} 보기</small>}
     </button>
     <div className={audio?'center-row':'deck-controls'}>
      <button className="icon" onClick={()=>seek(position-1)} aria-label="이전 표현" disabled={position===0}><ChevronLeft/></button>
      {audio?<button className="primary" onClick={togglePlayback}>{playing?<><Pause size={19}/>일시 정지</>:<><Play size={19}/>재생</>}</button>:<>
       <button className="minor" onClick={()=>{if(!review.includes(item.id))setReview([...review,item.id]);seek(position+1)}}>다시 볼래요</button>
       <button className="secondary" onClick={()=>{setReview(review.filter(id=>id!==item.id));seek(position+1)}}>알아요</button></>}
      <button className="icon" onClick={()=>seek(position+1)} aria-label="다음 표현"><ChevronRight/></button>
     </div>
     {!audio&&review.includes(item.id)&&<small role="status">다시 볼 표현이에요. ‘알아요’를 누르면 표시가 사라져요.</small>}
     {audio&&audioNote&&<small role="status">{audioNote}</small>}
     {audio?<Toggle label="영어 → 한국어 → 영어" note="한국어 음성이 없으면 번역을 화면에 표시해요. 화면이 잠기면 기기에 따라 재생이 중단될 수 있어요." checked={profile.prefs.bilingual} onChange={bilingual=>{setAudioNote('');textOnly.current=false;changePrefs({bilingual})}}/>:<button className="text-action" onClick={()=>setOverlay({type:'detail',item})}>상세 보기</button>}
    </>}
   </article>
 </main>
}
