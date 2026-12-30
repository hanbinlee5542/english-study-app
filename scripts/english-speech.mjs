import {dictionaryIpa} from './american-ipa.mjs'

// This lexicon is for the speech engine only. It covers inflections, names,
// contractions and abbreviations in existing questions; no new cards.
const exceptions=new Map(Object.entries({
 chattered:'ˈtʃætɚd',streetlight:'ˈstɹitˌlaɪt',streetlights:'ˈstɹitˌlaɪts',
 cellphone:'ˈsɛlˌfoʊn',cellphones:'ˈsɛlˌfoʊnz',treehouse:'ˈtɹiˌhaʊs',wi:'waɪ',fi:'faɪ',"moderator's":'ˈmɑdəˌɹeɪtɚz',"cleaner's":'ˈklinɚz',synced:'sɪŋkt',
 bookmarked:'ˈbʊkmɑɹkt',café:'kæˈfeɪ',flossing:'ˈflɔsɪŋ',lattes:'ˈlɑˌteɪz',meditated:'ˈmɛdəˌteɪtɪd',
 counterexample:'ˌkaʊntɚɪɡˈzæmpəl',busan:'buˈsɑn',"rabbit's":'ˈɹæbɪts',syncing:'ˈsɪŋkɪŋ',
 bookmarking:'ˈbʊkˌmɑɹkɪŋ',resetting:'ɹiˈsɛtɪŋ',meditates:'ˈmɛdəˌteɪts',sews:'soʊz',
 smoothies:'ˈsmuðiz',"chair's":'tʃɛɹz',earbuds:'ˈɪɹˌbʌdz',honked:'hɑŋkt',"spider's":'ˈspaɪdɚz',
 "app's":'æps',condenses:'kənˈdɛnsɪz',seabirds:'ˈsiˌbɝdz',rustled:'ˈɹʌsəld',chirped:'tʃɝpt',
 pollinators:'ˈpɑləˌneɪtɚz',meows:'miˈaʊz',whined:'waɪnd',"pony's":'ˈpoʊniz',mooing:'ˈmuɪŋ',
 neighed:'neɪd',wriggled:'ˈɹɪɡəld',squealed:'skwild',herbivores:'ˈɝbəˌvɔɹz',goslings:'ˈɡɑzlɪŋz',
 quills:'kwɪlz',yaks:'jæks',prowled:'pɹaʊld',chickpeas:'ˈtʃɪkˌpiz',shallots:'ʃəˈlɑts',
 jewellery:'ˈdʒuəlɹi',redrew:'ɹiˈdɹu',refrigerating:'ɹɪˈfɹɪdʒəˌɹeɪtɪŋ',"bread's":'bɹɛdz',
 usb:'ˌjuˌɛsˈbi',tv:'ˌtiˈvi',id:'ˌaɪˈdi',pdf:'ˌpiˌdiˈɛf',qr:'ˌkjuˈɑɹ',gps:'ˌdʒiˌpiˈɛs',
 pin:'pɪn',sim:'sɪm',does:'dʌz',been:'bɪn',says:'sɛz',
 usual:'ˈjuʒuəl',replace:'ɹɪˈpleɪs',remind:'ɹɪˈmaɪnd',tuition:'tuˈɪʃən',essay:'ˈɛseɪ',humid:'ˈhjumɪd',
 frustrated:'ˈfɹʌstɹeɪtɪd',basil:'ˈbeɪzəl',costume:'ˈkɑstum',concrete:'ˈkɑnkɹit',upright:'ˈʌpˌɹaɪt',
 surcharge:'ˈsɝtʃɑɹdʒ',ancient:'ˈeɪnʃənt',mileage:'ˈmaɪlɪdʒ',jasmine:'ˈdʒæzmɪn'
}))
const weak=new Map(Object.entries({
 a:'ə',an:'ən',the:'ðə',and:'ænd',or:'ɔɹ',for:'fɚ',to:'tə',in:'ɪn',is:'ɪz',it:'ɪt',at:'æt',of:'əv',
 on:'ɑn',as:'æz',are:'ɑɹ',was:'wəz',were:'wɚ',would:'wʊd',should:'ʃʊd',could:'kʊd',has:'hæz',
 have:'hæv',had:'hæd',do:'du',did:'dɪd',can:'kæn',with:'wɪð',about:'əbˈaʊt',
 he:'hi',she:'ʃi',you:'ju',they:'ðeɪ',we:'wi',your:'jɔɹ',his:'hɪz',her:'hɚ',
 our:'aʊɚ',their:'ðɛɹ',my:'maɪ',me:'mi',them:'ðɛm',him:'hɪm'
}))

