import {koreanRates} from './korean-speech.ts'

// Rendering only. Printed text, searches, progress and accepted answers use
// the original key. A change to the spoken form gets a different clip hash.
const hours=['','한','두','세','네','다섯','여섯','일곱','여덟','아홉','열','열한','열두']
const digits='영일이삼사오육칠팔구'
function cardinal(n:number){
 if(n<10)return digits[n]
 const tens=Math.floor(n/10)
 return (tens>1?digits[tens]:'')+'십'+(n%10?digits[n%10]:'')
}

// For these isolated words the standard model style can add a vowel
// or blur the final release. Only use a second US voice for reviewed clips.
const alternate=new Set(['ʃip','sɔs','θɪk','tɹʌk','ˈkʌpəl','ˈpɛbəl','klɪk','ˈpʊlʌp','ˈpʌdəl','tʌtʃ','ˈsɝkəs','ɹiˈunjən'])

// A strong release in these isolated cues sounded like an extra vowel or
// plural. Keep full sentences and the corresponding dictionary keys intact.
const isolatedCues=new Map([
 ['ˈtʊk.','ˈtʊk'],['ˈfɔɹ ˈlif.','ˈfɔɹˌlif'],
 ['ˈpɪkt.','ˈpɪkt.'],['ˈbʊkt.','ˈbʊkt.'],['ˈkʊkt.','ˈkʊkt.'],['ˈwʌn.','ˈwʌn.'],
 ['ˈbæk ænd ˈfɔɹθ.','ˈbæk æn ˈfɔɹθ.'],['fəˈmɪljɚ ˈwɪð.','fəˈmɪljɚ wɪð.'],['ˈjuv ˈsɪŋkt.','ˈjuv ˈsɪŋkt.'],
])

export function renderKey(key:string){
 // Short standalone cues can lose their final consonant or de-emphasize
 // the possessive. Keep connected speech and longer examples unchanged.
 const isolated=key.startsWith('us2:')&&isolatedCues.get(key.slice(4))
 if(isolated)return 'us3:'+isolated
 if(key==='us2:ɑn ðə ˈbɹɪŋk ˈʌv.')return 'us2:ɑn ðə ˈbɹɪŋk əv.'
 if(key==='us2:ˈsaɪnd aʊɚ ˈdɔɡ ˈʌp ˈfɔɹ.')return 'us2:ˈsaɪnd ˈaʊɚ ˈdɔɡ ˈʌp fɚ.'
 // Namespace only changed recordings. The UI still uses the original IPA.
 if(key.startsWith('ipa:')){
  if(key==='ipa:ˈsaʊɹdoʊ')return 'ipa:ˈsaʊɚˌdoʊ'
  if(key==='ipa:ˈlɔjɚ')return 'ipa3:ˈlɔɪɚ'
  if(key==='ipa:tʃuz')return 'ipa3:t͡ʃuz'
  if(key==='ipa:əˈneɪbəl')return 'ipa:ˌʌnˈeɪbəl'
  if(alternate.has(key.slice(4)))return 'ipa3:'+key.slice(4)
  if(key.endsWith('dʒ'))return 'ipa2:'+key.slice(4)
  if(key==='ipa:ˈmitiəɹaɪt')return 'ipa:ˈmitiəˌɹaɪt'
  if(key==='ipa:ˈʃoʊˌɹʊm')return 'ipa:ˈʃoʊ ˈɹum'
  return key
 }
 const spoken=spokenKey(key)
 if(!spoken.startsWith('ko:'))return spoken
 const text=spoken.slice(3).replace(/[~～…]/g,'').trim()
 // Isolated definitions and fragments can lose their final syllable at
 // normal synthesis speed even when they contain several words.
 const fragment=text.replace(/\s/g,'')
 const rate=koreanRates.get(key)
 if(rate)return (rate===84?'ko-short:':'ko-'+rate+':')+text
 return /^[가-힣]+$/.test(fragment)?'ko-short:'+text:spoken
}

export function spokenKey(key:string){
 // Avoid the model contracting 휴회에 to 휴에.
 if(key==='ko:청문회가 휴회에 들어갔어요.')return 'ko:청문회가 휴 회에 들어갔어요.'
 if(!/\d/.test(key))return key
 if(key.startsWith('en:'))return key
  .replace(/\bDecember 31\b/g,'December thirty-first')
  .replace(/\b3:00\b/g,"three o'clock")
  .replace(/\b24-hour\b/g,'twenty-four-hour')
  .replace(/\b100-meter\b/g,'one-hundred-meter')
 if(!key.startsWith('ko:'))return key
 // Only expand units used by this course. Avoid converting an unrelated
 // number, a phone number, part of a decimal or the last digits of a year.
 return key.replace(/(?<![\d.,-])([1-9]\d?)(시(?!간)|월|kg|분|년|대|도대|센트|학년|중주|인조|종|강전|박|인실|층|쪽|퍼센트|주|번(?= 승강장)|파운드)/g,
  (whole,number,unit)=>{
   const n=Number(number)
   if(unit==='시')return hours[n]?hours[n]+' 시':whole
   if(unit==='월')return n===6?'유월':n===10?'시월':cardinal(n)+'월'
   if(unit==='kg')return (n===1?'한':cardinal(n))+' 킬로그램'
   return cardinal(n)+unit
  })
}
