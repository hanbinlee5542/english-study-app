import {expect,it} from 'vitest'
import {parseCSV,toCSV,splitText} from '../src/storage/sheet'
it('round trips Korean, quoted lines, comma and leading formula markers',()=>{
 const rows=[['영어','뜻'],['"a, b"','두 줄\n메모'],['=1+2','@sample']]
 const csv=toCSV(rows)
 expect(csv).toContain("'=1+2")
 expect(parseCSV(csv)).toEqual(rows)
})
it('splits full sentences',()=>{
 expect(splitText("I'm here. Where are you?",'sentences')).toEqual([["I'm here.",''],['Where are you?','']])
})
it('C05 splits large exports into re-importable batches with no lost headings or data',async()=>{
 const {exportGroups,maxRows}=await import('../src/storage/sheet')
 const rows=Array.from({length:maxRows*2+33},(_,n)=>['item '+n,'뜻 '+n])
 const groups=exportGroups(rows)
 expect(groups.map(g=>g.first)).toEqual([0,10000,20000])
 expect(groups.flatMap(g=>g.rows)).toEqual(rows)
 const long=Array.from({length:1300},()=>['long','&'.repeat(3000)])
 expect(exportGroups(long)).toHaveLength(2)
})
