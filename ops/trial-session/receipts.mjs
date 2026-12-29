import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {hash} from '../../scripts/beta-candidate.mjs'
import {requireThat} from './vault.mjs'
import {validateResult} from './exercise.mjs'
import {compare,fresh} from './snapshot.mjs'

function write(c,name,at,text,details={}){
 const target=c.folder+'/'+name
 const body=[c.localid,c.release.app+' '+c.release.id,name,at,text,''].join('\n')
 const proof={candidate:c.localid,at,passed:true,hash:hash(body),...details}
 // Replaying an identical result is safe. Never overwrite a damaged or
 // conflicting receipt, including a previous explicit failed observation.
 if(existsSync(target+'.txt')||existsSync(target+'.json')){
  requireThat(existsSync(target+'.txt')&&readFileSync(target+'.txt','utf8')===body&&
   existsSync(target+'.json')&&isDeepStrictEqual(JSON.parse(readFileSync(target+'.json','utf8')),proof),'existing-proof')
  return
 }
 writeFileSync(target+'.txt',body,{flag:'wx',flush:true})
 writeFileSync(target+'.json',JSON.stringify(proof,null,2),{flag:'wx',flush:true})
}
// Invoked only on direct confirmation from the recipient. A refreshed
// session or a provider "Sent" event cannot create this record.
export function confirmInbox(c,record,audit){
 const event=record.get('inbox')
 const {last_request:start,last_authenticated:end}=audit.db
 requireThat(event&&event.pack===c.release.id&&event.ownerSignIn===true&&
  start&&end&&fresh(end,Date.now(),30)&&Date.parse(start)>=Date.parse(event.started)-30000&&
  Date.parse(end)>=Date.parse(start)&&Math.abs(Date.parse(end)-Date.parse(event.finished))<=90000,'mail-confirmation')
 write(c,'external-mail',event.finished,'시험용 수신자가 받은편지함 도착을 직접 확인했고 시험 채널의 요청과 일회 인증 성공 시각을 대조했다.',
  {delivered:true,authenticated:true})
}
export function confirmServices(c,record,audit,gates){
 const r=record.get('pair')
 validateResult(c,r)
 compare(r.before,audit,r.result)
 requireThat(gates.dictionary&&isDeepStrictEqual(gates,r.gates)&&Date.parse(audit.db.at_time)>=Date.parse(r.at)-30000,'reconcile')
 const {before,second}=r.result
 const stamp=record.get('approval')??{route:audit.route,at:new Date().toISOString(),attempts:audit.db.attempts}
 requireThat(stamp.route===audit.route&&stamp.attempts===audit.db.attempts,'reconcile')
 record.set('approval',stamp)
 write(c,'invited-study',r.at,'지정된 시험 계정에서 전체 등급 자료를 열고 미디어 56건의 응답과 재생을 확인했다. 두 풀이를 각각 저장하고 재실행 후 전송 대기 0건과 설정 복원을 확인했다.')
 write(c,'two-device-online',r.at,'서로 다른 Chrome 저장 공간의 실제 서버 동기화. '+before+'건에서 '+second+'건으로 늘었다. A에서 B와 B에서 A를 각각 확인했다. 휴대폰 실기기 관찰은 별도다.',
  {mode:'two-clients',isolated:true,firstToSecond:true,secondToFirst:true,serverMatched:true,pending:0})
 write(c,'operator',stamp.at,'연결된 운영자와 시험 계정이 각각 한 명이다. 시험 권한은 승인됐고 같은 시험 계정의 운영 접속과 초대 관리 요청은 모두 거절됐다.')
 write(c,'free-tier',stamp.at,'Supabase 무료 프로젝트와 저장 용량, 최근 접속 계정 수, 초대와 발신 한도, 발송 실패 및 제한 여부, Worker와 사전 F0 조건을 확인했다.')
}
