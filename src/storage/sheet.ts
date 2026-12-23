import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import type { Item,Meta } from '../domain/model'
import {asWords,normalize} from '../domain/grade'

export type Row={en:string;ko:string;example:string;folder:string;tags:string}
export const fields:Record<keyof Row,string>={en:'영어',ko:'뜻',example:'예문',folder:'폴더',tags:'태그'}
export const columns=Object.keys(fields) as (keyof Row)[]
export const maxRows=10000
const limit=16*1024*1024
const aliases={en:['en','english','word','영문','영어','단어','표현'],ko:['ko','의미','뜻','한국어','번역','한글','해석','meaning','korean'],example:['예문','example'],folder:['폴더','folder'],tags:['tag','tags','태그']}
export function detectColumns(header:string[]){
 const match=columns.map(k=>header.findIndex(h=>aliases[k].includes(h.trim().toLowerCase())))
 return match[0]>=0?match:columns.map((_,i)=>header[i]==null?-1:i)
}
export function hasHeader(rows:string[][]){
 return !!rows[0]?.some(c=>aliases.en.includes(c.trim().toLowerCase()))
}
export function makeRows(items:Item[],meta:Record<string,Meta>,share=false):string[][]{
 return [Object.values(fields),...items.map(item=>{
  const m=meta[item.id]
  return [item.en,item.ko,item.example??'',share?'':m?.folder??'',share?'':m?.tags.join(', ')??'']
 })]
}
// Always quote CSV cells and guard leading spreadsheet formula characters.
const dangerous=/^[\u0000-\u0020]*[=+@-]/
export function toCSV(rows:string[][]){
 return '\uFEFF'+rows.map(row=>row.map(cell=>'"'+(dangerous.test(cell)?"'":'')+cell.replaceAll('"','""')+'"').join(',')).join('\r\n')
}
export function parseCSV(raw:string,delimiter=','):string[][]{
 const out:string[][]=[]
 const content=raw.replace(/^\uFEFF/,'').replaceAll('\r\n','\n')
 let row:string[]=[], cell='',quoted=false
 function endCell(){
  row.push(cell.startsWith("'")&&dangerous.test(cell.slice(1))?cell.slice(1):cell)
  cell=''
 }
 function endRow(){
  endCell()
  if(row.some(c=>c.trim()))out.push(row)
  row=[]
  if(out.length>maxRows+1)throw new Error('한 번에 10,000행까지 불러올 수 있어요.')
 }
 for(let i=0;i<content.length;i++){
  const ch=content[i]
  if(ch==='"'&&(quoted||!cell)){
   if(quoted&&content[i+1]==='"'){cell+='"';i++}
   else quoted=!quoted
  }else if((ch==='\n'||ch==='\r')&&!quoted)endRow()
  else if(ch===delimiter&&!quoted)endCell()
  else cell+=ch
 }
 if(quoted)throw new Error('닫히지 않은 따옴표가 있어요.')
 if(cell||row.length)endRow()
 return out
}
const xml=(v:string)=>v.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const relationships=(type:string,target:string)=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+type+'" Target="'+target+'"/></Relationships>'
export function toXLSX(rows:string[][]){
 const sheet=rows.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((v,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join('')+'</row>').join('')
 return zipSync({
 '[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
 '_rels/.rels':strToU8(relationships('officeDocument','xl/workbook.xml')),
 'xl/workbook.xml':strToU8('<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Dayling" sheetId="1" r:id="rId1"/></sheets></workbook>'),
 'xl/_rels/workbook.xml.rels':strToU8(relationships('worksheet','worksheets/sheet1.xml')),
 'xl/worksheets/sheet1.xml':strToU8('<worksheet xmlns="'+ns+'"><sheetData>'+sheet+'</sheetData></worksheet>')
 })
}
function parseXML(data:Uint8Array){
 const source=strFromU8(data)
 if(/<!DOCTYPE|<!ENTITY/i.test(source))throw new Error('지원하지 않는 XML 형식이에요.')
 const doc=new DOMParser().parseFromString(source,'application/xml')
 if(doc.querySelector('parsererror'))throw new Error('표 내용을 읽지 못했어요.')
 return doc
}
export function parseXLSX(bytes:Uint8Array){
 let total=0
 const files=unzipSync(bytes,{filter:entry=>{
   if(!/^xl\/(sharedStrings|worksheets\/sheet1)\.xml$/.test(entry.name))return false
   total+=entry.originalSize
   if(total>limit)throw new Error('압축을 푼 표가 너무 커요. 파일을 나눠 주세요.')
   return true
 }})
 const strings=files['xl/sharedStrings.xml']
 const table=files['xl/worksheets/sheet1.xml']
 if(!table)throw new Error('첫 번째 워크시트를 찾지 못했어요.')
 const lookup=strings?[...parseXML(strings).getElementsByTagNameNS('*','si')].map(el=>el.textContent??''):[]
 const doc=parseXML(table)
 const lines=doc.getElementsByTagNameNS('*','row')
 if(lines.length>maxRows+1)throw new Error('한 번에 10,000행까지 불러올 수 있어요.')
 return [...lines].map(r=>{
   const row:string[]=[]
   for(const c of r.getElementsByTagNameNS('*','c')){
     const ref=c.getAttribute('r')??''
     const match=ref.match(/^([A-Z])\d+$/)
     if(!match)continue
     const col=match[1].charCodeAt(0)-65
     const type=c.getAttribute('t')
     const raw=c.getElementsByTagNameNS('*','v')[0]?.textContent??''
     const formula=!!c.getElementsByTagNameNS('*','f').length
     row[col]=formula?'':type==='s'?lookup[Number(raw)]??'':type==='inlineStr'?c.textContent??'':raw
   }
   return Array.from({length:row.length},(_,i)=>row[i]??'')
 }).filter(r=>r.some(c=>c.trim()))
}
export async function parseSheet(file:File){
 if(file.size>limit)throw new Error('16MB 이하의 파일을 선택해 주세요.')
 const rows=/\.xlsx$/i.test(file.name)?parseXLSX(new Uint8Array(await file.arrayBuffer())):parseCSV(await file.text())
 if(!rows.length)throw new Error('읽을 수 있는 행이 없어요.')
 return rows
}
export const normalizeTerm=(en:string)=>normalize(en)
export function levelOf(en:string){
 const n=asWords(en).length
 return n===1?1:n<=3&&!/[.?!]$/.test(en)?2:n<=3?3:n<=6?4:n<=9?5:n<=13?6:n<=19?7:8
}
export function splitText(text:string,method:'lines'|'words'|'sentences'):string[][]{
 if(method==='words'){
  const matches=text.match(/[a-zA-Z]+(?:['’-][a-zA-Z]+)*/g)??[]
  return [...new Set(matches.map(w=>w.toLowerCase()))].map(w=>[w,''])
 }
 if(method==='sentences'){
  const segmenter=new Intl.Segmenter('en',{granularity:'sentence'})
  return [...segmenter.segment(text)].flatMap(s=>s.segment.trim()?[[s.segment.trim(),'']]:[])
 }
 return text.split(/\r?\n/).filter(l=>l.trim()).map(l=>l.split(/\t|\s+[-–]\s+|\|/).map(v=>v.trim()))
}
// Keep a saved part within both import limits, including tags and XML escaping.
export function exportGroups(rows:string[][]){
 const groups:{first:number,rows:string[][]}[]=[]
 let size=0
 for(let i=0;i<rows.length;i++){
  const row=rows[i]
  const estimate=row.reduce((n,cell)=>n+100+cell.length*5,100)
  if(!i||groups.at(-1)!.rows.length>=maxRows||size+estimate>limit-2048){
    groups.push({first:i,rows:[]})
    size=0
  }
  groups.at(-1)!.rows.push(row)
  size+=estimate
 }
 return groups
}
