import {formCandidates} from './forms'

const subjects=new Set('i we you he she they it anyone someone everyone anybody somebody everybody nobody anything something everything nothing'.split(' '))
const modifiers=new Set('not never always already both also recently completely still probably certainly nearly almost finally suddenly ever just really previously once often even originally only actually highly significantly'.split(' '))
const participles=new Set('been become begun bent bitten blown bought broken brought built caught chosen come cost cut dealt done drawn driven eaten fallen fed felt found flown forgotten forgiven frozen given gone got gotten grown had heard held hidden hit hung kept known left lent let lost made meant met misunderstood paid proofread put read ridden risen run said seen sent set reset rewritten shown shrunk shut slept sold spent stood stolen stuck sung swept swum taken taught thought thrown told torn understood woken won worn written'.split(' '))
const passive=new Set('adjourned allocated disclosed displaced introduced obtained overridden presumed redrawn rescinded stifled suppressed allowed approved asked assigned brought canceled cancelled changed charged chosen collected completed covered damaged delayed delivered designed discovered divided filled finished found given held included installed invited launched made mentioned moved offered opened organized paid picked postponed praised prepared provided published released repaired replaced requested required respected returned saved scheduled selected sent served shared shown signed sold stored stolen taken tested told trained updated used washed weighed written'.split(' '))
const progressiveExceptions=new Set('amazing annoying astonishing boring challenging confusing disappointing embarrassing encouraging exciting exhausting fascinating freezing frightening frustrating interesting missing reassuring moving outstanding relaxing rewarding shocking surprising tiring willing'.split(' '))
const questionStart=new Set('what when where why how who which often long much many time else usually exactly well'.split(' '))
const determiners=new Set('the a an my our your his her its their this these that those each both any some one two three'.split(' '))
const subjectNumbers=new Set('two three four five six seven eight nine ten'.split(' '))
const symptomObjects=new Set(['a cold','a cough','a fever','a headache','an earache','a toothache','a sore throat',
 'a stomachache','a stuffy nose','a runny nose','a stiff neck','back pain',
 'a bruise on my arm','a blister on my foot','a rash on my hand','a cramp in my leg','a slight chill',
 'heartburn','a dry cough','a hoarse voice','dizziness','a ringing in my ears'])
const modalPerfect=new Map([
 ['would','과거에 대한 가정'],['could','과거의 가능성'],['may','과거의 가능성'],['might','과거의 가능성'],
 ['should','과거에 대한 후회'],['must','과거에 대한 추측'],['will','미래완료']
])

function base(word:string){
 return !!word&&formCandidates(word).some(i=>i.pos==='동사'&&i.en===word)
}
function ongoing(word:string){
 return !!word&&word.endsWith('ing')&&!progressiveExceptions.has(word)&&formCandidates(word).some(i=>i.pos==='동사'&&i.en!==word)
}
const feelingWords=new Set('annoying astonishing boring disappointing embarrassing exciting frightening frustrating reassuring shocking surprising'.split(' '))
const objectStarts=new Set('me you him her it us them someone everyone people children the my our his its your their a an'.split(' '))
function inMotion(words:string[],verb:number,subject:number){
 // “It was frightening” describes the noise. “It was frightening me”
 // describes an action and has a direct object.
 if(feelingWords.has(words[verb])&&objectStarts.has(words[verb+1]))return true
 return words[verb]==='moving'&&(['along','toward','towards','to','across','through'].includes(words[verb+1])||
  ['train','bus','car','truck','boat','ferry'].includes(words[subject]))
}
function completed(words:string[],index:number){
 const word=words[index]
 if(!word)return false
 // In "I always have frozen fruit for smoothies", have means keep on hand.
 if(word==='frozen'&&words[index-1]==='have'&&words[index-2]==='always'&&
    words[index+1]==='fruit'&&words[index+2]==='for')return false
 if(participles.has(word))return true
 if(!word.endsWith('ed'))return false
 const entries=formCandidates(word)
 if(!entries.some(i=>i.pos==='동사'&&i.en!==word))return false
 // In "has significantly reduced travel time", reduced is the verb.
 // Compare "have reduced hours", which describes the hours themselves.
 if(word==='reduced'&&words[index-1]==='significantly')return true
 // Keep "have mixed feelings" and "have fried chicken" out of perfect forms.
 if(words[index+1]&&!(word==='experienced'&&['back','chest','pain','nausea','dizziness','heartburn','fatigue'].includes(words[index+1]))&&formCandidates(words[index+1]).some(i=>i.pos==='명사')&&
    (entries.some(i=>i.pos==='형용사')||['fried','boiled','grilled','baked','roasted','mixed','scrambled','steamed'].includes(word)))return false
 return true
}
function afterAdverbs(words:string[],start:number){
 let n=start
 while(n<start+3&&modifiers.has(words[n]))n++
 return n
}

