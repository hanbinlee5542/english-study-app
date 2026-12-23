import {blankLimit,type Item,type Question} from './model'
import {actionFor,adjacentExpression} from '../content/phrases'
import {asWords,tidy} from './normalize'

type Blank=Pick<Question,'gap'|'gapLength'>
const key=(s:string)=>tidy(s).toLowerCase().replaceAll('’',"'")
export function fitsBlank(words:string[],{gap,gapLength=1}:Blank){
 return gap>=0&&gap+gapLength<=words.length&&gapLength<words.length
}

// Never hide the whole prompt or silently extend a previously saved one-word blank.
export function chooseBlank(item:Item,parts:string[],previous?:Blank):Blank{
 if(previous&&fitsBlank(parts,previous))return previous
 const words=parts.map(key)
 const action=actionFor(item)
 const candidates:Blank[]=[]
 const canHide=(gap:number,length:number)=>{
  if(length<2||length>blankLimit||!fitsBlank(parts,{gap,gapLength:length}))return false
  if(parts.slice(gap,gap+length-1).some(word=>/[.,;:?!]$/.test(word)))return false
  const phrase=words.slice(gap,gap+length).join(' ')
  const outside=' '+words.slice(0,gap).join(' ')+' | '+words.slice(gap+length).join(' ')+' '
  return !outside.includes(' '+phrase+' ')
 }
 if(action&&canHide(action.offset,action.skip))return {gap:action.offset,gapLength:action.skip}
 for(let gap=0;gap<words.length;gap++){
  const length=adjacentExpression(words,gap)?.parts.length
  if(!length||!canHide(gap,length))continue
  if(action&&!action.skip&&gap<=action.offset&&gap+length>action.offset)continue
  candidates.push({gap,gapLength:length})
  gap+=length-1
 }
 if(candidates.length)return candidates[Math.floor(Math.random()*candidates.length)]
 const counts=new Map<string,number>()
 for(const word of words)counts.set(word,(counts.get(word)??0)+1)
 const unique=words.map((_,i)=>i).filter(i=>/[a-z0-9]/i.test(words[i])&&counts.get(words[i])===1)
 const long=unique.filter(i=>words[i].length>2)
 const available=long.length?long:unique
 return {gap:available.length?available[Math.floor(Math.random()*available.length)]:Math.max(0,words.findIndex(Boolean))}
}

export function blankPrompt(words:string[],{gap,gapLength=1}:Blank,placeholder='_____'){
 const start=words[gap]?.match(/^[“"‘(]+/)?.[0]??''
 const end=words[gap+gapLength-1]?.match(/[!?.,:;”"’)]*$/)?.[0]??''
 return [...words.slice(0,gap),start+placeholder+end,...words.slice(gap+gapLength)].join(' ')
}

export function blankAnswers(item:Item,{gap,gapLength=1}:Blank){
 const words=asWords(item.en)
 const before=words.slice(0,gap),after=words.slice(gap+gapLength)
 const valid=new Set([tidy(words.slice(gap,gap+gapLength).join(' '))])
 for(const alt of item.alt??[]){
  const other=asWords(alt)
  const end=other.length-after.length
  if(end<=before.length)continue
  if(!before.every((word,i)=>word===other[i])||!after.every((word,i)=>word===other[end+i]))continue
  const candidate=tidy(other.slice(before.length,end).join(' '))
  if(candidate)valid.add(candidate)
 }
 return [...valid]
}
