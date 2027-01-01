import {handleInvitation} from './handler.ts'

const env=(name:string)=>Deno.env.get(name)?.trim()??''
function key(directory:string,legacy:string){
 try{
  const keys=JSON.parse(env(directory)||'{}')
  if(typeof keys.default==='string'&&keys.default)return keys.default
 }catch{/* Older projects have only the legacy key. */}
 return env(legacy)
}
Deno.serve((req:Request)=>handleInvitation(req,{
 config:{
  supabase:env('SUPABASE_URL').replace(/\/$/,''),
  client:key('SUPABASE_PUBLISHABLE_KEYS','SUPABASE_ANON_KEY'),
  admin:key('SUPABASE_SECRET_KEYS','SUPABASE_SERVICE_ROLE_KEY'),
  sender:env('BREVO_SENDER_EMAIL'),mailKey:env('BREVO_API_KEY')
 },
 send:fetch
}))
