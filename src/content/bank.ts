import type { Item, Meta } from '../domain/model'
import words from './featured.txt?raw'
import phrases from './sentences.txt?raw'
import long from './long.txt?raw'

function parse(file:string){
 return file.split(/\r?\n/).filter(l=>l.trim()&&!l.startsWith('#')).map(row=>row.split('|'))
}
function itemId(en:string){
 return 'base-'+en.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,'')
}
export const baseItems:Item[]=[
 ...parse(words).map(([level,grade,topic,en,ko,meanings,example,exampleKo,tip,ipa,pos,related,alt])=>({
  id:itemId(en),en,ko,level:+level,grade:+grade,topic,meanings:meanings?.split(',').filter(Boolean),example,exampleKo,tip,ipa,pos,related,alt:alt?.split(',')
 })),
 ...parse(phrases).map(([level,grade,topic,en,ko,tip,alt,picture,keywords])=>({
  id:itemId(en),en,ko,level:+level,grade:+grade,topic,tip,alt:alt?.split(',').filter(Boolean),picture,keywords:keywords?.split(',')
 })),
 ...parse(long).map(([level,grade,topic,parts,ko,kParts,grammar,tip])=>{
   const en=parts.replaceAll('~','')
   return {id:itemId(en),en,ko,level:+level,grade:+grade,topic,grammar,tip,literal:kParts.replaceAll('~',' / '),
   chunks:parts.split('~').map((v,i)=>[v.trim(),kParts.split('~')[i]] as [string,string])}
 })
]
export function withUserItems(meta:Record<string,Meta>){
 return [...baseItems,...Object.values(meta).flatMap(m=>m.custom&&!m.deleted?[m.custom]:[])]
}
export function todaysPhrase(now=new Date()){
 const entries=baseItems.filter(item=>item.level===3&&item.tip)
 const seed=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000
 return entries[seed%entries.length]
}
