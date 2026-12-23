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
it('C05 distinguishes common separators outside quoted fields and preserves apostrophes',()=>{
 const rows=[['영어','뜻'],["'=two","''+hi"],['  =label','－cost'],['text\tgo;','안녕, "반가워"']]
 expect(parseCSV(toCSV(rows))).toEqual(rows)
 expect(parseCSV('sep=;\r\n영어;뜻\r\n"abc; def";"가, 나"')).toEqual([['영어','뜻'],['abc; def','가, 나']])
 expect(parseCSV('영어\t뜻\t태그\n"take, make"\t"문장\n의미"\t단어')).toEqual([['영어','뜻','태그'],['take, make','문장\n의미','단어']])
 expect(parseCSV('영어;뜻\nread;읽다, 독서하다')).toEqual([['영어','뜻'],['read','읽다, 독서하다']])
 expect(()=>parseCSV('x,'.repeat(520))).toThrow(/열/)
 expect(()=>parseCSV('영어,"닫히지 않은 셀')).toThrow(/따옴표/)
})
it('C05 reads UTF-16 and Korean legacy CSV, and keeps ordinary words that resemble headers',async()=>{
 const {parseSheet,hasHeader}=await import('../src/storage/sheet')
 const data=Buffer.from('\ufeff영어\t뜻\npencil\t연필','utf16le')
 const rows=await parseSheet(new File([data],'test.csv'))
 expect(rows).toEqual([['영어','뜻'],['pencil','연필']])
 const cp949=Buffer.from([0x65,0x6e,0x2c,0x6b,0x6f,0x0a,0x48,0x69,0x2c,0xbe,0xc8,0xb3,0xe7])
 expect(await parseSheet(new File([cp949],'message.CSV'))).toEqual([['en','ko'],['Hi','안녕']])
 expect(hasHeader(rows)).toBe(true)
 expect(hasHeader([['Word','단어'],['day','날']])).toBe(false)
 expect(hasHeader([['Meaning','Sentence'],['안녕','Hi.']])).toBe(true)
 await expect(parseSheet(new File([data],'test.docx'))).rejects.toThrow(/XLSX/)
})
it('C04 keeps names and abbreviations together while respecting intentional line breaks',()=>{
 const lines=[
  'Dr. Lee and Mr. Kim met at 8 a.m. on Jan. 5.',
  'Did A. B. Cole pay $3.50?',
  'We waited on St. Paul Street.',
  'The bus came at 6 p.m.',
  'Meet me later.','He chose plan A.','We chose plan B.',
  'She said, “See you soon!”','Will you join us?'
 ]
 const split=()=>splitText(lines.join(' ')+'\r\nA second line\nOne last line','sentences').map(([en])=>en)
 const expected=[...lines,'A second line','One last line']
 expect(split()).toEqual(expected)
 const previous=Intl.Segmenter
 try{
  Object.defineProperty(Intl,'Segmenter',{value:undefined})
  expect(split()).toEqual(expected)
 }finally{Object.defineProperty(Intl,'Segmenter',{value:previous})}
})
