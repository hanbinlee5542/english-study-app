import {dictionary} from 'cmu-pronouncing-dictionary'

// Shared by displayed headword IPA and offline sentence synthesis.
const phonemes={
 AA:'ɑ',AE:'æ',AH:'ʌ',AO:'ɔ',AW:'aʊ',AY:'aɪ',B:'b',CH:'tʃ',D:'d',DH:'ð',EH:'ɛ',ER:'ɝ',EY:'eɪ',F:'f',G:'ɡ',HH:'h',IH:'ɪ',IY:'i',JH:'dʒ',K:'k',L:'l',M:'m',N:'n',NG:'ŋ',OW:'oʊ',OY:'ɔɪ',P:'p',R:'ɹ',S:'s',SH:'ʃ',T:'t',TH:'θ',UH:'ʊ',UW:'u',V:'v',W:'w',Y:'j',Z:'z',ZH:'ʒ',AH0:'ə',ER0:'ɚ'
}
export function dictionaryIpa(word){
 const sound=Object.hasOwn(dictionary,word)&&dictionary[word]
 if(!sound)return ''
 const chunks=sound.split(' ')
 const syllables=chunks.filter(c=>/\d/.test(c)).length
 const allowedOnset=new Set(['S P R','S K R','S T R','S P L','S K W','S K L','B R','B L','T R','D R','P R','P L','F R','F L','G R','G L','K R','K L','K W','T W','T Y','M Y','D Y','F Y','G Y','V Y','S K','S M','S N','S P','S T','S L','S W','TH R','SH R'])
 const output=[]
 let previous=-1
 for(const [idx,p] of chunks.entries()){
  if(syllables>1&&/[12]/.test(p)){
   const start=previous+1
   let onset=idx
   if(start===0)onset=0
   else if(idx>start&&chunks[idx-1]!=='NG'){
    onset--
    for(let len=2;len<=3&&idx-len>=start;len++)if(allowedOnset.has(chunks.slice(idx-len,idx).join(' ')))onset=idx-len
   }
   output[onset]=(p.endsWith('1')?'ˈ':'ˌ')+(output[onset]??'')
  }
  const ipa=phonemes[p]||phonemes[p.replace(/\d/,'')]
  if(!ipa)return ''
  if(/\d/.test(p))previous=idx
  output[idx]=(output[idx]??'')+ipa
 }
 return output.join('')
}
