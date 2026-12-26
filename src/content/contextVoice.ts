import type {Item} from '../domain/model'
import {tokensOf} from './tokens'

// The dictionary may only have the lemma, or suppress a literal link
// inside an idiom. These are pronunciations for an individual button
// in the current lesson, never replacement definitions or answers.
type Line=Pick<Item,'id'|'en'|'level'|'pattern'>
const habitual=new Set(['play-old','sport-frequency','people-job','habit-use'])
const fixed=new Set(['phrase:get-used-to','lesson:costume-sew','lesson:neighbor-street','lesson:mood-school'])
export function contextualIpa(line:Line,token:string){
 if(line.level===1||line.id.startsWith('user-'))return
 switch(token){
  case 'read':
   if(/^I['’]ve already read the (first page|next chapter)\.$/.test(line.en)||
      line.en==='I read two books at home last week.')return 'rɛd'
   break
  case 'proofread':
   if(line.en==='Has anyone proofread the draft yet?')return 'ˈpruːfrɛd'
   break
  case 'live':
   if(line.en==='live action')return 'laɪv'
   break
  case 'update':
   if(line.en.startsWith('While the update resolved '))return 'ˈʌpˌdeɪt'
   break
  case 'lives':
   if(/\bdaily lives\b/.test(line.en))return 'laɪvz'
   break
  case 'used':
   // Avoid passives such as "a knife is used to cut".
   if((fixed.has(line.id)||line.pattern&&habitual.has(line.pattern))&&/\bused to\b/.test(line.en))return 'just'
 }
}

// Export only the numbered rows present in the selected release.
// New clip keys are appended after the established media catalog.
export function contextualClips(lines:Line[]){
 const rows:[number,string,string][]=[]
 for(const [n,line] of lines.entries()){
  if(line.level===1)continue
  for(const token of new Set(tokensOf(line.en))){
   const ipa=contextualIpa(line,token)
   if(ipa)rows.push([n,token,ipa])
  }
 }
 return rows
}
