import {expect,type Page} from '@playwright/test'

// A registration can be ready before this document can use it. WebKit can
// also keep reporting "activating" after the worker is already serving files.
export async function waitForOfflinePack(page:Page){
 await expect.poll(()=>page.evaluate(async()=>{
  const sw=navigator.serviceWorker
  const worker=sw.controller
  if(!worker)return 'no controller'
  return new Promise<string>(resolve=>{
   const {port1,port2}=new MessageChannel()
   const timer=setTimeout(()=>{port1.close();resolve('no reply')},1000)
   port1.onmessage=({data})=>{
    clearTimeout(timer)
    port1.close()
    resolve(worker===sw.controller&&data?.total>0&&data?.missing===0?'ready':'incomplete')
   }
   worker.postMessage('dayling.status',[port2])
  })
 }),{timeout:12000}).toBe('ready')
}
