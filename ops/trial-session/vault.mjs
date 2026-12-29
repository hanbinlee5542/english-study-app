import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createServer} from 'node:net'
import {join,relative,isAbsolute} from 'node:path'
import {existsSync,realpathSync} from 'node:fs'

function shell(){
 const program=process.env.ProgramFiles
 const apps=join(program,'WindowsApps')
 const candidates=[join(program,'PowerShell','7'),...(process.env.PATH??'').split(';')]
 for(const dir of candidates){
  if(!isAbsolute(dir))continue
  const exe=join(dir,'pwsh.exe')
  if(!existsSync(exe))continue
  const full=realpathSync.native(exe)
  if(relative(program,full).toLowerCase()==='powershell\\7\\pwsh.exe'||
     /^(?:openai\.codex|microsoft\.powershell)[^\\]*\\(?:[^\\]+\\)*pwsh\.exe$/i.test(relative(apps,full)))return full
 }
 throw new Stop('powershell-required')
}

export class Stop extends Error{
 constructor(code){ super(code);this.code=code }
}
export function requireThat(ok,code='invalid'){if(!ok)throw new Stop(code)}
export const fingerprint=/^[\da-f]{64}$/
export function vault(binding,scope='trial'){
 requireThat(fingerprint.test(binding)&&['selftest','trial'].includes(scope),'binding')
 const path=fileURLToPath(new URL('./vault.ps1',import.meta.url))
 const run=(action,record)=>{
  requireThat(process.platform==='win32','windows-required')
  const input=record===undefined?Buffer.alloc(0):Buffer.from(JSON.stringify(record))
  let child
  try{
   const pwsh=shell()
   child=spawnSync(pwsh,['-NoProfile','-NonInteractive','-File',path,'-Action',action,'-Binding',binding,'-Scope',scope],
    {input,stdio:['pipe','pipe','pipe'],windowsHide:true,timeout:15000,maxBuffer:32768})
   if(child.status===3&&action!=='store')return null
   requireThat(child.status===0&&!child.stderr?.length,'vault')
   if(action!=='read'){requireThat(!child.stdout.length,'vault');return true}
   return JSON.parse(child.stdout.toString('utf8'))
  }catch{throw new Stop('vault')}
  finally{input.fill(0);child?.stdout?.fill(0);child?.stderr?.fill(0)}
 }
 return {read:()=>run('read'),exists:()=>!!run('exists'),save:data=>run('store',data),remove:()=>run('remove')}
}

// A process-scoped exclusive lock, not a daemon. No data is accepted on the
// local named pipe. A crash releases it without leaving a stale lock file.
export async function exclusive(binding,fn){
 requireThat(fingerprint.test(binding),'binding')
 const name=process.platform==='win32'?'\\\\.\\pipe\\DaylingQA-'+binding:'\0DaylingQA-'+binding
 const lock=createServer(s=>s.destroy())
 await new Promise((resolve,reject)=>{
  lock.once('error',()=>reject(new Stop('in-use')))
  lock.listen({path:name,exclusive:true},resolve)
 })
 try{return await fn()}finally{await new Promise(resolve=>lock.close(resolve))}
}
