import type {Item,Question} from './model'

// Keep old wording out of search and scheduling. Only issued questions can
// open it. Backups from before the first edit have no edition number.
const editions=new WeakMap<Item,{index:number,versions:Item[]}>()

export function registerEditions(current:Item,previous:Item[]){
 const versions=[...previous,current]
 for(const [index,item] of versions.entries()){
  if(item.id!==current.id)throw Error('문제 식별자가 일치하지 않아요.')
  editions.set(item,{index,versions})
 }
}

export function editionOf(item:Item){
 return editions.get(item)?.index??0
}

export function issuedEdition(item:Item,q:Pick<Question,'edition'>):Item{
 return editions.get(item)?.versions[q.edition??0]??item
}
