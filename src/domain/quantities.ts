// Match only complete cardinal expressions. Preserve digit sequences (codes,
// phone numbers), signs and decimal places instead of rounding user input.
const small='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const tens='- - twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
const ranges='- - twenties thirties forties fifties sixties seventies eighties nineties'.split(' ')
type Part={value:number,end:number}
export type Unit={source:string,key:string}

// "Her 30s" and "the '30s" refer to ranges. Do not expand a bare "30s"
// (a timer, for example) or supply a century that the speaker didn't specify.
export function decadeRange(words:string[],index:number){
 const raw=words[index]
 if(!raw?.endsWith('s'))return
 const mid=raw.startsWith('mid-')
 const term=mid?raw.slice(4):raw
 const marker=words[index-1]
 const owner=!mid&&/^(?:early|late|low|high)$/.test(marker)?words[index-2]:marker
 if(!/^(?:my|your|his|her|our|their|the)$/.test(owner))return
 const digits=/^([2-9])0s$/.exec(owner==='the'?term.replace(/^'/,''):term)
 const n=digits?Number(digits[1]):ranges.indexOf(term)
 if(n<2)return
 const weather=owner==='the'&&words.slice(Math.max(0,index-7),index).some(w=>/^(?:temperatures?|degrees?|highs?|lows?|weather)$/.test(w))
 if(!weather&&(marker==='low'||marker==='high'))return
 const gloss=n*10+(weather?'도대':owner==='the'?'년대':'대')
 return {key:(mid?'mid-':'')+n+'0s',lemma:ranges[n],gloss}
}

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
const ordinal='- first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth'.split(' ')
const decades='- - twentieth thirtieth fortieth fiftieth sixtieth seventieth eightieth ninetieth'.split(' ')
const suffix=(n:number)=>n%100>=11&&n%100<=13?'th':({1:'st',2:'nd',3:'rd'} as Record<number,string>)[n%10]??'th'
function ordinalPrefix(word:string){
 const digits=/^([1-9]\d{0,2})(st|nd|rd|th)$/.exec(word)
 if(digits)return digits[2]===suffix(+digits[1])?+digits[1]:undefined
 if(ordinal.indexOf(word)>0)return ordinal.indexOf(word)
 if(decades.indexOf(word)>1)return decades.indexOf(word)*10
 const [first,tail,extra]=word.split('-')
 const decade=tens.indexOf(first),last=ordinal.indexOf(tail)
 if(extra===undefined&&decade>1&&last>0&&last<10)return decade*10+last
}
const measurements=new Map(Object.entries({
 year:'년',month:'개월',week:'주',day:'일',hour:'시간',minute:'분',mile:'마일',meter:'미터',
 dollar:'달러',page:'쪽',step:'단계',seat:'석',bedroom:'개',foot:'피트',kilometer:'킬로미터',
 liter:'리터',pound:'파운드',inch:'인치',block:'블록',room:'개',digit:'자리'
}))

// Limit explanations to reviewed units. In particular, twenty-second can be
// an ordinal on its own, and a fifth-floor room is not a five-floor building.
export function measureModifier(input:string){
 if(!input.includes('-'))return
 const word=input.toLowerCase()
 if(word.endsWith('-floor')){
   const value=ordinalPrefix(word.slice(0,-6))
   if(value)return {key:value+suffix(value)+'-floor',unit:'floor',label:value+'층에 있는'}
   return
 }
 const age=word.endsWith('-year-old')
 const stem=age?word.slice(0,-4):word
 const cut=stem.lastIndexOf('-'),unit=stem.slice(cut+1)
 const name=measurements.get(unit)
 if(cut<1||!name)return
 const prefix=stem.slice(0,cut)
 const value=/^[1-9]\d{0,5}$/.test(prefix)?+prefix:underHundred([prefix],0)?.value
 if(!value)return
 const label=age?value+'살의 · '+value+'년 된':unit==='bedroom'||unit==='room'?
    (unit==='bedroom'?'침실':'방')+'이 '+value+'개인':value+name
 return {key:value+'-'+unit+(age?'-old':''),unit,label}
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
  if(!minus&&key.endsWith('s'))key=decadeRange(words,index)?.key??key
  if(key?.includes('-')&&!minus)key=measureModifier(key)?.key??key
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
 // Keep the markers. "3rd-floor" and "3-floor", or "30s" and "30" differ.
 const marked=(s:string)=>s.replace(/\b(\d+)(?:st|nd|rd|th)-floor\b/g,'$1-ordinal-floor')
   .replace(/\b(\d{1,3}0)s\b/g,'$1-range')
 left=marked(left)
 right=marked(right)
 const number=/[+-]?\b\d+(?::\d{2}[ap]m|:\d{2}|\.\d+)?\b/g
 const a=left.match(number),b=right.match(number)
 if(!a||!b||a.map(comparable).join(' ')===b.map(comparable).join(' '))return false
 return left.replace(number,'#')===right.replace(number,'#')
}