const clean=s=>s.trim().replaceAll('’',"'").replace(/\s+/g,' ')
const lower=s=>clean(s).toLowerCase()
const tokens=s=>clean(s).match(/[A-Za-zé]+(?:'[A-Za-z]+)*|[,?.!:]/g)??[]
const punctuation=/^[,.?!:]$/
const vowel=/^[aeiouæɑɔəɛɚɝɜɪʊʌ]/
const stress=s=>s.match(/[ˈˌ]/)||s==='ə'?s:'ˈ'+s

// Prefer the reviewed meaning and usage attached to the actual sentence.
// Carry it into its individual chunks as well. Ambiguous links do not
// choose an arbitrary dictionary sense.
function contexts(material){
 const heads=new Map(material.items.map(item=>[item.id,item]))
 const senses=material.items.flatMap(item=>(item.senses??[item]).map(s=>s===item?item:{...item,...s}))
 const ordinary=new Map(),multiple=new Set(),scoped=new Map()
 const add=(text,word,ipa)=>{
  if(!ipa||!word||!text)return
  const key=lower(text),token=lower(word)
  let index=scoped.get(key)
  if(!index)scoped.set(key,index=new Map())
  if(!index.has(token)||index.get(token)===ipa)index.set(token,ipa)
  else index.set(token,null)
 }
 for(const item of material.items){
  if(item.level!==1||!item.ipa)continue
  const word=lower(item.en)
  ordinary.set(word,item.ipa)
  for(const s of item.senses??[]){
   if(s.ipa&&s.ipa!==item.ipa)multiple.add(word)
  }
 }
 for(const item of material.items){
  if(item.level!==1||!multiple.has(lower(item.en)))continue
  for(const s of item.senses??[])if(s.example)add(s.example,item.en,s.ipa)
 }
 for(const [key,links] of material.readings){
  const [id,label,other]=key.split('\n')
  const item=heads.get(id)
  const line=other||(item?.level===2?item.en:label)
  for(const [n,token,choices,,gloss] of links){
   const w=lower(token)
   const explicit=gloss?.match(/\/([^/\s]+)\/$/)?.[1]
   const sense=senses[n]
   const selected=multiple.has(w)&&sense?.en.toLowerCase()===w&&
     (!choices?.length||choices.every(i=>senses[i]?.ipa===sense.ipa))?sense.ipa:undefined
   const sound=explicit??selected
   if(!sound)continue
   add(line,w,sound)
   if(!other)for(const [en] of item?.chunks??[])add(en,w,sound)
  }
 }
 return {ordinary,scoped}
}
// Inflected words and short clips do not always have their own reading
// links. Disambiguate the forms actually present in the reviewed course.
function inContext(word,line,n,text){
 if(word==='uses'&&text==='this app uses ai.')return 'ˈjuzɪz'
 const prev=line[n-1]?.toLowerCase(),next=line[n+1]?.toLowerCase()
 if(word==='read'||word==='proofread'){
  const past=['already',"haven't","you've"].includes(prev)||
   /\b(have you|has anyone|stayed home and|yesterday we|the poet) (proof)?read\b/.test(text)||
   /^(?:last week, )?i read (?:a travel|an article|the novel|an interview|your latest|while i waited|two books)\b/.test(text)||
   /^we read a lot of poetry\b/.test(text)
  return (word==='proofread'?'ˈpɹufˌ':'')+(past?'ɹɛd':'ɹid')
 }
 if(word==='learned')return next==='man'?'ˈlɝnɪd':'lɝnd'
 if(word==='lives')return ['daily','private'].includes(prev)?'laɪvz':'lɪvz'
 if(word==='used'&&next==='to'&&!/\b(grain|knife|widely|objects) used to\b/.test(text))return 'just'
 if(word==='excuse')return next==='me'?'ɪkˈskjuz':'ɪkˈskjus'
 if(word==='resume')return next==='the'?'ɹɪˈzum':'ˈɹɛzəˌmeɪ'
 if(word==='live')return next==='action'?'laɪv':'lɪv'
 if(word==='record')return next==='player'?'ˈɹɛkɚd':'ɹɪˈkɔɹd'
 if(word==='estimate')return 'ˈɛstəˌmeɪt'
 if(word==='refund')return 'ˈɹifʌnd'
 if(word==='graduate')return next==='program'?'ˈɡɹædʒuət':'ˈɡɹædʒueɪt'
 if(word==='update')return ['the','latest','an'].includes(prev)?'ˈʌpˌdeɪt':'ʌpˈdeɪt'
 if(word==='use')return 'juz'
 if(word==='perfect')return prev==='to'?'pɚˈfɛkt':'ˈpɝfɛkt'
 if(word==='separate')return 'ˈsɛpəɹət'
 if(word==='transfer')return ['to','you','i'].includes(prev)?'tɹænsˈfɝ':'ˈtɹænsfɚ'
 if(word==='transport')return 'ˈtɹænspɔɹt'
 if(word==='close')return ['attention','supervision','to','friend','friends'].includes(next)?'kloʊs':'kloʊz'
 if(word==='bow')return /\b(holding|need) a bow|bow and arrows?\b/.test(text)?'boʊ':'baʊ'
 if(word==='tear')return prev==="don't"?'tɛɹ':'tɪɹ'
 if(word==='address'&&prev==='to')return 'əˈdɹɛs'
 if(word==='present'&&prev==='to')return 'pɹɪˈzɛnt'
 if(word==='export')return 'ɪkˈspɔɹt'
 if(word==='import')return 'ɪmˈpɔɹt'
 if(word==='insult'&&prev==='to')return 'ɪnˈsʌlt'
 if(word==='protest'&&prev==='to')return 'pɹəˈtɛst'
 if(word==='attribute'&&prev==='to')return 'əˈtɹɪbjut'
}

export function englishSpeech(material){
 const {ordinary,scoped}=contexts(material)
 const lexicon=new Map()
 const lookup=w=>{
  if(!lexicon.has(w))lexicon.set(w,exceptions.get(w)??ordinary.get(w)??dictionaryIpa(w))
  return lexicon.get(w)
 }
 const transcribe=text=>{
  // A digit or symbol left by normalization must not vanish between words.
  if(/[^A-Za-zé .,?!:'“”"\-]/u.test(clean(text)))throw Error('문장 발음 변환 필요 '+text)
  const normalized=lower(text)
  const line=tokens(text)
  const scope=scoped.get(normalized)
  const values=line.map((token,n)=>{
   if(punctuation.test(token))return token
   const word=token.toLowerCase()
   const explicit=scope?.get(word)
   const actual=explicit??inContext(word,line,n,normalized)??lookup(word)
   if(!actual)throw Error('확인할 발음 '+token+' · '+text)
   return actual
  })
  const out=[]
  for(let n=0;n<line.length;n++){
   const token=line[n],word=token.toLowerCase(),ipa=values[n]
   if(punctuation.test(token)){
    if(out.length)out[out.length-1]+=token
    continue
   }
   const next=values[n+1]
   const initial=next?.replace(/[ˈˌ]/g,'')
   // Keep the vowel of "I" intact in every position, including "so I"
   // and "because I". Only other pronouns are eligible for reduction.
   const strong=n===0&&word==='our'||word==='your'&&line[n-1]?.toLowerCase()==="here's"
   // In recordings, weak forms can blur 'would like' into 'was like'
   // or 'on this' into 'in this'. Retain the intended vowel and ending.
   const after=line[n+1]?.toLowerCase()
   if(word==='would'&&after==='like'){out.push('ˌwʊd');continue}
   if(word==='on'&&after==='this'){out.push('ˈɑn');continue}
   if(word==='showroom'){out.push('ˈʃoʊ ˈɹum');continue}
   if(word==='sourdough'){out.push('ˈsaʊɚˌdoʊ');continue}
   if(word==='lawyer'){out.push('ˈlɔɪɚ');continue}
   if(word==='unable'){out.push('ˌʌnˈeɪbəl');continue}
   if(word==='undo'){out.push('ˈʌn ˈdu');continue}
   const reduced=!strong&&next&&!punctuation.test(next)&&weak.get(word)
   const reading=reduced&&word==='the'&&vowel.test(initial)?'ði':
     reduced&&word==='to'&&vowel.test(initial)?'tu':
     reduced||stress(ipa)
   out.push(reading)
  }
  const source=out.join(' ')
  if(!source||/[^A-Za-zæɑɔəɛɚɝɜɪʊʌðɹʃθʒŋɡːˈˌ .?!,:]/u.test(source))throw Error('문장 발음 확인 '+text+' · '+source)
  // A short, unpunctuated cue such as "to change" can lose its final
  // affricate. Tag only that ending for two consecutive model tokens.
  if(out.length<=3&&source.endsWith('ndʒ'))return source.slice(0,-2)+'d͡ʒ.'
  return source+(/[.?!,]$/.test(source)?'':'.')
 }
 return transcribe
}
