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
