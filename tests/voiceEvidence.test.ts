import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {expect,it} from 'vitest'
import {voiceEvidence} from '../scripts/voice-evidence'
import {koreanRates} from '../scripts/korean-speech'
import {renderKey,spokenKey} from '../scripts/voice-text'
import {headerBytes,packTrack,tracksPerFile} from '../src/media/pack'

const clip=readFileSync('src/media/preview.mp3')
it('V01 speaks clock hours, dates, floors and prices with their own counters',()=>{
 expect(spokenKey('ko:7시에 일어나요.')).toBe('ko:일곱 시에 일어나요.')
 expect(spokenKey('ko:8시부터 10시까지 2시간')).toBe('ko:여덟 시부터 열 시까지 2시간')
 expect(spokenKey('ko:6월과 10월에 4번 승강장')).toBe('ko:유월과 시월에 사번 승강장')
 expect(spokenKey('ko:5층 2인실에서 20분')).toBe('ko:오층 이인실에서 이십분')
 expect(spokenKey('ko:1kg당 25센트')).toBe('ko:한 킬로그램당 이십오센트')
 expect(spokenKey('ko:2026년 1.5kg 0123번')).toBe('ko:2026년 1.5kg 0123번')
 expect(spokenKey("en:It's 3:00 now.")).toBe("en:It's three o'clock now.")
 expect(spokenKey('en:December 31.')).toBe('en:December thirty-first.')
 expect(spokenKey('en:24-hour')).toBe('en:twenty-four-hour')
 expect(spokenKey('en:100-meter')).toBe('en:one-hundred-meter')
 expect(spokenKey('ipa:liːd')).toBe('ipa:liːd')
})
it('V01 rebuilds final affricates and weak compound endings independently of the lookup text',()=>{
 expect(renderKey('ipa:dʒʌdʒ')).toBe('ipa2:dʒʌdʒ')
 expect(renderKey('ipa:tʃeɪndʒ')).toBe('ipa2:tʃeɪndʒ')
 expect(renderKey('ipa:dʒɑb')).toBe('ipa:dʒɑb')
 expect(renderKey('ipa:ˈlɔjɚ')).toBe('ipa3:ˈlɔɪɚ')
 expect(renderKey('ipa:əˈneɪbəl')).toBe('ipa:ˌʌnˈeɪbəl')
 expect(renderKey('ipa:tʃuz')).toBe('ipa3:t͡ʃuz')
 expect(renderKey('ipa:ʃip')).toBe('ipa3:ʃip')
 expect(renderKey('ipa:ʃɪp')).toBe('ipa:ʃɪp')
 expect(renderKey('ipa:ˈmitiəɹaɪt')).toBe('ipa:ˈmitiəˌɹaɪt')
 expect(renderKey('ipa:ˈʃoʊˌɹʊm')).toBe('ipa:ˈʃoʊ ˈɹum')
 expect(renderKey('en:change')).toBe('en:change')
})
it('V01 separates short Korean gloss recordings from cached full-speed speech',()=>{
 for(const value of ['앞','꽃병','끓다','열아홉','똑바른','신나는','피곤한','첫 번째','키보드','시작하다']){
  expect(renderKey('ko:'+value)).toBe('ko-short:'+value)
 }
 for(const [key,rate] of koreanRates){
  expect([84,90,92,94]).toContain(rate)
  expect(renderKey(key)).toBe((rate===84?'ko-short:':'ko-'+rate+':')+spokenKey(key).slice(3).replace(/[~～…]/g,'').trim())
 }
 expect(renderKey('ko:어제 호숫가는 후텁지근했어요.')).toBe('ko-90:어제 호숫가는 후텁지근했어요.')
 expect(renderKey('ko:청문회가 휴회에 들어갔어요.')).toBe('ko-92:청문회가 휴 회에 들어갔어요.')
 expect(renderKey('ko:~해지다')).toBe('ko-short:해지다')
 expect(renderKey('ko:6월')).toBe('ko-short:유월')
 expect(renderKey('ko:이 후드 티의 가격')).toBe('ko-short:이 후드 티의 가격')
 expect(renderKey('ko:항구 유람선 관광 예약하기')).toBe('ko-short:항구 유람선 관광 예약하기')
 expect(renderKey('ko:~에서 이사 나가다')).toBe('ko-short:에서 이사 나가다')
 expect(renderKey('ko:버스 운행은 어때요?')).toBe('ko:버스 운행은 어때요?')
 expect(renderKey('ko:동물원에 가요.')).toBe('ko:동물원에 가요.')
 expect(renderKey('ko:네.')).toBe('ko:네.')
 expect(renderKey('en:my ID')).toBe('en:my ID')
})
const digest=(data:string|Buffer)=>createHash('sha256').update(data).digest()
const first=digest('en:Take your time.'),last=digest('ipa:lɪv')
const proof={count:2,errors:[],decoded:2,bytes:2*clip.length,
 digest:digest(Buffer.concat([first,digest(clip),last,digest(clip)])).toString('hex')}
it('V01 rejects stale, partial and missing decode reports before packing',()=>{
 for(const entry of [null,{}, {...proof,errors:['missing']},{...proof,decoded:0},{...proof,count:1},{...proof,digest:null}]){
  expect(()=>voiceEvidence(entry,2)).toThrow('전체 음성')
 }
 const reader=voiceEvidence(proof,2)
 reader.add(first.toString('hex'),clip)
 expect(()=>reader.finish()).toThrow('바뀌었어요')
})
it('V01 checks file contents and positions even when the number and lengths remain unchanged',()=>{
 const changed=Buffer.from(clip)
 changed[changed.length-3]^=1
 for(const mode of ['same','swapped','altered']){
  const check=voiceEvidence(proof,2)
  check.add((mode==='swapped'?last:first).toString('hex'),clip)
  check.add((mode==='swapped'?first:last).toString('hex'),mode==='altered'?changed:clip)
  if(mode==='same')expect(()=>check.finish()).not.toThrow()
  else expect(()=>check.finish()).toThrow('바뀌었어요')
 }
})
it('V01 never returns a neighboring clip from a corrupt table of offsets',()=>{
 const packed=new ArrayBuffer(headerBytes+clip.length)
 const view=new DataView(packed)
 view.setUint32(0,headerBytes)
 for(let i=1;i<=tracksPerFile;i++)view.setUint32(4*i,packed.byteLength)
 new Uint8Array(packed,headerBytes).set(clip)
 expect(Buffer.from(packTrack(packed,0)!)).toEqual(clip)
 for(const i of [-1,.5,1,tracksPerFile])expect(packTrack(packed,i)).toBeUndefined()
 view.setUint32(8,headerBytes)
 expect(packTrack(packed,0)).toBeUndefined()
})
