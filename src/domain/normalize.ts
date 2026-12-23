const expansions: Record<string,string>={
 "i'm":'i am',"you're":'you are',"we're":'we are',"they're":'they are',"it's":'it is',"that's":'that is',
 "he's":'he is',"she's":'she is',"there's":'there is',"i've":'i have',"you've":'you have',"we've":'we have',"they've":'they have',
 "it'll":'it will',"that'll":'that will',"who'll":'who will',"there'll":'there will',
 "i'll":'i will',"you'll":'you will',"she'll":'she will',"he'll":'he will',"they'll":'they will',"we'll":'we will',
 "don't":'do not',"doesn't":'does not',"didn't":'did not',"won't":'will not',"can't":'cannot',"couldn't":'could not',
 "wouldn't":'would not',"shouldn't":'should not',"isn't":'is not',"aren't":'are not',"wasn't":'was not',"weren't":'were not',
 "haven't":'have not',"hasn't":'has not',"hadn't":'had not',
 "what's":'what is',"where's":'where is',"when's":'when is',"who's":'who is',"how's":'how is',
 "here's":'here is',"let's":'let us',"mustn't":'must not',"needn't":'need not',"mightn't":'might not',
 "should've":'should have',"would've":'would have',"could've":'could have',"might've":'might have',"must've":'must have'
}
const pastParticiple=/^(?:just |already |never |ever |recently |really )*(?:been|begun|built|broken|bought|brought|chosen|come|done|drawn|driven|drunk|eaten|felt|forgotten|found|given|gone|got|gotten|grown|had|heard|hung|kept|known|left|lost|made|met|paid|proofread|read|rewritten|ridden|said|seen|sent|sewn|shown|sold|spoken|spent|stuck|sung|swept|taken|thought|thrown|told|tried|understood|unwound|won|worn|written|[a-z-]+ed)\b/
function expandedForm(value:string,full:string,pronoun:string,part:string,offset:number){
  const after=value.slice(offset+full.length).trimStart()
  if(part==='d'&&/^(i|you|they|he|she|we|it|that|who)$/.test(pronoun)){
   const prior=/^better\b|^already (?:set|reset|shut|put|run|cut|let|hung)\b/.test(after)||
    /\btime $/.test(value.slice(0,offset))&&/^set aside\b/.test(after)||
    pastParticiple.test(after)&&!/^(read|proofread|need|feed|bleed|succeed|speed|proceed|exceed|come)\b/.test(after)
   return pronoun+(prior?' had':' would')
  }
  if(part==='s'&&/^(he|she|it|that|there|who|what)$/.test(pronoun)&&/^(?:(?:just|already|never|ever|recently) |(?:been|got|bought|brought|eaten|forgotten|gotten|had|known|met|said|seen|taken|thought|won|written)\b)/.test(after)&&pastParticiple.test(after)){
   return pronoun+' has'
  }
  return expansions[full]??full
}
function expand(value:string){
 return value.replace(/\b([a-z]+)'([a-z]+)\b/g,(full,base,ending,offset)=>expandedForm(value,full,base,ending,offset)).replace(/\bcan not\b/g,'cannot')
}
export function contractions(text:string){
 if(!/['’‘]/.test(text))return []
 const source=text.replace(/[‘’]/g,"'")
 const value=source.toLowerCase()
 const notes=new Map<string,{short:string,long:string}>()
 for(const match of value.matchAll(/\b([a-z]+)'([a-z]+)\b/g)){
   const [full,base,ending]=match
   const offset=match.index
   const expanded=expandedForm(value,full,base,ending,offset)
   if(expanded===full)continue
   const short=source.slice(offset,offset+full.length)
   const upper=short[0]!==full[0]||base==='i'
   const long=upper?expanded[0].toUpperCase()+expanded.slice(1):expanded
   notes.set(short+'|'+long,{short,long})
 }
 return [...notes.values()]
}
export function normalize(text:string,strict=false){
 const value=text.normalize('NFKC').replace(/[‘’]/g,"'").trim().replace(/\s+/g,' ')
 if(strict)return value
 return expand(value.toLowerCase().replace(/[.?!…。！？]+$/g,'').replace(/,\s+/g,' ').trim())
}
export const asWords=(s:string)=>s.trim().split(/\s+/)
export const tidy=(w:string)=>w.replace(/^[“"‘(]+|[!?.,:;”"’)]*$/g,'')
