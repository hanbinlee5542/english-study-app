import {splitPassage} from '../domain/passage'
import { strToU8, unzipSync, zipSync } from 'fflate'
import type { Item,Meta } from '../domain/model'
import {asWords,normalize} from '../domain/grade'

export type Row={en:string;ko:string;example:string;folder:string;tags:string}
export const fields:Record<keyof Row,string>={en:'영어',ko:'뜻',example:'예문',folder:'폴더',tags:'태그'}
export const columns=Object.keys(fields) as (keyof Row)[]
export const maxRows=10000
const limit=16*1024*1024
const aliases={en:['en','eng','english','word','sentence','phrase','영문','영어','단어','표현','영어 표현','문장'],ko:['ko','의미','뜻','한국어','번역','한글','해석','meaning','korean','translation'],example:['예문','example'],folder:['폴더','folder'],tags:['tag','tags','태그']}
export function detectColumns(header:string[]){
 const match=columns.map(k=>header.findIndex(h=>aliases[k].includes(h.trim().toLowerCase())))
 return match[0]>=0?match:columns.map((_,i)=>header[i]==null?-1:i)
}
export function hasHeader(rows:string[][]){
 const head=rows[0]?.map(c=>c.trim().toLowerCase())??[]
 if(!head.some(v=>aliases.en.includes(v)))return false
 return (head.filter(Boolean).length===1&&rows.length>1)||detectColumns(head).slice(1).some(n=>n>=0)
}
export function makeRows(items:Item[],meta:Record<string,Meta>,share=false):string[][]{
 return [Object.values(fields),...items.map(item=>{
  const m=meta[item.id]
  return [item.en,item.ko,item.example??'',share?'':m?.folder??'',share?'':m?.tags.join(', ')??'']
 })]
}
export class SheetError extends Error {}
const maxColumns=512
const tooManyRows=()=>new SheetError('한 번에 10,000행까지 불러올 수 있어요. 표를 나눠 주세요.')
const tooWide=()=>new SheetError('가져올 열을 512개 이내로 줄여 주세요.')

// Preserve literal apostrophes in front of already escaped cells on a round trip.
const dangerous=/^'*[\s\u0000-\u0020]*[=+@＝＋＠－-]/
export function toCSV(rows:string[][]){
 return '\uFEFF'+rows.map(row=>row.map(cell=>'"'+(dangerous.test(cell)?"'":'')+cell.replaceAll('"','""')+'"').join(',')).join('\r\n')
}

function sniffDelimiter(content:string){
 const choices=[',','\t',';']
 const counts=choices.map(()=>[0])
 let quoted=false,first=true,n=0
 // Scan a sample of logical records, ignoring delimiters in quoted fields.
 for(let i=0;i<content.length&&n<16&&i<65536;i++){
   const ch=content[i]
   if(ch==='"'&&(quoted||first)){
     if(quoted&&content[i+1]==='"'){i++;continue}
     quoted=!quoted
   }else if(!quoted){
     if(ch==='\n'||ch==='\r'){
       counts.forEach(c=>c.push(0))
       n++
       first=true
       continue
     }
     const index=choices.indexOf(ch)
     first=index>=0
     if(first)counts[index][n]++
     continue
   }
   first=false
 }
 const scores=counts.map(hits=>{
   if(!hits[0])return -1
   const same=hits.filter(n=>n===hits[0]).length
   return same*1000+Math.min(maxColumns,hits[0])
 })
 return choices[scores.indexOf(Math.max(...scores))]
}

