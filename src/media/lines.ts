import type {StudyMaterial} from '../beta/material'
import type {Item} from '../domain/model'
import {tokensOf} from '../content/tokens'

export const sampleLine='Take your time.'
export function mediaKey(text:string,ko=false,ipa?:string){
 const normalized=text.trim().normalize('NFC').replaceAll('’',"'").replace(/\s+/g,' ')
 if(ipa&&!ko)return 'en:'+normalized.toLowerCase()+'|'+ipa
 return (ko?'ko:':'en:')+normalized
}

// Some reviewed senses vary only in case (March/march, pin/PIN). Their
// headword already has the required sound. Populate a playback-only lookup
// after numbering the pack, without folding unrelated words like US and us.
export function withSpellingReadings(lines:Map<string,number>,items:readonly Item[]){
 for(const item of items){
  if(item.level!==1||!item.ipa||!item.senses||item.id.startsWith('user-'))continue
  const index=lines.get(mediaKey(item.en))
  if(index===undefined)continue
  for(const sense of item.senses){
   if(!sense.en||sense.en===item.en||sense.ipa!==item.ipa||
      sense.en.toLowerCase()!==item.en.toLowerCase()||lines.has(mediaKey(sense.en)))continue
   const key=mediaKey(sense.en,false,sense.ipa)
   if(!lines.has(key))lines.set(key,index)
  }
 }
 return lines
}

// The player and pack builder enumerate the exact same restricted material.
// Only ordinal numbers travel over the network. Never add user entries here.
export function usageReading(gloss?:string|null){
 return gloss?.match(/\/([^/\s]+)\/$/)?.[1]
}

// Grammar popovers also play the exact words highlighted in the lesson.
// Collect these before the reader consumes the link index. Only official
// lesson text and pronunciation overrides belong in the media library.
export function readingMediaKeys(readings:StudyMaterial['readings'],wordAudio:StudyMaterial['wordAudio']=[]){
 const extras=new Set<string>()
 for(const [,links] of readings){
  for(const [,token,,grammar,gloss] of links){
   if(grammar&&/[a-zÀ-ÿ0-9]/i.test(token))extras.add(mediaKey(token))
   const ipa=usageReading(gloss)
   if(ipa)extras.add(mediaKey(token,false,ipa))
  }
 }
 for(const [,token,ipa] of wordAudio)extras.add(mediaKey(token,false,ipa))
 return extras
}

export function courseLines(data:Pick<StudyMaterial,'items'|'grammar'|'scenes'|'notes'>,uses:string[]=[]){
 const keys=new Map<string,number>()
 const put=(text?:string,ko=false)=>{
  if(!text?.trim()||!/[a-zÀ-ÿ가-힣0-9]/i.test(text))return
  const key=mediaKey(text,ko)
  if(!keys.has(key))keys.set(key,keys.size)
 }
 function lesson(item:Item){
  put(item.en)
  for(const sense of item.senses??[item])put(sense.example)
  for(const [en] of item.chunks??[])put(en)
  if(item.level>1)for(const other of item.alt??[])put(other)
 }
 put(sampleLine)
 for(const item of data.items)lesson(item)
 for(const item of data.items)for(const sense of item.senses??[item])put(sense.ko,true)
 for(const item of data.items)for(const word of tokensOf(item.en))put(word)
 for(const row of data.grammar)put(row[3])
 for(const scene of Object.values(data.scenes))for(const en of scene?.examples??[])put(en)
 for(const [,notes] of data.notes)for(const {short,long} of notes)put(/[가-힣]/.test(long)?short:long)
 // Keep isolated homographs tied to the chosen sense, even when several
 // senses of a word share one pronunciation. Never use a lemma's IPA for
 // an inflected token. Simple words still have only one media file.
 for(const item of data.items){
  if(item.level!==1||!item.senses?.some(s=>s.ipa&&s.ipa!==item.ipa))continue
  for(const s of item.senses){
   if(!s.ipa)continue
   const key=mediaKey(s.en??item.en,false,s.ipa)
   if(!keys.has(key))keys.set(key,keys.size)
  }
 }
 for(const key of uses)if(!keys.has(key))keys.set(key,keys.size)
 return keys
}
