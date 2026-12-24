import {it,expect} from 'vitest'
import {readFileSync,readdirSync} from 'node:fs'
import {checkedReviews,decodeLessonPack} from '../src/content/lessons'
import {encodeInline,reviewRows,practiceReviews} from '../scripts/inline-text'
import {inlineText} from '../src/content/pack'
import {readReceipts} from '../src/domain/validation'

it('preserves every Korean sense, version and exclusion while packing review records',()=>{
 const dir='content/validation/'
 const files=readdirSync(dir).filter(f=>f.endsWith('.txt')).map(f=>dir+f)
 const source=Object.fromEntries(files.map(f=>[f,readFileSync(f,'utf8')]))
 const examples={...source,'blocked.txt':'@1\r\nuser-test|한 줄|0|x1|교정 대기\r\n'}
 const restored=Object.fromEntries(Object.entries(examples).map(([f,s])=>[f,inlineText(encodeInline(s))]))
 expect(readReceipts(restored)).toEqual(readReceipts(examples))
 expect(restored).toEqual(examples)
 for(const file of ['reading-cues','in-context']){
  const data=readFileSync('src/content/'+file+'.txt','utf8')
  const encoded=encodeInline(data)
  expect(encoded.length).toBeLessThan(Buffer.byteLength(data))
  expect(inlineText(encoded)).toBe(data)
  expect(inlineText(data)).toBe(data)
 }
})

it('stops on an incomplete packed review instead of assuming approval',()=>{
 expect(()=>inlineText('gzip:AAAA')).toThrow(/자료 압축/)
 expect(()=>inlineText(encodeInline('노트').slice(0,-8))).toThrow()
})

it('reassembles identical review records from the starter files and the matching lesson pack',()=>{
 const dir='content/validation/'
 const files=readdirSync(dir).filter(f=>f.endsWith('.txt')).sort()
 const source=Object.fromEntries(files.map(f=>[f,readFileSync(dir+f,'utf8')]))
 const basic=readReceipts(Object.fromEntries(files.map(f=>[f,reviewRows(source[f],false)])))
 const {tag}=practiceReviews()
 const {reviews}=decodeLessonPack(readFileSync('public/data/lessons.bin'),tag)
 expect(reviews?.size).toBeGreaterThan(0)
 expect(basic.size+reviews!.size).toBe(readReceipts(source).size)
 expect(new Map([...basic,...reviews!])).toEqual(readReceipts(source))
 expect([...basic.keys()].every(key=>key.startsWith('base-'))).toBe(true)
 expect(()=>checkedReviews(undefined,tag)).toThrow(/버전/)
 expect(()=>checkedReviews({tag:'previous',files:{}},tag)).toThrow(/버전/)
 expect(()=>checkedReviews({tag,files:{x:'@0\nbase-a|1|0|b'}},tag)).toThrow(/기록 오류/)
 const sample='# data\r\n@1\r\nphrase:x|느낌|0|az|뜻 오류\r\nbase-y|물|0|ad'
 expect(reviewRows(sample,true)).toBe('@1\nphrase:x|느낌|0|az|뜻 오류')
 expect(reviewRows(sample,false)).toBe('@1\nbase-y|물|0|ad')
})
