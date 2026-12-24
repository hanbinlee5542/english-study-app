const standalone=new Set('me us you him her them it that this some an the a half ten'.split(' '))
const determiners=new Set('a an the this these that those my your our his her its their'.split(' '))

export function readSeparable(source:string){
 const objects=new Map<string,Map<string,string>>()
 let maxObjectSize=0
 const rules=source.split(/\r?\n/).flatMap((row,index)=>{
  if(!row||row.startsWith('#'))return []
  const [phrase,gloss,nouns,...extra]=row.split('|')
  if(!/^[a-z'-]+ [a-z'-]+$/.test(phrase)||!nouns||extra.length)throw Error('Invalid separable.txt row '+(index+1))
  const entries=objects.get(phrase)??new Map<string,string>()
  objects.set(phrase,entries)
  return nouns.split(';').map(noun=>{
   if(!noun||noun!==noun.trim()||entries.has(noun))throw Error('Invalid separable expression '+phrase+' / '+noun)
   entries.set(noun,gloss)
   maxObjectSize=Math.max(maxObjectSize,noun.split(' ').length)
   return {phrase,gloss,noun}
  })
 })
 // Only match a reviewed object, never an arbitrary gap between a verb and a particle.
 function find(phrase:string,parts:string[],words:string[],index:number){
  const allowed=objects.get(phrase)
  if(!allowed||parts.length!==2||words[index]!==parts[0])return
  const limit=Math.min(index+maxObjectSize+2,words.length-1)
  for(let end=index+2;end<=limit;end++){
   if(words[end]!==parts[1])continue
   // In "put my coat on the table", on starts the location, not a
   // particle. The phrase index and the example checker must agree.
   if(phrase==='put on'&&determiners.has(words[end+1]))continue
   const object=words.slice(index+1,end)
   const exact=allowed.get(object.join(' '))
   const gloss=exact??(object.length>1&&determiners.has(object[0])&&!standalone.has(object[1])?allowed.get(object.slice(1).join(' ')):undefined)
   if(gloss!==undefined)return {end,gloss:gloss||undefined}
  }
 }
 return {rules,find}
}

// Use token boundaries so "on board" cannot be satisfied by "on boarding".
export function includesExpression(phrase:string,forms:string[],sentence:string,separable:ReturnType<typeof readSeparable>,gloss?:string){
 const words=sentence.toLowerCase().replaceAll('’',"'").split(/\s+/).map(w=>w.replace(/^[^a-z]+|[^a-z]+$/g,''))
 return forms.some(form=>{
  const parts=form.split(' ')
  return words.some((word,index)=>{
   if(word!==parts[0])return false
   if(parts.every((part,n)=>part===words[index+n]))return true
   const separated=separable.find(phrase,parts,words,index)
   return !!separated&&(!gloss||!separated.gloss||separated.gloss===gloss)
  })
 })
}
