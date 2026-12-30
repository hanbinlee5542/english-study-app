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

// New individual readings are scoped by spelling and sound. A future entry
// with the same IPA cannot change an already installed word by accident.
const targeted=new Map<string,string>([
 ["en:PC|ˌpiˈsi","ipa3-phones:pˌi sˈi."],
 ["en:AI|ˌeɪˈaɪ","ipa3-phones:ˌA ˈI."],
 ["en:fax|fæks","ipa3-f:fæks"],
 ["en:gelato|dʒəˈlɑtoʊ","ipa3-phones:ʤəlˈɑtˌO."],
 ["en:mini|ˈmɪni","ipa3-second:ˈmɪni"],
 ["en:insist|ˌɪnˈsɪst","ipa3-after-us:ˌɪnˈsɪst"],
 ["en:snip|snɪp","ipa3-after-word:snɪp"],
 ["en:high-five|ˌhaɪˈfaɪv","ipa3-phones:hˈI fˌIv."],
 ["en:unlike|ənˈlaɪk","ipa3-phones:ˌʌnlˈIk."],
 ["en:bot|bɑt","ipa3-phones:bˈɑɑt."],
 ["en:anthill|ˈæntˌhɪl","ipa3-phones:ˈænt hˈɪl."],
 ["en:chatty|ˈtʃæti","ipa3-phones:ʧˈætˌi."],
 ['en:eats|ˈits','ipa3-after-us:ˈits'],
 ['en:mitt|mɪt','ipa3-first:mɪt'],
 ['en:flush|flʌʃ','ipa3-second:flʌʃ'],
 ['en:whoa|woʊ','ipa3-phones:wˈOʊ!'],
 ['en:unbutton|ənˈbʌtən','ipa3-phones:ʌnbˈʌtən.'],
 ['en:unfold|ənˈfoʊld','ipa3-phones:ˌʌnfˈOld.'],
 ['en:chessboard|ˈtʃɛsˌbɔɹd','ipa3-phones:tʃˈɛsbˌɔɹd.'],
 ['en:stepson|ˈstɛpˌsʌn','ipa3-phones:stˈɛp sʌn.'],
 ['en:elf|ɛlf','ipa3-second:ɛlf'],
 ['en:newsstand|ˈnuzˌstænd','ipa3-phones:nˈuz stænd.'],
 ['en:greedy|ˈɡɹidi','ipa3-phones:ɡɹˈidi'],
 ['en:spooky|ˈspuki','ipa3-phones:spˈuːki!'],
 ['en:aged|eɪdʒd','ipa3-phones:ˈAdʒd.'],
 ['en:pity|ˈpɪti','ipa3-phones:pˈɪɾi.'],
 ['en:penny|ˈpɛni','ipa3-phones:pˈɛni'],
 ['en:beige|beɪʒ','ipa3-phones:bˈA ʒ.'],
 ['en:ah|ˈɑː','ipa3-after-us:ˈɑː'],
 ['en:spit|spɪt','ipa3-phones:spˈɪt,'],
 ['en:hiccup|ˈhɪkəp','ipa3-phones:hˈɪkəp'],
 ['en:freckle|ˈfɹɛkəl','ipa3-phones:fɹˈɛkəl…'],
 ['en:shrug|ʃɹʌɡ','ipa3-phones:ʃɹˈʌɡ!'],
 ['en:jewel|ˈdʒuəl','ipa3-phones:ʤˈuəl…'],
 ['en:woolen|ˈwʊlən','ipa3-phones:wˈʊlən!'],
 ['en:shoebox|ˈʃuˌbɑks','ipa3-phones:ʃˈuːbˌɑks.'],
 ['en:aha|ɑˈhɑ','ipa3-phones:ˌɑːhˈɑː!'],
 ['en:e-book|ˈiˌbʊk','ipa3-after-us:ˈiˌbʊk'],
 ['en:tweet|twit','ipa3-after-word:twit'],
 ['en:yep|jɛp','ipa3-phones:jˌɛp.'],
 ['en:dustbin|ˈdʌstbɪn','ipa3-phones:… dˈʌstbɪn.'],
 ['en:schoolmate|ˈskulˌmeɪt','ipa3-phones:skˈulmˌAt…'],
 ['en:undershirt|ˈʌndɚˌʃɝt','ipa3-phones:ˈʌndəɹʃˌɜɹt!'],
 ['en:zip-up|ˈzɪpˌʌp','ipa3-phones:zˈɪpˌʌp'],
 ['en:check-in|ˈtʃɛkˌɪn','ipa3-phones:ʧˈɛkˌɪn…'],
 ['en:touchpad|ˈtʌtʃˌpæd','ipa3-phones:tˈʌʧ pˌæd.'],
 ['en:ice-skate|ˈaɪsˌskeɪt','ipa3-phones:ˈIs—skˌAt.'],
 ['en:ballpoint|ˈbɔlpɔɪnt','ipa3-phones:bˈɔlpˌYnt.'],
 ['en:rowboat|ˈɹoʊˌboʊt','ipa3-phones:ɹˈO—bˌOt.'],
 ['en:uh-oh|ˌʌˈoʊ','ipa3-phones:ˌʌ. ˈO!'],
 ['en:anteater|ˈæntˌitɚ','ipa3-phones:ˈænt—ˌitəɹ.'],
 ['en:papa|ˈpɑpə','ipa3-after-word:ˈpɑpə'],
 ['en:beehive|ˈbiˌhaɪv','ipa3-after-us:ˈbiˌhaɪv'],
 ['en:CD|ˌsiˈdi','ipa3-after-us:ˌsiˈdi'],
 ['en:batting|ˈbætɪŋ','ipa3-first:ˈbætɪŋ'],
 ['en:bib|bɪb','ipa3-after-word:bɪb'],
 ['en:cola|ˈkoʊlə','ipa3-second:ˈkoʊlə'],
 ['en:earplug|ˈɪɹˌplʌɡ','ipa3-after-us:ˈɪɹˌplʌɡ'],
 ['en:felt-tip|ˈfɛltˌtɪp','ipa3-after-word:ˈfɛltˌtɪp'],
 ['en:fishbowl|ˈfɪʃˌboʊl','ipa3-f:ˈfɪʃˌboʊl'],
 ['en:flip-flop|ˈflɪpˌflɑp','ipa3-phones:flˈɪpflˌɑp…'],
 ['en:footstep|ˈfʊtˌstɛp','ipa3-f:ˈfʊtˌstɛp'],
 ['en:hooray|həˈɹeɪ','ipa3-phones:həɹˈA…'],
 ['en:hopscotch|ˈhɑpˌskɑtʃ','ipa3-after-word:ˈhɑpˌskɑtʃ'],
 ['en:huh|hʌ','ipa3-phones:hˈʌ…'],
 ['en:mayo|ˈmeɪoʊ','ipa3-phones:, mˈAO.'],
 ['en:ouch|aʊtʃ','ipa3-phones:ˈWʧ!'],
 ['en:rewatch|ˌɹiˈwɑtʃ','ipa3-phones:ɹˌiwˈɑtʃ.'],
 ['en:schoolboy|ˈskulˌbɔɪ','ipa3-after-us:ˈskulˌbɔɪ'],
 ['en:seesaw|ˈsiˌsɔ','ipa3-phones:sˈisˌɔ'],
 ['en:soybean|ˈsɔɪˌbin','ipa3-after-us:ˈsɔɪˌbin'],
 ['en:tick|tɪk','ipa3-after-word:tɪk'],
 ['en:tickle|ˈtɪkəl','ipa3-second:ˈtɪkəl'],
 ['en:toenail|ˈtoʊˌneɪl','ipa3-second:ˈtoʊˌneɪl'],
 ['en:toothpick|ˈtuθˌpɪk','ipa3-after-us:ˈtuθˌpɪk'],
])

export function isolatedReading(key:string,source:string){
 if(!key.startsWith('en:')||!singleWord.test(key.slice(3).split('|',1)[0]))return source
 const match=/^(ipa[23]?|us[23]):(.+)$/.exec(source)
 if(!match)return source
 // Sentence phonemization appends a stop. The word renderer supplies its
 // own terminal stop after applying stress and final-consonant rules.
 const phones=match[1].startsWith('us')?match[2].replace(/\.$/,''):match[2]
 if(!phones.trim())throw Error('단독 단어의 발음 기호가 비어 있어요.')
 return targeted.get(key+'|'+phones)??recipes.get(phones)??'ipa3:'+phones
}
