import type { Item, Question, Task, Attempt } from './model'

const expansions: Record<string,string>={
 "i'm":'i am',"you're":'you are',"we're":'we are',"they're":'they are',"it's":'it is',"that's":'that is',
 "he's":'he is',"she's":'she is',"there's":'there is',"i've":'i have',"you've":'you have',"we've":'we have',"they've":'they have',
 "i'll":'i will',"you'll":'you will',"she'll":'she will',"he'll":'he will',"they'll":'they will',"we'll":'we will',
 "don't":'do not',"doesn't":'does not',"didn't":'did not',"won't":'will not',"can't":'cannot',"couldn't":'could not',
 "wouldn't":'would not',"shouldn't":'should not',"isn't":'is not',"aren't":'are not',"wasn't":'was not',"weren't":'were not',
 "haven't":'have not',"hasn't":'has not',"hadn't":'had not'
}
export function normalize(text:string,strict=false){
 const value=text.normalize('NFKC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ')
 if(strict)return value
 return value.toLowerCase().replace(/[.?!…。！？]+$/g,'').replace(/,\s+/g,' ').replace(/\b[a-z]+('[a-z]+)\b/g,k=>expansions[k]??k).trim()
}
export const asWords=(s:string)=>s.trim().split(/\s+/)
export const tidy=(w:string)=>w.replace(/^[“"‘(]+|[!?.,:;”"’)]*$/g,'')
export function solutions(item:Item,q:Question){
 const isMeaning=['meaning','listen','choice'].includes(q.type)
 if(isMeaning)return [item.ko,...(item.meanings??[])]
 if(q.type==='blank')return [tidy(asWords(item.en)[q.gap])]
 return [item.en,...(item.alt??[])]
}
export const isOpen=(type:Task)=>['describe','write','speak','meaning'].includes(type)

export function check(item:Item,q:Question,value:string,strict=false):Attempt['result']{
 const answers=solutions(item,q)
 const exact=strict && !['choice','listen','order','speak','repeat','meaning'].includes(q.type)
 const norm=(v:string)=>q.type==='meaning'?normalize(v).replaceAll(' ',''):normalize(v,exact)
 if(answers.some(a=>norm(a)===norm(value)))return 'correct'
 if(q.type==='describe') return 'self'
 if(q.type==='meaning'){
  if(item.senses?.some(s=>s.ko!==item.ko&&[s.ko,...s.meanings].some(v=>norm(v)===norm(value))))return 'wrong'
  return 'self'
 }
 if(isOpen(q.type)){
   const tokens=(v:string)=>normalize(v).match(/\b(?:no|not|never|cannot|nothing|nobody|none|\d+)\b/g)?.join(' ')??''
   if(tokens(value)!==tokens(item.en))return 'wrong'
   return 'self'
 }
 return 'wrong'
}
export type Diff={from:string,to:string,type:'same'|'missing'|'extra'|'typo'}
// Levenshtein alignment keeps a single omission from shifting the rest of a sentence.
export function alignment(input:string,target:string,letters=false,strict=false):Diff[]{
 const units=(s:string)=>letters?[...normalize(s,strict)]:asWords(normalize(s,strict)).filter(Boolean)
 const a=units(input),b=units(target)
 if(a.length*b.length>200000)return [{from:input,to:target,type:'typo'}]
 const grid=Array.from({length:a.length+1},(_,i)=>Array.from({length:b.length+1},(_,j)=>i+j))
 for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
  grid[i][j]=Math.min(grid[i-1][j]+1,grid[i][j-1]+1,grid[i-1][j-1]+Number(a[i-1]!==b[j-1]))
 }
 const out:Diff[]=[]
 let i=a.length,j=b.length
 while(i||j){
  if(i && j && a[i-1]===b[j-1])out.push({from:a[--i],to:b[--j],type:'same'})
  else if(i && grid[i][j]===grid[i-1][j]+1)out.push({from:a[--i],to:'',type:'extra'})
  else if(j && grid[i][j]===grid[i][j-1]+1)out.push({from:'',to:b[--j],type:'missing'})
  else out.push({from:a[--i],to:b[--j],type:'typo'})
 }
 return out.reverse()
}
