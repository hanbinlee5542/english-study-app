import type {Item} from '../domain/model'
import {inSense} from '../domain/senses'
import {indexStudyForms} from '../domain/search'
import {registerIndex} from './bank'
import source from './forms.txt?raw'
import lessonVerbs from '../../content/verb-en.txt?raw'

const irregular=new Map<string,string[]>()
function register(raw:string,defaultGroup:string){
 let group=defaultGroup
 for(const line of raw.split(/\r?\n/)){
  if(!line.trim()||line.startsWith('#'))continue
  if(line.startsWith('@')){group=line.slice(1);continue}
  const [word,...forms]=line.split(' ')
  irregular.set(group+' '+word.replaceAll('_',' '),[...new Set(forms.filter(form=>form!==word))])
 }
}
// Keep the same participles and spellings as the offline lessons.
register(lessonVerbs,'verb')
register(source,'verb')

const double=new Set('acquit admit annul ban beg chat chop clap commit compel control crop cut dig drag drop equip fit flip forget format grab grin hop hug incur infer jog knit let map nod occur omit permit plan prefer quit refer regret repel rub run scan set shop shut sit skip slam slip snap spin split spot step stop stun submit swim tag tap tip transfer transmit trap trip rob underpin win wrap'.split(' '))

function regularVerb(word:string){
 const ies=/[^aeiou]y$/.test(word)
 const present=ies?word.slice(0,-1)+'ies':word+(/(?:[sxz]|ch|sh|go|do)$/.test(word)?'es':'s')
 const stem=word+(double.has(word)?word.slice(-1):word.endsWith('c')&&!word.endsWith('nc')?'k':'')
 const past=ies?word.slice(0,-1)+'ied':stem+(word.endsWith('e')?'d':'ed')
 const ing=word.endsWith('ie')?word.slice(0,-2)+'ying':(stem.endsWith('e')&&!/(ee|ye|oe)$/.test(stem)?stem.slice(0,-1):stem)+'ing'
 return [present,past,ing]
}
function plural(word:string){
 if(/[^aeiou]y$/.test(word))return word.slice(0,-1)+'ies'
 if(/(?:[sxz]|ch|sh|potato|tomato|hero|echo)$/.test(word))return word+'es'
 return word+'s'
}
const exact=new Map<string,Item>()
const derived=new Map<string,Item[]>()
const spellings=new Map<string,Item[]>()
const startsPair=new Set<string>()

function registerForm(index:Map<string,Item[]>,key:string,item:Item){
 const matches=index.get(key)
 if(matches){
  if(!matches.some(v=>v.id===item.id&&v.ko===item.ko))matches.push(item)
 }else index.set(key,[item])
}

function spellingKey(word:string){
 return word.normalize('NFKC').toLowerCase().replaceAll('’',"'").trim().replace(/\s+/g,' ').replace(/'s$/,'')
}
function formKey(word:string){return word.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replaceAll('’',"'")}

function indexForms(bank:Item[]){
 exact.clear()
 derived.clear()
 spellings.clear()
 startsPair.clear()
 for(const item of bank)if(item.level===1)exact.set(formKey(item.en),item)
 for(const [term,item] of exact){
  const senses=item.senses??[item]
  for(const sense of senses){
   const parts=sense.pos?.split(/[·/]/)??[]
   const noun=parts.includes('명사')
   const verb=parts.includes('동사')
   const degree=parts.some(pos=>['형용사','부사','한정사'].includes(pos))
   const forms=verb?irregular.get('verb '+term+':'+sense.ko)??irregular.get('verb '+term)??regularVerb(term)
     :noun?irregular.get('noun '+term+':'+sense.ko)??irregular.get('noun '+term):degree?irregular.get('degree '+term+':'+sense.ko)??irregular.get('degree '+term):
      parts.includes('대명사')?irregular.get('pronoun '+term):parts.includes('수사')?irregular.get('number '+term):undefined
   sense.variants=forms?.length?forms.join(' · '):undefined
   if(item.ko===sense.ko)item.variants=sense.variants
   // Regular plurals help dictionary lookup. Uncountable nouns have no plural label.
   const candidates=forms??(noun&&(!term.endsWith('s')||/(?:ss|us)$/.test(term))?[plural(term)]:[])
   indexStudyForms(sense,candidates)
   if(!candidates.length&&!sense.alt?.length)continue
   const selected=inSense(item,sense.ko)
   for(const form of candidates)registerForm(derived,form,selected)
   // Try registered accents before folding them. The résumé noun must not
   // point at the verb resume, even though the two share one headword ID.
   for(const variant of sense.alt??[]){
    const key=spellingKey(variant)
    // Preserve the exact card and its inflections for separately saved variants.
    if(exact.has(key)&&key!==term)continue
    registerForm(spellings,key,selected)
    if(key.includes(' '))startsPair.add(key.split(' ')[0])
    if(verb)for(const form of regularVerb(key))registerForm(spellings,form,selected)
    if(noun&&term!=='wi-fi'&&term!=='well-being'&&candidates.includes(plural(term)))registerForm(spellings,plural(key),selected)
   }
  }
 }
}
registerIndex(indexForms)

// Related words may have been selected before this optional index was loaded.
export function variantsOf(item:Item){
 if(item.level!==1||item.id.startsWith('user-'))return item.variants
 const entry=exact.get(formKey(item.en))
 return item.variants??(entry?inSense(entry,item.ko).variants:undefined)
}

// Only reviewed two-word spellings are joined. Adjacent words in general
// are not interchangeable with closed compounds such as "workout".
export function pairedSpelling(left:string,right?:string){
 if(right&&startsPair.has(left))return spellings.get(left+' '+right)?.[0]
}

/** Include competing lemmas only for callers that can use sentence context. */
export function formCandidates(word:string):Item[]{
 const raw=spellingKey(word)
 const matches=spellings.get(raw)
 if(matches)return matches
 const key=formKey(raw)
 const base=exact.get(key)
 const forms=derived.get(key)??[]
 if(!base)return forms
 const primary=base.senses?.map(s=>inSense(base,s.ko))??[base]
 return forms.length?[...primary,...forms]:primary
}

export function findWord(word:string){
 const raw=spellingKey(word)
 const matches=spellings.get(raw)
 if(matches)return matches[0]
 const key=formKey(raw)
 const direct=exact.get(key)
 if(direct)return direct
 const candidates=derived.get(key)
 if(!candidates?.length||candidates.some(i=>i.id!==candidates[0].id))return
 // Never assign a noun's default sense to a verb form such as "booked".
 return candidates[0]
}

export function extractForms(rows:string[][]){
 const seen=new Set<string>()
 const out:string[][]=[]
 for(const [word] of rows){
  const item=findWord(word)
  const base=item?.en??word
  const key=formKey(base)
  if(seen.has(key))continue
  seen.add(key)
  out.push([base,item?.senses?.length?item.ko:''])
 }
 return out
}
