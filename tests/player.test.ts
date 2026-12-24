import {afterEach,expect,it,vi} from 'vitest'
import {clearPlaylist,readCardProgress,readPosition,rememberCardProgress,rememberedList,rememberList,rememberPosition,type PlayList} from '../src/storage/player'

const deck:PlayList={owner:'one',view:'cards',ids:['a','b','c'],senses:{a:'사과'}}
const checkpoint={owner:deck.owner,item:'b',flip:true,review:['c','a'],finished:false}
function setup(){
 const data=new Map<string,string>()
 vi.stubGlobal('sessionStorage',{
  getItem:(key:string)=>data.get(key)??null,
  removeItem:(key:string)=>data.delete(key),
  setItem:(key:string,value:string)=>data.set(key,value),
 })
 rememberList(deck)
 rememberCardProgress(checkpoint)
 return data
}
afterEach(()=>vi.unstubAllGlobals())

it('C03, D02 — keep card state for the same deck and sense only, independent of listening',()=>{
 const data=setup()
 rememberList({...deck,view:'player'})
 rememberPosition(deck.owner,'c')
 rememberList({...deck,ids:[...deck.ids]})
 expect(readCardProgress(deck.owner,deck.ids)).toEqual({position:1,review:['c','a'],flip:true,finished:false})
 expect(readCardProgress('two',deck.ids)).toBeUndefined()
 expect(rememberedList('two','cards')).toBeUndefined()
 expect(readPosition('two',deck.ids)).toBe(0)
 rememberList({...deck,senses:{a:'사과하다'}})
 expect(readCardProgress(deck.owner,deck.ids)).toBeUndefined()
 rememberCardProgress(checkpoint)
 const reordered={...deck,ids:['c','a','b'],senses:{a:'사과하다'}}
 expect(rememberList(reordered).ids).toEqual(deck.ids)
 expect(readCardProgress(deck.owner,deck.ids)?.position).toBe(1)
 rememberList(reordered,true)
 expect(readCardProgress(deck.owner,deck.ids)).toBeUndefined()
 rememberCardProgress(checkpoint)
 rememberList({...reordered,ids:['c','a','d']})
 expect(readCardProgress(deck.owner,deck.ids)).toBeUndefined()
 expect(readPosition(deck.owner,deck.ids)).toBe(2)
 clearPlaylist()
 expect(data.size).toBe(0)
})
it('C03, D06 — discard stale or corrupt checkpoints without reopening removed cards',()=>{
 const data=setup()
 rememberCardProgress({...checkpoint,review:['c','a','c','removed']})
 expect(readCardProgress(deck.owner,['b','c'])).toEqual({position:0,flip:true,review:['c'],finished:false})
 expect(readCardProgress(deck.owner,['a'])).toBeUndefined()
 data.set('cards-progress','{')
 expect(readCardProgress(deck.owner,deck.ids)).toBeUndefined()
 rememberCardProgress(checkpoint)
 vi.spyOn(sessionStorage,'setItem').mockImplementation(()=>{throw new Error('Storage is full')})
 rememberCardProgress({...checkpoint,item:'c'})
 expect(readCardProgress(deck.owner,deck.ids)).toBeUndefined()
 expect(rememberedList(deck.owner,'cards')).toEqual(deck)
})
