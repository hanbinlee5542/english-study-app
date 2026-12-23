// Match only complete cardinal expressions. Preserve digit sequences (codes,
// phone numbers), signs and decimal places instead of rounding user input.
const small='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const tens='- - twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
type Part={value:number,end:number}
export type Unit={source:string,key:string}

function underHundred(words:string[],start:number):Part|undefined{
 const word=words[start]
 if(!word)return
 const value=small.indexOf(word)
 if(value>=0)return {value,end:start+1}
 const [first,last,rest]=word.split('-')
 const decade=tens.indexOf(first)
 if(decade<2||rest!==undefined)return
 const digit=small.indexOf(last??words[start+1])
 if(digit>0&&digit<10)return {value:decade*10+digit,end:start+(last?1:2)}
 if(last===undefined)return {value:decade*10,end:start+1}
}
function hundreds(words:string[],start:number):Part|undefined{
 const first=words[start]==='a'&&words[start+1]==='hundred'?1:small.indexOf(words[start])
 if(first<1||first>9||words[start+1]!=='hundred')return underHundred(words,start)
 const end=start+2
 const tail=underHundred(words,words[end]==='and'?end+1:end)
 if(tail?.value&&words[tail.end]!=='hundred')return {value:first*100+tail.value,end:tail.end}
 return {value:first*100,end}
}
function cardinal(words:string[],start:number){
 const main=words[start]==='a'&&words[start+1]==='thousand'?{value:1,end:start+1}:hundreds(words,start)
 if(!main?.value||words[main.end]!=='thousand')return main
 const end=main.end+1
 const tail=hundreds(words,words[end]==='and'?end+1:end)
 if(tail?.value&&words[tail.end]!=='thousand')return {value:main.value*1000+tail.value,end:tail.end}
 return {value:main.value*1000,end}
}

function clockTime(key:string,words:string[],end:number){
 const clock=/^(0?[1-9]|1[0-2])(?::([0-5]\d))?([ap]\.?m\.?)?$/.exec(key)
 if(!clock)return
 let [,hour,minutes,period]=clock
 if(!period){
  if(!minutes&&words[end]==="o'clock"){minutes='00';end++}
  if(!minutes){
   const spoken=underHundred(words,end)
   if(spoken&&spoken.value>=10&&spoken.value<60&&/^[ap]\.?m\.?$/.test(words[spoken.end])){
    minutes=String(spoken.value)
    end=spoken.end
   }
  }
  if(/^[ap]\.?m\.?$/.test(words[end]))period=words[end++]
 }
 if(minutes||period)return {key:Number(hour)+':'+(minutes??'00')+(period?.replaceAll('.','')??''),end}
}

// A group can span several source words. The text in feedback must still
// match what the learner typed, including the original word boundaries.
export function numericUnits(text:string):Unit[]{
 const words=text.split(' ').filter(Boolean)
 const units:Unit[]=[]
 for(let start=0;start<words.length;){
  const minus=words[start]==='minus'||words[start]==='negative'
  const index=minus?start+1:start
  const amount=cardinal(words,index)
  let end=amount?.end??index+1
  let key=amount?String(amount.value):words[index]?.replace(/\b\d{1,3}(?:,\d{3})+\b/g,n=>n.replaceAll(',',''))
  // Leave -second intact. For example twenty-second can be an ordinal.
  if(key?.includes('-')&&!minus){
   const compound=/^([a-z]+(?:-[a-z]+)?)(-(?:year|month|week|day|hour|minute|mile|meter|dollar|page|step|seat|bedroom)\b.*)$/.exec(key)
   if(compound){
    const first=underHundred([compound[1]],0)
    if(first)key=first.value+compound[2]
   }
  }
  if(minus&&!/^\d+(?:\.\d+)?$/.test(key)){
   end=start+1
   key=words[start]
  }else if(/^\d/.test(key)){
   if(/^\d+$/.test(key)&&words[end]==='point'){
    let fraction=''
    while(fraction.length<20){
     const digit=small.indexOf(words[end+1+fraction.length])
     if(digit<0||digit>9)break
     fraction+=digit
    }
    if(fraction){key+='.'+fraction;end+=fraction.length+1}
   }
   const time=minus?undefined:clockTime(key,words,end)
   if(time){key=time.key;end=time.end}
   if(minus)key='-'+key
  }
  units.push({source:words.slice(start,end).join(' '),key})
  start=end
 }
 return units
}
export function standardizedNumbers(text:string){
 return numericUnits(text).map(unit=>unit.key).join(' ')
}

// Silence the number warning for differences in precision or time notation.
// These are not automatically accepted as transcriptions.
function comparable(token:string){
 const time=/^(\d{1,2}):(\d{2})([ap]m)?$/.exec(token)
 if(time){
  const hour=time[3]?Number(time[1])%12+(time[3]==='pm'?12:0):Number(time[1])
  return String(hour)+(time[2]==='00'?'':':'+time[2])
 }
 return token.replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'')
}

// A different set of units, word order or phrasing needs human review.
// For example "one hour" and "sixty minutes" are not a numerical error.
export function quantitiesDiffer(left:string,right:string){
 const number=/[+-]?\b\d+(?::\d{2}[ap]m|:\d{2}|\.\d+)?\b/g
 const a=left.match(number),b=right.match(number)
 if(!a||!b||a.map(comparable).join(' ')===b.map(comparable).join(' '))return false
 return left.replace(number,'#')===right.replace(number,'#')
}
