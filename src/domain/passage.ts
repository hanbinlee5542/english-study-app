// Keep an explicit line break. The editor lets the learner override any automatic boundary.
function continues(before:string,after:string) {
  if (/\b(?:Mr|Mrs|Ms|Dr|Prof|Rev|Gen|Capt|Sgt|Lt|Col|Sen|Rep|Mt|e\.g|i\.e|vs)\.$/i.test(before))return true
  if (/\b(?:No|Fig|Ch|Vol|p|pp|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.$/i.test(before)&&/^\d/.test(after))return true
  if (/\b(?:a\.m|p\.m|U\.S|U\.K|U\.N|D\.C|etc)\.$/i.test(before)&&/^[a-z]/.test(after))return true
  if (/\bU\.S\.$/.test(before)&&/^(?:Army|Air|Navy|Senate|Congress|Embassy|Open|Supreme|Department|President)\b/.test(after))return true
  if (!/^[A-Z]/.test(after)||/^(?:A|An|The|I|You|He|She|It|We|They|How|Why|When|What|This|That|Then|Now|Please|My|If|But|Do|Can|And|Is|Are)\b/.test(after))return false
  return /(?:^|\s|["“(])(?:[A-Z]|St|Sr|Jr)\.$/.test(before)
}

export function splitPassage(source:string) {
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('en',{granularity:'sentence'}):undefined
  const result:string[]=[]
  for(const line of source.split(/\r\n?|\n/)){
    if(!line.trim())continue
    const segments=segmenter?
      Array.from(segmenter.segment(line),v=>v.segment):
      line.split(/(?<=[.?!]["”’')\]]{0,2})\s+/u)
    let buffer=''
    for(const text of segments){
      const part=text.trim()
      if(!part)continue
      if(buffer&&continues(buffer,part))buffer+=' '+part
      else {
        if(buffer)result.push(buffer)
        buffer=part
      }
    }
    if(buffer)result.push(buffer)
  }
  return result
}
