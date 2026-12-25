import {createHash} from 'node:crypto'

// Match the ordered (synthesis input hash, MP3 hash) pairs recorded by
// render-voice.py --verify. The same clip may back several positions.
export function voiceEvidence(proof:unknown,count:number){
 const v=proof as Record<string,unknown>|undefined
 if(!v||!Number.isSafeInteger(count)||count<=0||v.count!==count||
    typeof v.decoded!=='number'||!Number.isFinite(v.decoded)||v.decoded<=0||
    typeof v.bytes!=='number'||!Number.isSafeInteger(v.bytes)||v.bytes<4*count||
    !Array.isArray(v.errors)||v.errors.length!==0||
    typeof v.digest!=='string'||!/^[a-f0-9]{64}$/.test(v.digest)){
  throw Error('배포용 전체 음성을 먼저 검사해 주세요.')
 }
 const hash=createHash('sha256')
 let size=0,n=0
 return {
  add(id:string,clip:Uint8Array){
   if(!/^[a-f0-9]{64}$/.test(id)||++n>count)throw Error('음성 파일 번호가 달라요.')
   hash.update(Buffer.from(id,'hex'))
   hash.update(createHash('sha256').update(clip).digest())
   size+=clip.length
  },
  finish(){
   if(n!==count||size!==v.bytes||hash.digest('hex')!==v.digest){
    throw Error('검사한 뒤 음성이 바뀌었어요. 음성 검사를 다시 실행해 주세요.')
   }
  }
 }
}
