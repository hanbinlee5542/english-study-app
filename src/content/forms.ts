import type {Item} from '../domain/model'
import source from './forms.txt?raw'

const irregular=new Map<string,string[]>()
for(const line of source.split(/\r?\n/)){
 if(!line.trim()||line.startsWith('#'))continue
 const [word,...forms]=line.split(' ')
 irregular.set(word,forms)
}

const double=new Set('admit ban beg chat clap commit compel control crop cut dig drag drop equip fit flip forget grab grin hop hug jog knit let map nod occur omit permit plan prefer quit refer regret rub run scan set shop shut sit skip slam slip snap spin split spot step stop submit swim tap tip transfer trap trip win wrap'.split(' '))

function regularVerb(word:string){
 const ies=/[^aeiou]y$/.test(word)
 const present=ies?word.slice(0,-1)+'ies':word+(/(?:[sxz]|ch|sh|go|do)$/.test(word)?'es':'s')
 const stem=word+(double.has(word)?word.slice(-1):word.endsWith('c')?'k':'')
 const past=ies?word.slice(0,-1)+'ied':stem+(word.endsWith('e')?'d':'ed')
 const ing=word.endsWith('ie')?word.slice(0,-2)+'ying':(stem.endsWith('e')&&!/(ee|ye|oe)$/.test(stem)?stem.slice(0,-1):stem)+'ing'
 return [present,past,ing]
}
function plural(word:string){
 if(/[^aeiou]y$/.test(word))return word.slice(0,-1)+'ies'
 if(/(?:[sxz]|ch|sh|potato|tomato|hero|echo)$/.test(word))return word+'es'
 return word+'s'
}
const lookup=new Map<string,Item>()
const ambiguous=new Set<string>()
export function indexForms(bank:Item[]){
 lookup.clear()
 ambiguous.clear()
 const direct=new Map<string,Item>()
 for(const item of bank)if(item.level===1)direct.set(item.en.toLowerCase(),item)
 for(const [term,item] of direct){
  const isVerb=(pos?:string)=>pos?.split(/[·/]/).includes('동사')
  const isNoun=(pos?:string)=>pos?.split(/[·/]/).includes('명사')
  const verb=isVerb(item.pos)||item.senses?.some(s=>isVerb(s.pos))
  const noun=isNoun(item.pos)||item.senses?.some(s=>isNoun(s.pos))
  const forms=irregular.get(term)??(verb?regularVerb(term):[])
  const display=(pos?:string)=>forms.length&&(!verb||isVerb(pos))?forms.join(' · '):undefined
  item.variants=display(item.pos)
  for(const s of item.senses??[])s.variants=display(s.pos)
  const inflections=new Set(forms)
  if(noun&&!irregular.has(term)&&!term.endsWith('s'))inflections.add(plural(term))
  for(const form of inflections){
   if(lookup.has(form)&&lookup.get(form)!==item)ambiguous.add(form)
   else lookup.set(form,item)
  }
 }
 // Exact dictionary entries override derived forms. Never guess between competing lemmas.
 for(const word of ambiguous)lookup.delete(word)
 for(const [word,item] of direct)lookup.set(word,item)
}
export function findWord(word:string){
 const key=word.toLowerCase().replaceAll('’',"'")
 return lookup.get(key)??lookup.get(key.replace(/'s$/,''))
}

export function extractForms(rows:string[][]){
 const seen=new Set<string>()
 const out:string[][]=[]
 for(const [word] of rows){
  const base=findWord(word)?.en??word
  if(seen.has(base))continue
  seen.add(base)
  out.push([base,''])
 }
 return out
}
