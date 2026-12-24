import {handleCode} from './handler.ts'
const env=(key:string)=>Deno.env.get(key)?.trim()??''
function key(directory:string,legacy:string){
 try{
  const entries=JSON.parse(env(directory)||'{}')
  if(typeof entries.default==='string'&&entries.default)return entries.default
 }catch{/* Use the existing project key if present. */}
 return env(legacy)
}

Deno.serve((req:Request)=>handleCode(req,{
 config:{
  supabase:env('SUPABASE_URL').replace(/\/$/,''),
  admin:key('SUPABASE_SECRET_KEYS','SUPABASE_SERVICE_ROLE_KEY'),
  client:key('SUPABASE_PUBLISHABLE_KEYS','SUPABASE_ANON_KEY'),
  sender:env('BREVO_SENDER_EMAIL'),mailKey:env('BREVO_API_KEY')
 },
 send:fetch,background:(work)=>EdgeRuntime.waitUntil(work),
 report:(stage,status)=>console.error('dayling-code',stage,status)
}))
