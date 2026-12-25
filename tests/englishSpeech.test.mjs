import {expect,it} from 'vitest'
import {englishSpeech} from '../scripts/english-speech.mjs'
import {dictionaryIpa} from '../scripts/american-ipa.mjs'
import {renderKey} from '../scripts/voice-text.ts'

// Small fixtures include only the necessary reading links. No model, GPU,
// API key, operator folder, or generated media files are needed to run them.
const plain=englishSpeech({items:[],readings:[]})
it('V01 speaks a full sentence with the original first word and article',()=>{
 expect(plain('I have an apple.')).toBe('ˈaɪ hæv ən ˈæpəl.')
 expect(plain("I'll have an iced latte.")).toContain('ˈaɪst ˈlɑˌteɪ.')
 expect(plain('Thanks for your help.')).toBe('ˈθæŋks fɚ jɔɹ ˈhɛlp.')
 expect(plain('The old files')).toMatch(/^ði ˈoʊld/)
 expect(plain('the station')).toMatch(/^ðə /)
 expect(plain('my ID')).toContain('ˌaɪˈdi')
 const bakery=englishSpeech({items:[{id:'sourdough',en:'sourdough',level:1,ipa:'ˈsaʊɹdoʊ'}],readings:[]})
 expect(bakery("I'd like my sandwich on sourdough.")).toContain('ˈsaʊɚˌdoʊ.')
 expect(renderKey('ipa:ˈsaʊɹdoʊ')).toBe('ipa:ˈsaʊɚˌdoʊ')
 expect(plain('Our home')).toMatch(/^ˈaʊɚ /)
 expect(plain("Here's your change.")).toContain('ˈjɔɹ ˈtʃeɪndʒ.')
 expect(plain('my cellphone')).toContain('ˈsɛlˌfoʊn')
 expect(plain('Wi-Fi')).toBe('ˈwaɪ ˈfaɪ.')
 expect(plain('the QR code')).toContain('ˌkjuˈɑɹ')
 expect(plain(renderKey("en:It's 3:00 now.").slice(3))).toContain('ˈθɹi əˈklɑk')
})
it('V01 keeps recorded cue endings distinct without substituting them inside a sentence',()=>{
 const line=text=>renderKey('us2:'+plain(text))
 expect(line('back and forth')).toBe('us3:ˈbæk æn ˈfɔɹθ.')
 expect(line('familiar with')).toBe('us3:fəˈmɪljɚ wɪð.')
 expect(line('on the brink of')).toBe('us2:ɑn ðə ˈbɹɪŋk əv.')
 expect(line('signed our dog up for')).toBe('us2:ˈsaɪnd ˈaʊɚ ˈdɔɡ ˈʌp fɚ.')
 expect(renderKey('us2:ˈjuv ˈsɪŋkt.')).toBe('us3:ˈjuv ˈsɪŋkt.')
 expect(line('Are you familiar with the plan?')).toMatch(/^us2:/)
})
it('V01 routes example verbs, noun modifiers and inflected forms to the right sound',()=>{
 expect(plain('Excuse me,')).toMatch(/skjuz/)
 expect(plain('an excuse')).toMatch(/skjus/)
 expect(plain('I read a book.')).toContain('ˈɹid ')
 expect(plain('I stayed home and read a book.')).toContain('ˈɹɛd ')
 expect(plain('Have you read the first page?')).toContain('ˈɹɛd ')
 expect(plain('I read an article about electric cars.')).toContain('ˈɹɛd ')
 expect(plain('Have you proofread the draft?')).toContain('ˈpɹufˌɹɛd')
 expect(plain('Please proofread the draft.')).toContain('ˈpɹufˌɹid')
 expect(plain('she lives')).toContain('ˈlɪvz')
 expect(plain('their daily lives')).toContain('ˈlaɪvz')
 expect(plain('the record player')).toContain('ˈɹɛkɚd')
 expect(plain('to record')).toContain('ɹɪˈkɔɹd')
 expect(plain('I sent my resume yesterday.')).toContain('ˈɹɛzəˌmeɪ')
 expect(plain("We'll resume the meeting after lunch.")).toContain('ɹɪˈzum')
 expect(plain('learned about')).toContain('ˈlɝnd')
 expect(plain('a learned man')).toContain('ˈlɝnɪd')
})
it('V01 spoken US homographs use the selected sense and keep it in a shorter chunk',()=>{
 const read=englishSpeech({
  items:[
   {id:'base-live',en:'live',level:1,ipa:'lɪv',senses:[
    {ko:'살다',ipa:'lɪv',example:'We live here.'},
    {ko:'생방송의',ipa:'laɪv',example:'Watch live TV.'}]},
   {id:'scene',en:'The live show starts soon.',level:3,chunks:[['The live show','생방송'],['starts soon.','곧 시작해요']]},
  ],
  readings:[
   ['scene\nThe live show starts soon.\n',[[1,'live',null,null,null]]],
   ['other\nShe read a book.\n',[[0,'read',null,null,'읽었다 · /rɛd/']]],
  ]
 })
 expect(read('The live show starts soon.')).toContain('ˈlaɪv')
 expect(read('The live show')).toContain('ˈlaɪv')
 expect(read('Watch live TV.')).toContain('ˈlaɪv')
 expect(read('We live here.')).toContain('ˈlɪv')
 expect(read('She read a book.')).toContain('ˈrɛd')
})
it('V01 keeps a distinct would, on and showroom in the recorded course phrases',()=>{
 expect(plain('I would like a large cold brew.')).toContain('ˌwʊd ˈlaɪk')
 expect(plain('Would you like water or juice?')).toMatch(/^wʊd /)
 expect(plain('The lock on this door is broken.')).toContain('ˈɑn ˈðɪs')
 expect(plain('I am a lawyer.')).toContain('ˈlɔɪɚ')
 expect(plain('Can we see this sofa in your showroom?')).toContain('ˈʃoʊ ˈɹum?')
})
it('V01 preserves negation and phrase-final affricates in short listening prompts',()=>{
 expect(plain('I was unable to save the file.')).toContain('ˌʌnˈeɪbəl')
 expect(plain('because I had run out of beans.')).toContain('ˈaɪ hæd')
 expect(plain('so I could attend in person.')).toContain('ˈaɪ kʊd')
 expect(plain('How do I make a change?')).toContain('du ˈaɪ')
 expect(plain('How can I undo the last change?')).toContain('ˈaɪ ˈʌn ˈdu')
 expect(plain('to change')).toMatch(/nd͡ʒ\.$/)
 expect(plain('used to arrange')).toMatch(/nd͡ʒ\.$/)
 expect(plain("Here's your change.")).toMatch(/ndʒ\.$/)
})
it('V01 distinguishes word endings when an inflection is played by itself',()=>{
 const line=text=>renderKey('us2:'+plain(text))
 expect(line('took')).toBe('us3:ˈtʊk')
 expect(line('four-leaf')).toBe('us3:ˈfɔɹˌlif')
 for(const word of ['picked','booked','cooked','won']){
  expect(line(word)).toBe('us3:'+plain(word))
 }
 expect(line('I took the bus.')).toBe('us2:'+plain('I took the bus.'))
 expect(line('a four-leaf clover')).toBe('us2:'+plain('a four-leaf clover'))
})
it('V01 blocks unknown words instead of dropping a sound or spelling out a token',()=>{
 expect(dictionaryIpa('constructor')).toBeTruthy()
 expect(dictionaryIpa('__proto__')).toBe('')
 expect(()=>plain('Look at the qqqzzzz.')).toThrow('qqqzzzz')
 expect(()=>plain('I see 13 books.')).toThrow('문장 발음')
 expect(()=>plain('coffee & tea')).toThrow('문장 발음')
 expect(()=>plain('')).toThrow('문장 발음')
})
