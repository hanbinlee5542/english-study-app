import type {Patch,Rpc} from './merge'
export type ExchangePage=Awaited<ReturnType<Rpc>>&{next_key?:string|null}
type Request=(after:string|null,patch:Patch)=>Promise<ExchangePage>
function invalid():never{throw Error('동기화 응답을 확인할 수 없어요.')}

// A single session can refer to a custom term or an answer on another page.
// Keep the pages in memory until one consistent revision has arrived in full.
export async function receiveChanges(expected:number,patch:Patch,request:Request,progress?:(size:number)=>void):ReturnType<Rpc>{
 for(let attempt=0;attempt<3;attempt++){
  const documents:Patch=Object.create(null)
  let after:string|null=null,revision:number|undefined,received=0
  for(;;){
   const page=await request(after,after===null&&attempt===0?patch:{})
   if(!page||typeof page.accepted!=='boolean'||!Number.isSafeInteger(page.revision))invalid()
   if(page.accepted){
    if(after!==null||attempt>0||page.next_key!=null)invalid()
    return page
   }
   if(page.revision<=expected||!page.documents||typeof page.documents!=='object'||Array.isArray(page.documents))invalid()
   if(revision!==undefined&&page.revision!==revision)break
   revision=page.revision
   const entries=Object.entries(page.documents)
   if(!entries.length)invalid()
   for(const [key,value] of entries){
    if(Object.hasOwn(documents,key)||key==='__proto__')invalid()
    documents[key]=value
    received++
   }
   if(page.next_key==null)return {accepted:false,revision,documents}
   if(typeof page.next_key!=='string'||!page.next_key||!Object.hasOwn(page.documents,page.next_key))invalid()
   after=page.next_key
   progress?.(received)
  }
 }
 throw Error('기록을 받는 동안 다른 기기에서 내용이 계속 바뀌었어요.')
}
