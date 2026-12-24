import {gunzipSync} from 'fflate'

// Check the declared size before allocating space, including when a host
// returns its HTML error page with a success status.
export function decodeTextPack(bytes:Uint8Array){
 if(bytes.length<18||bytes[0]!==31||bytes[1]!==139)throw Error('자료 압축 형식 오류')
 const size=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(bytes.length-4,true)
 if(!size||size>32*1024*1024)throw Error('자료 크기 오류')
 const plain=gunzipSync(bytes)
 if(plain.byteLength!==size)throw Error('불완전한 학습 자료')
 return new TextDecoder('utf-8',{fatal:true}).decode(plain)
}

// The production build inlines large dictionaries and review ledgers to
// keep offline starts independent of the two optional lesson downloads.
export function inlineText(data:string){
 if(!data.startsWith('gzip:'))return data
 const source=atob(data.slice(5))
 const bytes=new Uint8Array(source.length)
 for(let n=0;n<source.length;n++)bytes[n]=source.charCodeAt(n)
 return decodeTextPack(bytes)
}