export function parseCSV(raw:string,delimiter?:string):string[][]{
 const out:string[][]=[]
 let content=raw.replace(/^\uFEFF/,'').replaceAll('\r\n','\n')
 const sep=content.match(/^sep=([;,\t])[\r\n]/i)
 if(sep){content=content.slice(sep[0].length);delimiter??=sep[1]}
 delimiter??=sniffDelimiter(content)
 let row:string[]=[], cell='',quoted=false
 function endCell(){
  if(row.length===maxColumns)throw tooWide()
  row.push(cell.startsWith("'")&&dangerous.test(cell.slice(1))?cell.slice(1):cell)
  cell=''
 }
 function endRow(){
  endCell()
  if(row.some(c=>c.trim()))out.push(row)
  row=[]
  if(out.length>maxRows+1)throw tooManyRows()
 }
 for(let i=0;i<content.length;i++){
  const ch=content[i]
  if(ch==='"'&&(quoted||!cell)){
   if(quoted&&content[i+1]==='"'){cell+='"';i++}
   else quoted=!quoted
  }else if((ch==='\n'||ch==='\r')&&!quoted)endRow()
  else if(ch===delimiter&&!quoted)endCell()
  else {
    if(cell.length>65535)throw new SheetError('한 셀에 너무 긴 내용이 있어요. 여러 행으로 나눠 주세요.')
    cell+=ch
  }
 }
 if(quoted)throw new SheetError('닫히지 않은 따옴표가 있어요. CSV의 따옴표를 확인해 주세요.')
 if(cell||row.length)endRow()
 return out
}
function decodeSheet(bytes:Uint8Array,legacy=false){
 const bom=bytes[0]*256+bytes[1]
 const encoding=bom===0xfffe?'utf-16le':bom===0xfeff?'utf-16be':'utf-8'
 try{return new TextDecoder(encoding,{fatal:true}).decode(bytes)}
 catch{
   if(legacy&&encoding==='utf-8'){
     try{return new TextDecoder('euc-kr',{fatal:true}).decode(bytes)}
     catch{/* Direct the learner to save as UTF-8 below. */}
   }
   throw new SheetError('글자를 읽을 수 없어요. UTF-8 형식으로 저장한 뒤 다시 열어 주세요.')
 }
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
 const source=decodeSheet(data)
 if(/<!DOCTYPE|<!ENTITY/i.test(source))throw new SheetError('지원하지 않는 XML 형식이에요.')
 const doc=new DOMParser().parseFromString(source,'application/xml')
 if(doc.getElementsByTagNameNS('*','parsererror').length)throw new SheetError('표 내용을 읽지 못했어요.')
 return doc
}
const tags=(el:Document|Element,name:string)=>el.getElementsByTagNameNS('*',name)
const noTable=()=>new SheetError('읽을 수 있는 첫 번째 시트가 없어요. 시트를 표시한 뒤 다시 저장해 주세요.')
const tableTooLarge=()=>new SheetError('압축을 푼 표가 너무 커요. 파일을 나눠 주세요.')

