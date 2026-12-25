// Keep setup and cleanup in the runner process. Closing a Windows command
// wrapper may leave its preview server alive after every test has finished.
import {preview,createServer} from 'vite'

export default async function serveTests(config){
 const targets=new Set(config.projects.map(p=>p.use.baseURL))
 if(targets.size!==1)throw Error('시험 주소가 맞지 않아요.')
 const base=targets.values().next().value
 const port=Number(new URL(base).port)
 if(![4173,4174,5176].includes(port)||base!=='http://127.0.0.1:'+port+'/')throw Error('로컬 시험 주소가 필요해요.')
 const options={host:'127.0.0.1',port,strictPort:true,open:false}
 if(port===5176){
  const app=await createServer({mode:'integration',server:{...options,hmr:false,watch:null}})
  try{await app.listen()}catch(error){await app.close();throw error}
  return ()=>app.close()
 }
 const app=await preview({preview:options})
 return ()=>app.close()
}
