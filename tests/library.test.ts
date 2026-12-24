import {it,expect} from 'vitest'
import {folderCounts,searchLibrary} from '../src/domain/library'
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

it('C03 counts actual saved items by folder, with explicit mastery choices taking precedence',()=>{
 const saved={...emptyMeta(),saved:true}
 const meta={a:saved,b:{...saved,manual:0},c:{...saved,manual:4},d:{...saved,folder:'출근길'},e:{...saved,saved:false,manual:5},f:{...saved,deleted:true},g:{...saved,manual:5}}
 const items=['a','b','c','d','e','f','missing'].map(id=>({id}))
 const {total,folders}=folderCounts(items,meta,new Map([['a',5],['b',4],['c',1],['d',2]]))
 expect(total).toEqual({total:4,unseen:1,complete:2})
 expect(folders.size).toBe(2)
 expect(folders.get('기본')).toEqual({total:3,unseen:1,complete:2})
 expect(folders.get('출근길')).toEqual({total:1,unseen:0,complete:0})
})
