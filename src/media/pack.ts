// One small table of big-endian offsets plus the raw MP3s. The Worker
// exposes one selected track, never a directory or the containing file.
export const tracksPerFile=32
export const headerBytes=4*(tracksPerFile+1)
export const maxTrackBytes=512*1024

export function packTrack(bytes:ArrayBuffer,slot:number){
 if(bytes.byteLength<headerBytes||bytes.byteLength>headerBytes+tracksPerFile*maxTrackBytes||
   !Number.isInteger(slot)||slot<0||slot>=tracksPerFile)return
 const view=new DataView(bytes)
 if(view.getUint32(0)!==headerBytes||view.getUint32(headerBytes-4)!==bytes.byteLength)return
 let offset=headerBytes
 for(let n=1;n<=tracksPerFile;n++){
  const next=view.getUint32(n*4)
  if(next<offset||next-offset>maxTrackBytes||next>bytes.byteLength)return
  offset=next
 }
 const start=view.getUint32(4*slot),end=view.getUint32(4*(slot+1))
 if(end-start<4||view.getUint8(start)!==255||(view.getUint8(start+1)&0xe0)!==0xe0)return
 return bytes.slice(start,end)
}
