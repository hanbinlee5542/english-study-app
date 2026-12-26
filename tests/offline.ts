import {expect,test,type BrowserContext,type Page} from '@playwright/test'

const phoneProject=()=>{
 const {isMobile,hasTouch}=test.info().project.use
 return isMobile===true&&hasTouch===true
}

// Dedicated scenarios, including custom test fixtures, must be explicitly
// routed to a phone. Fail before changing the browser's connection.
export async function setPhoneOffline(context:BrowserContext,offline:boolean){
 if(!phoneProject()||!test.info().tags.includes('@phone-offline'))
  throw Error('네트워크 전환은 휴대폰 전용 시험에서만 가능해요.')
 await context.setOffline(offline)
}

// The shared scenarios exercise the same scoring and persistence on both
// platforms. Desktop stays online. Only phone projects change connectivity.
export async function studyConnection(context:BrowserContext,restore=false){
 const phone=phoneProject()
 if(phone)await context.setOffline(!restore)
 await expect.poll(()=>context.pages()[0].evaluate(()=>navigator.onLine)).toBe(!phone||restore)
}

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
