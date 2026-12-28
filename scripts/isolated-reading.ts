// K3 is the word renderer's existing ipa3 voice (af_bella). Its cache key
// includes the sound, not the spelling, so different senses retain their IPA.
// A token can also enter the course from an example without a headword IPA.
const singleWord=/^[a-zÀ-ÖØ-öø-ÿ]+(?:[-'][a-zÀ-ÖØ-öø-ÿ]+)*'?$/i

// Retakes use the same K3 speaker, model and speed. Match the actual
// pronunciation, so changing a reading or rendering a phrase cannot silently
// reuse a correction. Each recipe has its own content-addressed cache key.
const recipes=new Map<string,string>()
for(const [kind,readings] of Object.entries({
 'ipa3-f':[
  'fæst','ˈfɑloʊ','fɝst','fʊl','fæn','fɪl','fɪks','fɪʃ','fɪt','ˈfæbɹɪk','ˈfɪtnəs',
  'fækt','fɔls','ˈfæləsi','feɪs','fʊt','fɪst','fæt','feɪnt','feɪθ','fɔlt','fɪfθ',
  'fɑks','fɝ','fɛns','ˈfɛɹnəs','ˈfulɪʃ','ˈfɝnɪʃt','ˈfɝnɪʃ','fɛtʃ','ˈfɑndnəs',
  'ˈfɪskəl','ˈfɔsət','fɪɹs','ˈfɪkstʃɚ','ˈfɝnəs','ˈfaɪɚˌpɹuf','ˈfeɪʃəl','ˈfaɪɹˌwɝk',
  'ˈfildˌwɝk','ˈfɛlt','ˈfeɪlz','ˈfæstɚ',
 ],
 'ipa3-first':[
  'pʊt','ɡlʌv','bid','ɡɹoʊθ','dɛf','ɹɪˈlif','ˈwaɪldˌlaɪf','ˈbænɚ','ˈvɝdɪkt',
  'bɹitʃ','ˈnɛpəˌtɪzəm','ˈkɛnəl','tʃaɪv','ˈhændɹeɪl','spɪˈdɑmətɚ',
 ],
 'ipa3-second':[
  'hiɹ','hɑɹd','it','ˈkælɚi','kɹu','aɪˈtɪnɚˌɛɹi','liɡ','ɝn','hɛɹ','hil','ˈhɑɹmfəl',
  'iz','ˈhɔɹˌmoʊn','ˈhjumɚ','hɝ','itʃ','mun','hɪl','hɛn','hɔɹn','heɪl','ˈhɑɹdli',
  'ˈhæŋɚ','hæŋ','ˈflɑɹɪst','ˈhɑki','ˈfæsən','ˈhæɡəl','stɪtʃ','ˈstaɪləs','ˈsteɪtəs',
  'ˈhɛzɪtənt','ˈtaɪmʃit','klɔz','ɑpt','ˈspjʊɹiəs','hjuˈmɪdəˌfaɪɚ','hoʊz','fɝn',
  'ˈhʌvɚ','ˈfɝi','ˈhʌdəl','ɑks','haɪˈinə','ˈheɪzəlˌnʌt','hɪndʒ','ˈfæstˌbɔl',
  'ˈhɪpˌhɑp','ˈhɝdəl','ˈhoʊmɹum','ˈhaɪfən','ˈwɝ','ˈhʌvɚɪŋ','ˈtʃoʊz','ˈwɑʃt','ˈhʌŋ',
  'ˈhæŋɪŋ','ˈhɑɹdɚ','ˈhɝtɪŋ','ˈkɝtənz',
 ],
 'ipa3-after-word':[
  'but','ˈhɑɹbɚ','mud','hi','ɹut','ˈsuʃi',
 ],
 'ipa3-after-us':[
  'ˈmaɪkɹəˌweɪv','ɹud','ˈhɔɹɚ','mɝdʒ',
 ],
 'ipa3-light':[
  'æsk','ʌp','ˈoʊnɚ','fil','oʊt','daɪˈdʒɛst','oʊ','aɪ','ɪɹ','ɪtʃ','ʌv','ˈʌndɚ',
  'eɪt','bɪˈfɔɹ','əˈɡoʊ','ɔf','ɝθ','bʊl','sil','ɛdʒ','oʊk','ˈnɛfju','ˈɛvɚ',
  'ˈtɑkoʊ','ˈspeɪʃəs','ɑɹk','ˈɔɹəl','ˈʃaɪnɪŋ','ˈeɪt',
 ],
})){
 for(const ipa of readings)recipes.set(ipa,kind+':'+ipa)
}
// These are exact, pre-tokenized K3 readings, including punctuation.
recipes.set('hæf','ipa3-phones:… hˈæf.')
recipes.set('eɪk','ipa3-phones:ˈeɪk.')
recipes.set('wi','ipa3-phones:wˈiː.')
recipes.set('pɝk','ipa3-phones:pˌɜːɹk')
recipes.set('ɛlk','ipa3-phones:ˌɛlk')

export function isolatedReading(key:string,source:string){
 if(!key.startsWith('en:')||!singleWord.test(key.slice(3).split('|',1)[0]))return source
 const match=/^(ipa[23]?|us[23]):(.+)$/.exec(source)
 if(!match)return source
 // Sentence phonemization appends a stop. The word renderer supplies its
 // own terminal stop after applying stress and final-consonant rules.
 const phones=match[1].startsWith('us')?match[2].replace(/\.$/,''):match[2]
 if(!phones.trim())throw Error('단독 단어의 발음 기호가 비어 있어요.')
 return recipes.get(phones)??'ipa3:'+phones
}
