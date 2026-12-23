import {expect,it} from 'vitest'
import {baseItems} from '../src/content/bank'
import {itemSchema,levels} from '../src/domain/model'

it('validates all content and stable IDs',()=>{
 const ids=new Set<string>()
 for(const item of baseItems){
  expect(itemSchema.safeParse(item).success,item.en).toBe(true)
  expect(ids.has(item.id),item.en).toBe(false)
  ids.add(item.id)
  if(item.chunks)expect(item.chunks.map(([part])=>part).join(' ')).toBe(item.en)
 }
 for(const [n,name] of levels.entries())expect(baseItems.filter(i=>i.level===n+1).length,name).toBeGreaterThanOrEqual(10)
})