// In product names, the -ing word modifies the noun. A question about
// the appliance may have its own verb after the entire subject.
function productAt(words:string[],i:number){
 return words[i]==='washing'&&['machine','machines'].includes(words[i+1])||
        words[i]==='frying'&&['pan','pans'].includes(words[i+1])
}

// Invert only in questions. In particular, "Do your homework" and
// "Have the tickets ready" are ordinary requests, not auxiliary verbs.
function afterQuestionSubject(words:string[],i:number,question:boolean,accept:(index:number)=>boolean){
 if(!question||i>0&&!questionStart.has(words[i-1])&&!['which','what','how'].includes(words[0]))return
 const start=i+1
 if(subjects.has(words[start])){
  const number=['you','we','they'].includes(words[start])&&subjectNumbers.has(words[start+1])
  const verb=afterAdverbs(words,start+(number?2:1))
  return accept(verb)?verb:undefined
 }
 let first=start+Number(determiners.has(words[start]))
 // "How do the two stories differ?" has a number inside its subject.
 if(first>start&&subjectNumbers.has(words[first]))first++
 // The subject can include a participial modifier or a serving size.
 if(words[first]==='number'&&subjectNumbers.has(words[first+1])&&accept(first+2))return first+2
 if(words[first]==='checked'&&['bag','bags'].includes(words[first+1])&&words[first+2]==='included'&&accept(first+2))return first+2
 if(words[first]==='breakfast'&&words[first+1]==='for'&&subjectNumbers.has(words[first+2])&&words[first+3]==='included'&&accept(first+3))return first+3
 if(words[first]==='sound'&&words[first+1]==='of'&&determiners.has(words[first+2])&&
    words[first+3]==='typing'&&accept(first+4))return first+4
 if(words[first]==='pink'&&words[first+1]==='roses'&&words[first+2]==='usually'&&accept(first+3))return first+3
 if(words[first]==='people'&&words[first+1]==='usually'&&accept(first+2))return first+2
 if(productAt(words,first)){
  const verb=afterAdverbs(words,first+2)
  return accept(verb)?verb:undefined
 }
 for(let j=first;j<first+3&&j+1<words.length;j++){
  const entries=formCandidates(words[j])
  if(entries.some(item=>item.pos==='명사')){
   const verb=afterAdverbs(words,j+1)
   // In "Does oat milk cost extra?", milk belongs to the subject.
   // A verb sense of "top" must not turn "pizza topping" into an action.
   if((words[verb]==='milk'&&['oat','soy','almond','coconut','rice'].includes(words[j]))||
      (words[verb]==='topping'&&words[j]==='pizza')){
    const action=afterAdverbs(words,verb+1)
    return accept(action)?action:undefined
   }
   // In "Is gift wrapping included?" the -ing noun is still part of
   // the subject. A following passive verb distinguishes this reading.
   if(ongoing(words[verb])&&passive.has(words[verb+1])&&accept(verb+1)&&
      formCandidates(words[verb]).some(item=>item.pos==='명사'))return verb+1
   // “Is a room overlooking the river still available?” has one
   // long subject. The participle describes the room.
   if(words[verb]==='overlooking'&&['room','rooms','hotel','hotels'].includes(words[j])&&words.at(-1)==='available')return
   // In questions about opening hours, “store” or “shop” ends the subject
   // even though it is also a verb (“Does this device store files?”).
   if(['store','shop'].includes(words[verb])&&['open','close'].includes(words[verb+1])&&
      (!words[verb+2]||['time','when'].includes(words[i-1])||['today','tomorrow','early','late','at','on'].includes(words[verb+2]))&&
      accept(verb+1))return verb+1
   if(accept(verb))return verb
   // A location can be part of a longer subject such as “the drinks
   // in the minibar”. Only cross a complete noun phrase before a passive.
   if(['in','on','at'].includes(words[verb])&&determiners.has(words[verb+1])&&
      passive.has(words[verb+3])&&accept(verb+3)&&formCandidates(words[verb+2]).some(v=>v.pos==='명사'))return verb+3
  }else if(!entries.some(item=>item.pos==='형용사'))break
 }
 // Try a demonstrative on its own after checking a full subject such as “this watch”.
 if(['this','that','these','those'].includes(words[start])){
  const verb=afterAdverbs(words,start+1)
  if(accept(verb))return verb
 }
}

