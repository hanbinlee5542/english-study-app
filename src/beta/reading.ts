import {material} from './materialSource'
import {readingKey} from './material'
import {baseItems,resolved} from './bank'
import type {Item} from '../domain/model'
import type {WordLink} from '../content/reading'
export {tokensOf} from '../content/tokens'

const cueKey=(i:Pick<Item,'id'|'en'>,token:string)=>i.id+'\n'+i.en+'\n'+token
const wordAudio=new Map((material.wordAudio??[]).map(([n,token,ipa])=>[cueKey(baseItems[n],token),ipa]))
export const contextualIpa=(item:Item,token:string)=>wordAudio.get(cueKey(item,token))
const links=new Map(material.readings)
const notes=new Map(material.notes)
material.readings=[]
material.notes=[]
function lookup(item:Item,text?:string):WordLink[]{
 if(item.id.startsWith('user-'))return []
 return (links.get(readingKey(item,text))??[]).map(([n,token,choices,grammar,gloss])=>({
  item:resolved[n],token,ambiguous:!!choices,choices:choices?.map(i=>resolved[i]),
  grammar:grammar??undefined,usage:gloss?{token,gloss}:undefined
 }))
}
export const wordLinks=(item:Item)=>lookup(item)
export const notation=(text:string)=>notes.get(text)??[]
export const sentenceReading=(item:Item,en:string)=>({links:lookup(item,en),notes:notation(en)})
