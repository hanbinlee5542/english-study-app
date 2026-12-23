import {expect,it} from 'vitest'
import type {Item,Question} from '../src/domain/model'
import {hintPrefixes,hintsFor} from '../src/domain/hints'

const item:Item={id:'s',en:'Please take a seat.',ko:'앉으세요.',topic:'일상',level:4,grade:1,example:'Please take a seat.',tip:'take a seat는 앉는다는 뜻이에요.',grammar:'명령문'}
const q:Question={id:'q',item:'s',type:'speak',retry:0,choices:[],words:[],gap:1}
it('F03 — never reveal the last informative unit by stepping through hints',()=>{
 expect(hintPrefixes("Let's go.").letters.at(-1)).toBe("Let's g")
 expect(hintPrefixes('네!')).toEqual({letters:[],words:[]})
 expect(hintPrefixes(item.en).words).toEqual(['Please','take','a'])
 expect(hintPrefixes(item.ko).letters.at(-1)).toBe('앉으세')
})
it('P04 P07 P10 — hide answers in grammar tips, examples and model voice',()=>{
 const spoken=hintsFor(item,q)
 expect(spoken).toMatchObject({tip:'',audio:false,example:'',grammar:'명령문'})
 const blank=hintsFor(item,{...q,type:'blank'})
 expect(blank).toMatchObject({tip:'',example:''})
 const dictation=hintsFor(item,{...q,type:'dictate'})
 expect(dictation.meaning).toMatch(/앉.*…/)
 expect(dictation.example).toBe('')
 expect(dictation.tip).toBe('')
})
