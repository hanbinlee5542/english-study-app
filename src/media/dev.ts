import {registerClips} from './clips'
import {baseItems} from '../content/bank'
import {withSpellingReadings} from './lines'

export async function loadDevMedia(){
 try{
  const res=await fetch('/__local-speech/lines',{cache:'no-store'})
  if(!res.ok)return
  const lines:unknown=await res.json()
  if(!Array.isArray(lines)||lines.some(s=>typeof s!=='string'))return
  registerClips(()=>withSpellingReadings(new Map(lines.map((key,i)=>[key,i])),baseItems),lines.length,async(index,signal)=>{
   const clip=await fetch('/__local-speech/'+index,{signal,cache:'no-store',redirect:'error'})
   if(clip.ok&&clip.headers.get('content-type')==='audio/mpeg')return clip.blob()
  })
 }catch{/* The optional operator cache might not be present. */}
}
