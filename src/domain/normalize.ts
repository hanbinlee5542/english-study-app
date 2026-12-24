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
// Look past adverbs, but keep the actual verb. In “we'd really need”
// the letters -ed belong to the base verb, not a past participle.
const adverbs=/^(?:(?:just|already|never|ever|recently|really|originally|previously|finally|once|always|often|barely|nearly|almost|only|still|completely|suddenly|accidentally|probably|also|actually|even|quietly|carefully|not|simply|apparently|certainly|long|yet)\s+)+/
const pastParticiple=/^(?:been|become|begun|bitten|blown|built|broken|bought|brought|caught|chosen|dealt|done|drawn|driven|drunk|eaten|fallen|felt|flown|forgotten|forgiven|found|given|gone|got|gotten|grown|had|heard|held|hung|kept|known|led|left|lost|made|meant|met|paid|proven|rewritten|ridden|risen|said|seen|sent|sewn|shown|sold|slept|spoken|spent|stood|stuck|sung|swum|swept|taken|taught|thought|thrown|told|torn|tried|understood|unwound|won|woken|worn|written|[a-z-]+ed)\b/
const baseVerb=/^(?:need|feed|bleed|succeed|speed|proceed|exceed|breed|weed|seed|heed)\b/
const sameForm=/^(?:set|reset|shut|put|run|cut|let|come|read|proofread|hurt|hit|cost|quit|spread|become)\b/
function expandedForm(value:string,full:string,pronoun:string,part:string,offset:number){
  const after=value.slice(offset+full.length).trimStart()
  if(part==='d'&&/^(i|you|they|he|she|we|it|that|who)$/.test(pronoun)){
   const verb=after.replace(adverbs,'')
   const prior=/^better\b/.test(after)||
    /\btime $/.test(value.slice(0,offset))&&/^set aside\b/.test(after)||
    (sameForm.test(verb)?/^(?:already|never|ever|previously|originally|once)\b/.test(after)||/\bif $/.test(value.slice(0,offset)):
     pastParticiple.test(verb)&&!baseVerb.test(verb))
   return pronoun+(prior?' had':' would')
  }
  if(part==='s'&&/^(he|she|it|that|there|who|what)$/.test(pronoun)){
   const verb=after.replace(adverbs,'')
   const completed=/^(?:been|got|bought|brought|eaten|forgotten|gotten|had|met|said|seen|taken|thought|won|written)\b/.test(verb)||
    /^gone (?:to|for|out|home|back|away|up|down)\b/.test(verb)||
    /^known (?!as\b|for\b|to\b|by\b)/.test(verb)
   // An object distinguishes “she's finished her book” from “she's finished”.
   const hasObject=/^[a-z-]+ (?:an?|the|some|another|my|your|his|her|its|our|their|this|that|these|those|it|them|me|you|us)\b/.test(verb)
   const state=/^(?:tired|excited|bored|interested|worried|married|surprised|scared|supposed|known|made|ready|used|closed)\b/.test(verb)
   if(completed||(pastParticiple.test(verb)||sameForm.test(verb))&&!baseVerb.test(verb)&&
      (hasObject||verb!==after&&!state&&!/^[a-z-]+ (?:by|as)\b/.test(verb)))return pronoun+' has'
  }
  // Preserve possessives such as "my brother's key".
  if(full==="bread's"&&/^in the oven\b/.test(after))return 'bread is'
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
