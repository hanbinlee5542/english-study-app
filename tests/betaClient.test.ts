import {afterEach,expect,it,vi} from 'vitest'

afterEach(()=>{
 vi.unstubAllEnvs()
 vi.unstubAllGlobals()
 vi.resetModules()
})

async function fresh(scope?:string,endpoint?:string){
 vi.resetModules()
 vi.stubEnv('VITE_SUPABASE_URL',endpoint)
 vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY',endpoint?'sb_publishable_local_fixture':undefined)
 vi.stubGlobal('__DAYLING_SCOPE__',scope)
 return import('../src/storage/cloud')
}

it.each(['intro','all'])('waits for the beta runtime client independently of local credentials in %s',async scope=>{
 const cloud=await fresh(scope)
 expect(cloud.enabled).toBe(true)
 await expect(cloud.currentUser()).rejects.toThrow('접근 권한')
 const account={id:'fixture',email:'fixture@example.invalid'}
 vi.stubGlobal('daylingAccess',{account})
 await expect(cloud.currentUser()).resolves.toEqual(account)
})
it('keeps the ordinary unsigned application local and the configured application enabled',async()=>{
 expect((await fresh()).enabled).toBe(false)
 expect((await fresh('unknown')).enabled).toBe(false)
 expect((await fresh(undefined,'invalid')).enabled).toBe(false)
 expect((await fresh(undefined,'https://demo.supabase.co')).enabled).toBe(true)
})
it.each([
 ['intro','dayling.member','dayling.session.demo.supabase.co'],
 ['all','dayling.member','dayling.session.demo.supabase.co'],
 [undefined,'dayling.session.demo.supabase.co','dayling.member']
])('keeps storage subscriptions separate for %s',async(scope,own,other)=>{
 const cloud=await fresh(scope,'https://demo.supabase.co')
 const changes=vi.fn(),tab=new EventTarget()
 const send=(key:string|null|undefined)=>tab.dispatchEvent(Object.assign(new Event('storage'),{key}))
 vi.stubGlobal('window',tab)
 const stop=cloud.watchStartupAccount(changes)
 send(other)
 expect(changes).not.toHaveBeenCalled()
 send(own)
 send(null)
 expect(changes).toHaveBeenCalledTimes(2)
 stop()
 send(own)
 expect(changes).toHaveBeenCalledTimes(2)
})
