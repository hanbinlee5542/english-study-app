import {useState,useSyncExternalStore} from 'react'
import {Copy,Settings2} from 'lucide-react'
import {useApp} from '../app'
import {inSense} from '../domain/senses'
import {runtime} from './runtime'
import {feedbackText} from './feedback'
import type {Item,Task} from '../domain/model'

export function CopyDetails({item,type}:{item:Item,type:Task}){
 const [copied,setCopied]=useState<'ok'|'manual'>()
 const value=feedbackText(runtime().status().version,item,type)
 if(!value)return <small>직접 작성한 자료의 내용은 복사하지 않아요.</small>
 return <div className="stack tight">
  <button type="button" className="minor" onClick={async()=>{
   try{await navigator.clipboard.writeText(value);setCopied('ok')}
   catch{setCopied('manual')}
  }}><Copy size={16}/>오류 정보 복사</button>
  {copied==='ok'&&<small role="status">복사했어요. 카카오톡에서 운영자에게 붙여 넣어 주세요.</small>}
  {copied==='manual'&&<label>아래 내용만 직접 복사해 주세요.<textarea rows={4} readOnly value={value} onFocus={e=>e.currentTarget.select()}/></label>}
 </div>
}
export function DeviceDetails(){
 const {items,active,progress,cloud,flush,saveError}=useApp()
 const app=runtime()
 const current=useSyncExternalStore(app.subscribe,app.status)
 const last=progress.all.at(-1)
 const latest=active.find(s=>s.queue[s.cursor]&&!s.queue[s.cursor].item.startsWith('user-'))
 const row=latest?.queue[latest.cursor]??last
 const entry=row&&items.get(row.item)
 const item=entry&&inSense(entry,row?.sense)
 const date=new Date(current.until).toLocaleString('ko-KR',{dateStyle:'medium',timeStyle:'short'})
 return <div className="stack tight">
  <hr/>
  <strong>Dayling {current.channel==='check'?'시험용':'정식판'} · {current.version.app}
   {current.channel==='check'&&<small> ({current.version.id.slice(0,8)})</small>}
  </strong>
  <small>학습 자료 {current.version.content} · {current.version.scope==='intro'?'Pre-A1 ~ A2':'Pre-A1 ~ C2'}</small>
  <small>{current.ready?'오프라인 학습 준비 완료':'오프라인 저장 확인 필요'} · 미전송 {cloud.pending}건</small>
  <small>오프라인 이용 기한 {date}까지</small>
  {current.issue&&<p role="status" className="danger">{current.issue}</p>}
  {current.update&&<p className="sub">업데이트를 준비했어요. 저장 후 모든 창을 닫았다가 다시 열어 주세요.</p>}
  {!current.connected&&<button className="minor" type="button" onClick={()=>void app.check()}>이용 권한 다시 확인</button>}
  {current.admin&&<button className="secondary" type="button" disabled={saveError||!current.connected} onClick={()=>void flush().then(app.administrator).catch(()=>{})}><Settings2 size={17}/>초대 관리</button>}
  <hr/>
  <strong>카카오톡으로 문제 알리기</strong>
  {item&&row?<><small>{latest?'이어 풀 문항':'최근에 푼 문항'} · {item.id.startsWith('user-')?'개인 자료':item.en}</small>
    <CopyDetails key={row.item+row.type} item={item} type={row.type}/></>:
   <small>문제를 푼 뒤 버전, 등급, 문제 유형과 문항 번호만 복사할 수 있어요.</small>}
 </div>
}
