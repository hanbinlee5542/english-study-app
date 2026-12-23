import {it,expect} from 'vitest'
import {searchLibrary} from '../src/domain/library'
import {emptyMeta, type Item} from '../src/domain/model'

it('C03 prioritizes exact terms, keeps separate fields separate, and refreshes edited notes',()=>{
 const phrase={id:'sentence',en:'I’d like a coffee.',ko:'커피 주세요.',topic:'음식',level:4,grade:1}
 const list:Item[]=[
  {...phrase,id:'x',en:'latte',ko:'라테',example:'I love coffee.',grammar:'부정사'},
  phrase,{...phrase,id:'blend',en:'Coffee beans',ko:'커피콩'}, {...phrase,id:'drink',en:'coffee',ko:'커피'}
 ]
 const meta={x:{...emptyMeta(),tags:['단골'],folder:'바쁜 아침',memo:'로스팅'}}
 const search=(query:string)=>searchLibrary(list,meta,query).map(item=>item.id)
 expect(search(' ＣＯＦＦＥＥ ')).toEqual(['drink','blend','sentence','x'])
 expect(search("I'd  like")).toEqual(['sentence'])
 expect(search('부정사 음식')).toEqual([])
 expect(search('아침 단골')).toEqual([])
 expect(search('로스팅')).toEqual(['x'])
 meta.x={...meta.x,memo:'에스프레소'}
 expect(search('로스팅')).toEqual([])
 expect(search('에스프레소')).toEqual(['x'])
})
