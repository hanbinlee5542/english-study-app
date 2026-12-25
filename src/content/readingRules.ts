type ReadingCue={lemma:string,gloss:string}
type Rule={gloss:string,before:string[][],after:string[][],form?:string}

// The app and the content build must interpret the same files in the same way.
function* rows(source:string,count:number,file:string){
 for(const [index,row] of source.split(/\r?\n/).entries()){
  if(!row.trim()||row.startsWith('#'))continue
  const fields=row.split('|')
  const place=file+':'+(index+1)
  if(fields.length!==count||fields.some(field=>!field||field!==field.trim()))throw Error(place+' Invalid fields in '+row)
  yield {fields,place}
 }
}

// A particular occurrence can be idiomatic even if the same word elsewhere
// in the sentence is literal. Keep its exact token range with the sentence.
export function readPhraseNotes(source:string){
 type Note={start:number,end:number,short:string,long:string}
 const bySentence=new Map<string,Note[]>()
 for(const {fields:[marked,long],place} of rows(source,2,'phrase-notes.txt')){
  const match=/^([^\[\]]*)\[([^\[\]]+)\]([^\[\]]*)$/.exec(marked)
  if(!match)throw Error(place+' Expected one marked phrase')
  const [,before,short,after]=match
  if(short!==short.trim()||/[\p{L}\p{N}'’-]$/u.test(before)||/^[\p{L}\p{N}'’-]/u.test(after))
   throw Error(place+' Mark whole words only')
  const sentence=before+short+after
  // Count separators, since an opening quote may be attached to the word.
  const start=before.match(/\s+/g)?.length??0
  const end=start+short.split(/\s+/).length
  const notes=bySentence.get(sentence)??[]
  if(notes.some(n=>n.start<end&&start<n.end))throw Error(place+' Overlapping phrase notes')
  notes.push({start,end,short,long})
  bySentence.set(sentence,notes)
 }
 return bySentence
}

export function readAssignments(source:string,file:string){
 const rules=new Map<string,Map<string,ReadingCue>>()
 for(const {fields,place} of rows(source,4,file)){
  const [lemma,form,gloss,names]=fields
  for(const name of names.split(' ')){
   const byWord=rules.get(name)??new Map<string,ReadingCue>()
   if(!name||byWord.has(form))throw Error(place+' Invalid word sense for '+name+' '+form)
   byWord.set(form,{lemma,gloss})
   rules.set(name,byWord)
  }
 }
 return rules
}

export function readContexts(source:string,verify=false,file='reading-cues.txt'){
 const rules=new Map<string,Rule[]>()
 const cueEntries:ReadingCue[]=[]
 // Expensive comparisons are only needed while authoring and building the library.
 const seen=verify?new Map<string,string>():null
 for(const {fields,place} of rows(source,3,file)){
  const [lemma,gloss,examples]=fields
  const group=rules.get(lemma)??[]
  cueEntries.push({lemma,gloss})
  for(const expression of examples.split(';')){
   const tokens=expression.trim().split(/ +/)
   const target=tokens.filter(t=>t==='@'||/^@=[a-z'à-ÿ-]+$/.test(t))
   const mark=tokens.indexOf(target[0])
   if(target.length!==1||tokens.length===1)throw Error(place+' Invalid dictionary context '+expression)
   const parts=tokens.map(token=>token.split('/'))
   if(seen){
    const key=lemma+'|'+parts.map((options,n)=>{
     const valid=options.every(word=>{
      if(n===mark)return word===target[0]&&options.length===1
      if(word==='^')return n===0
      if(word==='$')return n===parts.length-1
      return /^(?:[a-z0-9'à-ÿ-]+|\*|#|:digits|:duration)$/.test(word)
     })
     if(!valid||new Set(options).size!==options.length){
      throw Error(place+' Invalid alternatives in '+expression)
     }
     return [...options].sort().join('/')
    }).join(' ')
    if(seen.has(key))throw Error(place+' Duplicate dictionary context '+key+' in '+seen.get(key))
    seen.set(key,place)
   }
   group.push({gloss,before:parts.slice(0,mark),after:parts.slice(mark+1),form:target[0].slice(2)||undefined})
  }
  rules.set(lemma,group)
 }
 // Prefer "where can I check my bag" to "I check". Break ties by editorial order.
 for(const group of rules.values()){
  group.sort((a,b)=>b.before.length+b.after.length-a.before.length-a.after.length||Number(!!b.form)-Number(!!a.form))
 }
 return {rules,cueEntries}
}
