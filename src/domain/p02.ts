import rows from '../content/p02Rows'
import type { Item } from './model'

// Stored senses, grade selection and dictation continue to use the original
// card. No implicit matching on a shared gloss or on the synonym graph.
const rules=new Map(rows.map(([id,ko,en,prompt,...alternatives])=>
 [id+'|'+ko,{en,prompt,alternatives}] as const))

function rule(item:Item){
 if(item.level>2||item.id.startsWith('user-'))return
 const match=rules.get(item.id+'|'+item.ko)
 if(match?.en===item.en)return match
}

export function spellingPrompt(item:Item){
 return rule(item)?.prompt??item.ko
}

export function spellingAnswers(item:Item){
 return [item.en,...item.alt??[],...rule(item)?.alternatives??[]]
}