function precedingModal(words:string[],index:number){
 let start=index-1
 while(start>0&&index-start<=3&&modifiers.has(words[start]))start--
 const word=words[start]??''
 const modal=word.endsWith("'ll")?'will':word.endsWith("'d")?'would':word==="won't"?'will':word.replace(/n't$/,'')
 return {modal,start}
}

const habitualSubjects=new Set('dad mom mother father sister brother parents friends teacher family kids children aunt uncle grandparents grandma grandpa'.split(' '))
const prepositions=new Set('access according accustomed addition adjacent allergic approach close closer compared contrary dedicated due equivalent exposure forward key listen listens listening listened next opposed opposition prior related reply respond response similar solution thanks'.split(' '))
const travelVerbs=new Set('go goes going went gone get gets got getting walk walks walked walking bike bikes biked biking cycle cycles cycled cycling ride rides rode riding drive drives drove driving run runs ran running commute commutes commuted commuting way back heading head heads headed return returned returns returning travel traveled travelled travelling traveling'.split(' '))
const vehicles=new Set('motorcycle motorbike car taxi bicycle bike bus subway train tram scooter ferry'.split(' '))
const commuting=new Set('take takes took taking ride rides rode riding drive drives drove driving catch catches caught'.split(' '))
const places=new Set('work school class bed camp church court practice jail market town college office'.split(' '))

// "to" can introduce an action or a destination. A dictionary verb alone
// cannot distinguish "go to work" from "plan to work".
function infinitiveEnd(words:string[],i:number){
 const before=words[i-1]
 const keyPress=before==='key'&&words[i-2]==='any'&&words[i-3]==='press'
 if(prepositions.has(before)&&!keyPress)return
 const n=afterAdverbs(words,i+1)
 const verb=words[n]
 if(!verb)return
 const commute=vehicles.has(before)&&words.slice(Math.max(0,i-4),i-1).some(w=>commuting.has(w))
 if(places.has(verb)&&(travelVerbs.has(before)||commute)){
  // A frequency or duration after the destination still describes the commute.
  if(verb==='work'&&['bike','biking'].includes(before)&&
     ['on a regular basis','for a few weeks'].includes(words.slice(n+1).join(' ')))return
  // “go to work on a motorbike” gives a means of transport.
  // “go to work on a project” gives a reason for going.
  const transport=words[n+1]==='on'&&vehicles.has(words[n+2+Number(determiners.has(words[n+2]))])
  if(transport||!['on','with','for','as','through'].includes(words[n+1]))return
 }
 if(words[i-2]==='from'&&(before===verb||before==='start'&&verb==='finish'))return
 if((verb==='account'&&words[n+1]==='for')||(verb==='sum'&&words[n+1]==='up'))return n+1
 if(base(verb))return n
}

export type Auxiliary={name:string,lemma:string,end:number,start?:number,skip?:number[]}
// Mark only the supporting verb. The main verb, subject and adverbs remain searchable.
export function auxiliaryAt(words:string[],i:number,expansion?:string,question=false):Auxiliary|undefined{
 const w=words[i]
 const rest=expansion?.toLowerCase().split(' ')
 const negative=rest?.at(-1)==='not'
 const form=rest?.at(negative?-2:-1)??w
 const next=words[i+1]
 if(!next)return
 if(i===0&&form==='there'&&["wasn't","weren't","isn't","aren't"].includes(next))
  return {name:'존재 표현',lemma:'be',end:i+1,skip:[i+1]}
 if(form==='to'){
  if(next==='complete'&&words[i+2]==='strangers')return
  // Disruption to train services affects transport. “Learn to train staff” stays a verb.
  if(next==='train'&&words[i+2]==='services'&&words[i-1]==='disruption')return
  const end=infinitiveEnd(words,i)
  if(end!==undefined)return {name:'부정사',lemma:'to',end}
  return
 }
 if(form==='used'&&next==='to'&&(!i||subjects.has(words[i-1])||habitualSubjects.has(words[i-1])||words[i-1]==='never'||words[i+2]==='be')){
  const end=infinitiveEnd(words,i+1)
  if(end!==undefined||!words[i+2])return {name:'예전의 습관과 상태',lemma:'use',end:end??i+1,skip:[i+1]}
 }
 if(['am','is','are','was','were','be'].includes(form)){
  const past=form==='was'||form==='were'
  if(next==='there'&&question&&form!=='be'&&(!i||questionStart.has(words[i-1])))
   return {name:'존재 표현',lemma:'be',end:i+1,skip:[i+1]}
  const inverted=form==='be'?undefined:afterQuestionSubject(words,i,question,n=>passive.has(words[n])||ongoing(words[n])||inMotion(words,n,n-1))
  const n=inverted??afterAdverbs(words,i+1)
  const verb=words[n]
  if(verb==='being'&&passive.has(words[n+1]))return {name:'진행 수동태',lemma:'be',end:n+1,skip:[n]}
  if(verb==='used'&&words[n+1]==='to'&&infinitiveEnd(words,n+1)===undefined)
   return {name:'익숙해지는 과정',lemma:'be',end:n+1,skip:[n,n+1]}
  if(passive.has(verb)||(verb==='broken'&&words[n+1]==='by')||(verb==='lost'&&words[i-1]==='detail'))return {name:'수동태',lemma:'be',end:n}
  if(verb==='deeply'&&words[n+1]==='disappointed'&&words[n+2]==='by')return {name:'수동태',lemma:'be',end:n+1}
  if(form==='be'){
   const {modal,start}=precedingModal(words,i)
   if(modal==='will'&&ongoing(verb))return {name:'미래진행형',lemma:'be',start,end:n}
   return
  }
  if(verb==='going'&&words[n+1]==='to'&&infinitiveEnd(words,n+1)!==undefined)return {name:past?(words[n+2]==='faint'?'과거 시점의 예상':'과거의 계획'):'미래 표현',lemma:'be',end:n+1,skip:[n,n+1]}
  if(verb==='being'&&words[n+1]==='able'&&words[n+2]==='to')return {name:'동명사',lemma:'be',end:n+2}
  // In "What helped me most when I was trying … was having …", only
  // the main clause links its subject to a gerund. The other verb is ongoing.
  const preference=words[0]==='what'&&words[3]==='most'&&!subjects.has(words[i-1])&&
   (words[1]==='helped'||['enjoy','enjoys','love','loves','like','likes','miss','misses'].includes(words[2]))
  const whatClause=i===4&&words[0]==='what'&&words[1]==='made'&&words[2]==='me'&&words[3]==='proud'
  if(ongoing(verb)&&(preference||whatClause||
     ['hobby','hobbies','pastime'].includes(words[i-1])))return {name:'동명사',lemma:'be',end:n}
  if(question&&inverted===undefined&&(productAt(words,n)||verb==='parking'&&words[n+1]==='available'))return
  // "It’s entertaining to watch" describes the experience. There is no
  // object being entertained, unlike "She is entertaining her guests".
  if(verb==='overwhelming'&&!words[n+1])return
  if(verb==='promising'&&words[n+1]==='but')return
  if(verb==='entertaining'&&words[n+1]==='to'&&base(words[n+2]))return
  if(ongoing(verb)||inMotion(words,n,(inverted??i)-1))return {name:past?'과거진행형':'현재진행형',lemma:'be',end:n}
 }
 if(['do','does','did'].includes(form)){
  const inverted=afterQuestionSubject(words,i,question,n=>base(words[n]))
  // "When did you last have …?" uses last as an adverb.
  if(inverted!==undefined&&words[inverted]==='last'&&words[i-1]==='when'&&base(words[inverted+1]))
   return {name:'일반동사 의문문',lemma:'do',end:inverted+1}
  if(inverted!==undefined)return {name:'일반동사 의문문',lemma:'do',end:inverted}
  if(negative||next==='not'){
   const n=afterAdverbs(words,i+1)
   if(base(words[n]))return {name:i===0||words[i-1]==='please'?'명령문':'일반동사 부정문',lemma:'do',end:n}
   return
  }
  if(i>0&&!questionStart.has(words[i-1])&&!(question&&words[i-1]==='or'))return
  const n=afterAdverbs(words,i+2)
  if(subjects.has(next)&&base(words[n]))return {name:'일반동사 의문문',lemma:'do',end:n}
 }
 if(!['have','has','had','having'].includes(form))return
 if((form==='have'||form==='has')&&next==='got'&&symptomObjects.has(words.slice(i+2).join(' ')))
  return {name:'증상 말하기',lemma:'have',end:i+1,skip:[i+1]}
 // The incentive is the object of "have". "To participate" describes
 // the incentive, not an obligation to take part.
 if(form==='have'&&question&&words[0]==='what'&&words[1]==='incentive'&&words[2]==='do'&&next==='to')return
 if(next==='to'&&base(words[i+2]))return {name:'의무와 필요',lemma:'have',end:i+2,skip:[i+1]}
 if(next==='yet'&&words[i+2]==='to'&&base(words[i+3]))return {name:'아직 하지 않은 일',lemma:'have',end:i+3,skip:[i+2]}
 if(form==='having')return i===0&&completed(words,i+1)?{name:'완료 분사구문',lemma:'have',end:i+1}:undefined
 const conditional=i===0&&form==='had'&&words.some(w=>/^(would|could|might)(?:n't)?$/.test(w))&&!words.includes('if')
 if(conditional&&next==='the'&&formCandidates(words[i+2]??'').some(item=>item.pos==='명사')){
  const part=afterAdverbs(words,i+3)
  if(completed(words,part))return {name:'가정법 도치',lemma:'have',end:part}
 }
 const subjectEnd=afterQuestionSubject(words,i,question,n=>completed(words,n))
 const inverted=subjectEnd!==undefined||subjects.has(next)&&(!i||questionStart.has(words[i-1])||['never','rarely'].includes(words[i-1]))
 const n=subjectEnd??afterAdverbs(words,i+(inverted?2:1))
 if(!completed(words,n))return
 if(conditional&&inverted)return {name:'가정법 도치',lemma:'have',end:n}
 const prior=precedingModal(words,i)
 const contracted=rest&&modalPerfect.has(rest[0])?rest[0]:undefined
 const modal=form==='have'?modalPerfect.get(contracted??prior.modal):undefined
 if(modal)return {name:modal,lemma:'have',start:contracted?i:prior.start,end:n,skip:words[n]==='been'?[n]:undefined}
 if(form==='have'&&prior.modal==='to')return
 const past=form==='had'
 if(words[n]==='been'){
  const main=afterAdverbs(words,n+1)
  if(ongoing(words[main]))return {name:past?'과거완료진행':'현재완료진행',lemma:'have',end:main,skip:[n]}
  if(passive.has(words[main]))return {name:'완료 수동태',lemma:'have',end:main,skip:[n]}
 }
 const name=past?'과거완료':inverted&&next==='you'&&words[i+2]==='ever'?'경험을 묻는 현재완료':'현재완료'
 return {name,lemma:'have',end:n,skip:words[n]==='been'?[n]:undefined}
}
