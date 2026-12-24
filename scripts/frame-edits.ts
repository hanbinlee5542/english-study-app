type TextFields={en:string,ko:string,literal:string,alt:string}
type Edit={edition:number,field:keyof TextFields,from:string,to:string}

// Keep a reviewed correction local to one frame/slot pair. The bank still
// builds the same ID and checks the action position, translations and chunks.
export function readFrameEdits(source:string[]){
 const edits=new Map<string,Edit[]>()
 const previous:Record<string,TextFields[]>={}
 let edition=0
 for(const row of source){
  // An editor trimming the last field could join two words. Keep the
  // surrounding space outside the replacement on both sides.
  if(row!==row.trim())throw Error('Unexpected edge whitespace in frame edit '+row)
  if(row.startsWith('@')){
   const next=Number(row.slice(1))
   if(!Number.isInteger(next)||next!==edition+1)throw Error('Invalid edit group '+row)
   edition=next
   continue
  }
  const [frames,slots,fields,from,to,...extra]=row.split('|')
  if(!edition||!frames||!slots||!fields||!from||!to||from===to||extra.length)throw Error('Invalid frame edit '+row)
  for(const frame of frames.split(' '))for(const slot of slots.split(' ')){
   const key=frame+':'+slot
   const group=edits.get(key)??[]
   for(const field of fields.split(' ')){
    if(field!=='en'&&field!=='ko'&&field!=='literal'&&field!=='alt')throw Error('Unknown frame field '+field)
    if(group.some(edit=>edit.edition===edition&&edit.field===field&&edit.from===from))throw Error('Duplicate frame edit '+key+' '+field)
    group.push({edition,field,from,to})
   }
   edits.set(key,group)
  }
 }
 return {
  previous,
  apply(frame:string,slot:string,original:TextFields){
   const key=frame+':'+slot
   const group=edits.get(key)
   if(!group)return original
   const output={...original}
   const history:TextFields[]=[]
   let last=0
   for(const {edition,field,from,to} of group){
    // Edits in the same release produce one version of a given question.
    if(edition!==last){
     history.push({...output})
     last=edition
    }
    if(!output[field].includes(from))throw Error('Missing text for '+key+' '+field+' / '+from)
    output[field]=output[field].replaceAll(from,()=>to)
   }
   previous[key]=history
   edits.delete(key)
   return output
  },
  check(){
   if(edits.size)throw Error('Unmatched frame edits '+[...edits.keys()].join(', '))
  }
 }
}
