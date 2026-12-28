import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gzipSync} from 'node:zlib'
import type {Plugin} from 'vite'

export function encodeInline(text:string){
 return 'gzip:'+gzipSync(text,{level:9}).toString('base64')
}

// Match by stable ID, never by an editable row number. Both halves retain
// the original batch, grade and exclusion reasons.
export function reviewRows(text:string,practice:boolean){
 return text.split(/\r?\n/).filter(row=>{
  const value=row.trim()
  if(!value||value.startsWith('#'))return false
  return value.startsWith('@')||/^(?:drill|phrase|lesson):/.test(value)===practice
 }).join('\n')
}

export function practiceReviews(){
 const dir='content/validation/'
 const files:Record<string,string>={}
 for(const file of readdirSync(dir).filter(f=>f.endsWith('.txt')).sort()){
  const rows=reviewRows(readFileSync(dir+file,'utf8'),true)
  if(rows.includes('|'))files[file]=rows
 }
 const tag=createHash('sha256').update(JSON.stringify(files)).digest('hex')
 return {tag,files}
}

// Raw text remains readable in the repository, tests and development server.
// All lessons, including their approvals, load in the same optional request.
export function packInlineText():Plugin{
 return {
  name:'dayling-inline-text',
  apply:'build',
  enforce:'pre',
  config(){
   return {define:{'import.meta.env.DAYLING_PRACTICE_TAG':JSON.stringify(practiceReviews().tag)}}
  },
  load(id){
   const [path,query]=id.split('?')
   if(query!=='raw')return
   const normal=path.replaceAll('\\','/')
   const review=/\/content\/validation\/[^/]+\.txt$/.test(normal)
   if(!review&&!/\/src\/content\/(?:reading-cues|example-cues|in-context|phrase-notes)\.txt$/.test(normal))return
   this.addWatchFile(path)
   const text=readFileSync(path,'utf8')
   const data=review?reviewRows(text,false):text
   return 'export default '+JSON.stringify(data.length<500?data:encodeInline(data))
  },
 }
}