function readWorkbook(bytes:Uint8Array){
 let total=0
 const take=(targets:string[])=>{
  let count=0
  const seen=new Set<string>()
  return unzipSync(bytes,{filter:file=>{
   if(++count>4096)throw tableTooLarge()
   if(!targets.includes(file.name))return false
   if(seen.has(file.name))throw new SheetError('동일한 시트 파일이 중복되어 있어요. 다른 이름으로 저장해 주세요.')
   seen.add(file.name)
   total+=file.originalSize
   if(total>limit)throw tableTooLarge()
   return true
  }})
 }
 const book='xl/workbook.xml',rels='xl/_rels/workbook.xml.rels'
 const headers=take([book,rels])
 if(!headers[book]||!headers[rels])throw noTable()
 const sheets=tags(parseXML(headers[book]),'sheet')
 const links=Array.from(tags(parseXML(headers[rels]),'Relationship'))
 // The first visible sheet may have moved. Ignore chart sheets, external links
 // and embedded objects, and only extract the requested worksheet and strings.
 for(const sheet of sheets){
   if(['hidden','veryHidden'].includes(sheet.getAttribute('state')??''))continue
   const id=Array.from(sheet.attributes).find(attr=>attr.localName==='id')?.value
   const link=links.find(r=>r.getAttribute('Id')===id)
   if(!link?.getAttribute('Type')?.endsWith('/worksheet'))continue
   if(link.getAttribute('TargetMode')==='External')throw noTable()
   const ref=link.getAttribute('Target')??''
   const path=ref.startsWith('/')?ref.slice(1):'xl/'+ref.replace(/^\.\//,'')
   if(!/^xl\/worksheets\/[^/\\:]+\.xml$/i.test(path))throw noTable()
   const strings='xl/sharedStrings.xml'
   const files=take([strings,path])
   if(!files[path])throw noTable()
   return {strings:files[strings],table:files[path]}
 }
 throw noTable()
}

function richValue(el:Element){
 // Do not repeat phonetic annotations when the same characters have ruby text.
 return Array.from(tags(el,'t')).filter(t=>t.parentElement?.localName!=='rPh').map(t=>t.textContent??'').join('')
}
function colNumber(ref:string){
 const letters=ref.match(/^([A-Z]{1,3})[1-9]\d*$/i)?.[1]?.toUpperCase()
 if(!letters)throw new SheetError('셀 주소를 읽을 수 없어요. 표를 다시 저장해 주세요.')
 let value=0
 for(const letter of letters)value=value*26+letter.charCodeAt(0)-64
 return value-1
}
export function parseXLSX(bytes:Uint8Array){
 const {strings,table}=readWorkbook(bytes)
 const lookup=strings?Array.from(tags(parseXML(strings),'si'),richValue):[]
 const data=tags(parseXML(table),'sheetData')[0]
 if(!data)throw noTable()
 const lines=tags(data,'row')
 const out:string[][]=[]
 for(const line of lines){
   let next=0
   const row:string[]=[]
   for(const c of tags(line,'c')){
     const ref=c.getAttribute('r')
     const col=ref?colNumber(ref):next
     next=col+1
     const type=c.getAttribute('t')
     if(tags(c,'f').length||type==='e')continue
     const raw=tags(c,'v')[0]?.textContent??''
     const value=type==='s'?(/^\d+$/.test(raw)?lookup[Number(raw)]:undefined):type==='inlineStr'?richValue(c):raw
     if(!value?.trim())continue
     if(col>=maxColumns)throw tooWide()
     row[col]=value
   }
   if(row.length)out.push(Array.from({length:row.length},(_,i)=>row[i]??''))
   if(out.length>maxRows+1)throw tooManyRows()
 }
 return out
}
export async function parseSheet(file:File){
 if(file.size>limit)throw new SheetError('16MB 이하의 파일을 선택해 주세요.')
 if(!/\.(xlsx|csv|tsv)$/i.test(file.name))throw new SheetError('CSV, TSV 또는 XLSX 파일을 선택해 주세요.')
 const bytes=new Uint8Array(await file.arrayBuffer())
 const rows=/\.xlsx$/i.test(file.name)?parseXLSX(bytes):parseCSV(decodeSheet(bytes,true),/\.tsv$/i.test(file.name)?'\t':undefined)
 if(!rows.length)throw new SheetError('읽을 수 있는 행이 없어요. 수식은 값으로 바꾼 뒤 저장해 주세요.')
 return rows
}
export const normalizeTerm=(en:string)=>normalize(en)
export function levelOf(en:string){
 const n=asWords(en).length
 return n===1?1:n<=3&&!/[.?!]$/.test(en)?2:n<=3?3:n<=6?4:n<=9?5:n<=13?6:n<=19?7:8
}
export function splitText(text:string,method:'lines'|'words'|'sentences',join?:(left:string,right:string)=>unknown):string[][]{
 if(method==='words'){
  const source=text.normalize('NFC').toLowerCase()
  const words=new Set<string>()
  let pending='',end=0
  for(const match of source.matchAll(/\p{Script=Latin}+(?:['’-]\p{Script=Latin}+)*/gu)){
   const word=match[0]
   // Join before deduplication, and never bridge a comma or a line break.
   if(pending&&join&&/^[ \t]+$/.test(source.slice(end,match.index))&&join(pending,word)){
    words.add(pending+' '+word)
    pending=''
   }else{
    if(pending)words.add(pending)
    pending=word
   }
   end=match.index+word.length
  }
  if(pending)words.add(pending)
  return [...words].map(word=>[word,''])
 }
 if(method==='sentences'){
  return splitPassage(text).map(sentence=>[sentence,''])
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
