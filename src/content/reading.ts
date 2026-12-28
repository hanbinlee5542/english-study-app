import type {Item} from '../domain/model'
export {contextualIpa} from './contextVoice'
import {inSense} from '../domain/senses'
import {contractions} from '../domain/grade'
import {decadeRange,measureModifier} from '../domain/quantities'
import {actionFor,adjectiveAt,expressionAt,insertionFor,setAdjectives} from './anchors'
import {auxiliaryAt} from './auxiliaries'
import {formCandidates,pairedSpelling,findWord} from './forms'
import {inlineText} from './pack'
import cues from './reading-cues.txt?raw'
import contexts from './in-context.txt?raw'
import phraseNotes from './phrase-notes.txt?raw'
import patternCues from './pattern-cues.txt?raw'
import slotCues from './slot-cues.txt?raw'
import exampleCues from './example-cues.txt?raw'
import {readAssignments,readContexts,readPhraseNotes} from './readingRules'
const notesBySentence=readPhraseNotes(inlineText(phraseNotes))

// The sentence frame and its inserted phrase may each clarify a different word.
export const patternRules=readAssignments(patternCues,'pattern-cues.txt')
export const slotRules=readAssignments(slotCues,'slot-cues.txt')
export const exampleRules=readAssignments(inlineText(exampleCues),'example-cues.txt')
export function exampleKey(item:Item){
 return item.id.slice(5)+'~'+item.ko.replaceAll(' ','_')
}
const {rules,cueEntries}=readContexts(inlineText(cues))
const {rules:usageRules}=readContexts(inlineText(contexts))
export {cueEntries,usageRules}

import {tokensOf} from './tokens'
export {tokensOf}
const fixedNotes=new Map([
 ['South Korea','대한민국'],['South America','남아메리카'],['North America','북아메리카'],['New York','뉴욕'],
 ['Morse code','모스 부호'],['Korea','한국'],['Seoul','서울'],['Busan','부산'],['Canada','캐나다'],
 ['Boston','보스턴'],['Chicago','시카고'],['Denver','덴버'],['Seattle','시애틀'],['Texas','텍사스'],
 ['Japan','일본'],['India','인도'],['Singapore','싱가포르'],['Italy','이탈리아'],['Rome','로마'],['London','런던'],['Oxford','옥스퍼드'],['Paris','파리'],
 ['Mia','미아 (이름)'],['Mina','미나 (이름)'],['Kim','김 (성)'],["o'clock",'시각을 나타내는 ~시'],
 ['Excuse me','실례합니다'],['cannot','~할 수 없다 · can의 부정형']
])
// Match longer names together, without offering Korea again for South Korea.
const fixedPattern=new RegExp('\\b(?:'+[...fixedNotes.keys()].join('|')+')\\b','g')
// These word pairs have one local meaning. Do not invite a learner to
// save "shake" as a verb or "hall" as a corridor in the food and city cards.
const compoundNotes=new Map([
 ['strawberry shake','딸기 셰이크'],['city hall','시청'],['ice cream','아이스크림'],
 ['museum visit','박물관 관람'],['spa appointment','스파 예약'],
 ['from now on','앞으로 쭉'],['big toe','엄지발가락'],
 ['transit card','교통 카드'],['tote bag','토트백'],
 ['frying pan','프라이팬'],['coffee maker','커피 메이커'],['rice cooker','밥솥'],['yoga mat','요가 매트'],
 ['green tea','녹차'],['black coffee','블랙커피'],
 ['signed up','신청했다'],['stuck in','~에 갇혀 있는'],['sit down','자리에 앉다'],
 ['switch off','전원을 끄다'],['a bit','조금'],['such as','~와 같은'],
 ['on schedule','예정대로'],['in fashion','유행하는'],
 ['shook hands','악수했다'],['shake hands','악수하다'],['record player','레코드판을 재생하는 기기'],
 ['index finger','검지'],['right away','바로, 즉시'],['in time with','~에 박자를 맞춰']
])
const compoundPattern=new RegExp('\\b(?:'+[...compoundNotes.keys()].join('|')+')\\b','gi')

// Restrict literal-looking pairs to the object or situation that explains them.
// When a capture group is present only that part receives the note.
const contextPairs:[RegExp,string][]=[
 [/\b(electoral reform)\b/gi,'선거 제도 개혁'],
 [/\b(food insecurity)\b/gi,'필요한 먹거리를 안정적으로 구하기 어려운 상태'],
 [/\b(stormwater management)\b/gi,'빗물 관리'],
 [/\b(economic mobility)\b/gi,'경제적 계층 이동'],
 [/\bpublic trust (in government)\b/gi,'정부에 대한'],
 [/\b(Only after) we compared the two surveys\b/gi,'~하고 나서야'],
 [/\bhad shifted (in just five years)\b(?=\.$)/gi,'불과 5년 사이에'],
 [/\b(familiar with) the debate over\b/gi,'~을 잘 아는'],
 [/\b(less space) to the background\b/gi,'더 적은 지면'],
 [/\b(spoke up) at meetings\b/gi,'의견을 밝혔다'],
 [/\b(makes its way into) textbooks\b/gi,'교과서에 실리다'],
 [/\b(in a crisis)(?=\.$)/gi,'위기 상황에서'],
 [/\bthe job requires (every day)(?=\.$)/gi,'매일'],
 [/\bpracticing singing (for just a year)\b/gi,'겨우 1년 동안'],
 [/\bdecided to (take that chance)(?=\.$)/gi,'그 기회를 잡다'],
 [/\bthe (other side) of the pass\b/gi,'건너편'],
 [/\b(Only when) my schedule became\b/gi,'~하고 나서야'],
 [/\b(how little time) I['’]d set aside\b/gi,'시간을 얼마나 적게'],
 [/\b(jumping rope) and how little time\b/gi,'줄넘기하는 것'],
 [/\b(taking) pictures and how little time\b/gi,'사진 찍는 것'],
 [/\b(working in the garden) and how little time\b/gi,'정원을 가꾸는 것'],
 [/\b(take) pictures with a few people from work\b/gi,'사진을 찍다'],
 [/\b(work in the garden) with a few people from work\b/gi,'정원을 가꾸다'],
 [/\b(a few people from work) gradually\b/gi,'직장 동료 몇 명'],
 [/\bmastered (the art of) (?=\w+ing\b)/gi,'~하는 기술'],
 [/\b(taking) pictures, I['’]m finally comfortable\b/gi,'사진 찍는 것'],
 [/\b(for considerably less) than the amount listed\b/gi,'훨씬 더 싼 값에'],
 [/\b(go to bed) early many times\b/gi,'잠자리에 들다'],
 [/\b(get enough sleep) many times\b/gi,'잠을 충분히 자다'],
 [/\b(take) short breaks many times\b/gi,'짧게 쉬다'],
 [/\b(get some fresh air) many times\b/gi,'바깥 공기를 쐬다'],
 [/\bwhich would (incur an additional charge)(?=\.$)/gi,'추가 요금이 붙다'],
 [/would it be possible (?:to )?(send this back)\b/gi,'이걸 돌려보내다'],
 [/\b(traffic report) before leaving the hotel\b/gi,'교통 상황 안내'],
 [/\b(half an hour) to our trip\b/gi,'30분'],
 [/\b(Only after) I restarted the device\b/gi,'~하고 나서야'],
 [/\b(a restart) wouldn['’]t be necessary\b/gi,'재시작'],
 [/\b(relying on) my memory\b/gi,'~에 의존하는 것'],
 [/\b(Much as) I wanted to\b/gi,'아무리 ~하고 싶었어도'],
 [/\b(relying on) anyone else['’]s help\b/gi,'~에 의존하는 것'],
 [/\b(anyone else['’]s) help\b/gi,'다른 누군가의'],
 [/\bThe reason (no one) had thought to\b/gi,'아무도 ~하지 않다'],
 [/\b(Provided that) I can get someone to cover for me\b/gi,'~라는 조건으로'],
 [/\b(Not until) the meeting was nearly over\b/gi,'~할 때가 돼서야'],
 [/\bwhich version of the plan to (work from)\b/gi,'~을 기준으로 작업하다'],
 [/\b(away on leave) this week\b/gi,'휴가로 자리를 비운'],
 [/\b(go over) the process with me\b/gi,'차근차근 검토하다'],
 [/\bcollects (records) from the sixties\b/gi,'음반'],
 [/\bjoke about our first (meeting)/gi,'만남'],
 [/\breaction to the (surprise party)/gi,'깜짝 파티'],
 [/\bruin the (surprise)\b/gi,'깜짝 이벤트'],
 [/\bumpire (called) the runner out\b/gi,'판정을 내렸다'],
 [/\bnew (lead) vocalist\b/gi,'주된 · /lid/'],
 [/\bname(?= the marine creature\b)/gi,'이름을 말하다'],
 [/\ba cloud of ink\b/gi,'구름처럼 퍼진 먹물'],
 [/\bspots(?= on a ladybug\b)/gi,'점무늬'],
 [/\bopening(?= of the bridge was a historic\b)/gi,'개통'],
 [/\bopening(?= of this bag\b)/gi,'입구'],
 [/\bunfamiliar (charge) on my bank statement\b/gi,'결제 건'],
 [/\bbackup(?= generator kicked in\b)/gi,'비상용'],
 [/\bforgot my (lines)\b/gi,'대사'],
 [/\bgenerator (kicked in) when\b/gi,'작동하기 시작했다'],
 [/\bqueue up(?= for tickets\b)/gi,'줄을 서다'],
 [/\bcalled the (runner) out\b/gi,'주자'],
 [/\bcalled the runner (out)\b/gi,'아웃'],
 [/\bcrispy (on the outside)\b/gi,'겉은'],
 [/\bsoft (on the inside)\b/gi,'속은'],
 [/\bunexpected (stop) in a small town\b/gi,'잠시 들름'],
 [/\bfalls on(?= the first syllable\b)/gi,'~에 놓이다'],
 [/\block up(?= at night\b)/gi,'문단속하다'],
 [/\bpay off(?= my debt\b)/gi,'다 갚다'],
 [/\bwent over(?= our financial goals\b)/gi,'검토했다'],
 [/\blooks at(?= the economic impact\b)/gi,'살펴보다'],
 [/\brunning out of(?= storage\b)/gi,'~이 거의 다 떨어지다'],
 [/\bright knee (all the way)\b/gi,'끝까지'],
 [/\bdry(?= sense of humor\b)/gi,'무표정하게 농담하는'],
 [/\bpassed(?= his passion for jazz on to me\b)/gi,'물려주었다 · pass on'],
 [/\bjazz (on to) me\b/gi,'~에게 · pass … on to'],
 [/\bfrom season to season\b/gi,'계절에 따라'],
 [/\blaunched(?= a quick attack\b)/gi,'시작했다'],
 [/\bcultural (exchange) with a school\b/gi,'교류'],
 [/\bcame up with(?= a new slogan\b)/gi,'생각해 냈다'],
 [/\bfurther(?= markdown on winter coats\b)/gi,'추가적인'],
 [/\breturn(?= postage\b)/gi,'반송'],
 [/\bpublic speaking(?=\?)/gi,'대중 앞에서 말하기'],
 [/\bfine(?= sieve\b)/gi,'촘촘한'],
 [/\bclosest(?= rival\b)/gi,'가장 막강한'],
 [/\btap(?= your card at the turnstile\b)/gi,'대다'],
 [/\bcell(?= reception in the tunnel\b)/gi,'휴대전화'],
 [/\bserved(?= as an army officer\b| in the navy for six years\b)/gi,'복무했다'],
 [/\bbank transfer (went through)/gi,'처리됐다'],
 [/\bpairs(?= students of similar ability\b)/gi,'짝을 지어 주다'],
 [/\bpair(?= each junior developer with a mentor\b)/gi,'짝을 지어 주다'],
 [/\bwell into(?= adulthood\b)/gi,'~이 되고도 한참'],
 [/\bbreak the ice(?=’|”|")/gi,'어색한 분위기를 풀다'],
 [/\bbreak(?= this complex problem into\b)/gi,'나누다'],
 [/\bkicker missed a (field goal)/gi,'필드 골'],
 [/\bfishing boats(?= were coming into the harbor\b)/gi,'어선들'],
 [/\bran into(?= a former colleague\b)/gi,'우연히 만났다'],
 [/\bran out of(?= gasoline just outside town\b)/gi,'~이 다 떨어졌다'],
 [/\bran(?= my hand along the smooth banister\b)/gi,'움직였다'],
 [/\bcaught(?= its claw in the rug\b)/gi,'~이 걸렸다'],
 [/\bcaught on(?= my sleeve\b)/gi,'~에 걸렸다'],
 [/\bcalls for(?= a celebration\b)/gi,'~할 만하다'],
 [/\bpanel of (judges)\b/gi,'심사 위원들'],
 [/\bsign in(?= on multiple devices\b)/gi,'로그인하다'],
 [/\brust on the (handle)\b/gi,'손잡이'],
 [/\bbrass (handles) on the cabinet\b/gi,'손잡이'],
 [/\bclay pot(?= beneath the floor\b)/gi,'토기'],
 [/\bchip(?= on the rim of my cup\b)/gi,'이가 나간 부분'],
 [/\bbecause of(?= an emergency\b)/gi,'~ 때문에'],
 [/\bgrew up(?= in the same province\b)/gi,'자랐다'],
 [/\bthe flame (went out)\b/gi,'꺼졌다'],
 [/\bplays a big part in(?= the local economy\b)/gi,'~에서 큰 역할을 하다'],
 [/\bduvet (cover)(?= this morning\b)/gi,'커버'],
 [/\bback in operation\b/gi,'다시 작동 중인'],
 [/\bback in(?= the stable\b)/gi,'~에 돌아와 있는'],
 [/\brub (against)(?= my heel\b)/gi,'~에 닿아'],
 [/\brhyme for ["“](light)["”]/gi,'운을 맞출 단어 · /laɪt/'],
 [/\bcut(?= our monthly spending\b)/gi,'줄였다'],
 [/\bpicked up(?= a pastry\b)/gi,'샀다'],
 [/\bcame around(?= on the belt\b)/gi,'한 바퀴 돌아 나왔다'],
 [/\blocal (clubs)(?= formed a soccer league\b)/gi,'구단'],
 [/\blooked away(?= during the injection\b)/gi,'시선을 돌렸다'],
 [/\bpay attention to(?= every detail\b)/gi,'~에 주의를 기울이다'],
 [/\bset the table(?=\?$)/gi,'식탁을 차리다'],
 [/\bset up(?= a scholarship fund\b)/gi,'마련했다'],
 [/\bset in(?= the thirties\b)/gi,'~을 배경으로 한'],
 [/\bnote(?= explaining your child['’]s absence\b)/gi,'사유를 적은 글'],
 [/\bnote(?= into my bag\b)/gi,'쪽지'],
 [/\bhelping a rival up\b/gi,'넘어진 상대를 일으켜 주는 것'],
 [/\bhow early i (go to bed)(?=\.$)/gi,'잠자리에 들다'],
 [/\bget through(?= security\b)/gi,'통과하다'],
 [/\bget the wrinkles out of(?= this shirt\b)/gi,'~의 주름을 펴다'],
 [/\bget some water(?= during the intermission\b)/gi,'물을 좀 마시다'],
 [/\bmy (plan)(?= include international roaming\b)/gi,'요금제'],
 [/\btakes(?= great pride in\b)/gi,'느끼다'],
 [/\btake(?= a vote\b)/gi,'실시하다'],
 [/\btook(?= a harmonica out of\b)/gi,'꺼냈다'],
 [/\btook(?= a mouthful of soup\b)/gi,'먹었다'],
 [/\blast name(?=\?$)/gi,'성'],
 [/\bgulp (down)(?= a glass of water\b)/gi,'gulp down의 일부 · 벌컥 마시다'],
 [/\bjot (down)(?= the main points\b)/gi,'jot down의 일부 · 적어 두다'],
 [/\bworking on(?= my forehand\b)/gi,'연습하고 있다'],
 [/\bimportant (to her)(?=\.?$)/gi,'그녀에게'],
 [/\brank (went up)(?= this semester\b)/gi,'올랐다'],
 [/\bmain street(?=\.?$)/gi,'메인 스트리트'],
 [/\binjure your shoulder (in the fall)(?=\?$)/gi,'넘어질 때'],
 [/\bthis (remote)(?= is useless without batteries\b)/gi,'리모컨'],
 [/\bcalm (under pressure)(?=\.?$)/gi,'압박을 받는 상황에서'],
 [/\bwarm the soup (up)\b/gi,'warm up의 일부 · 데우다'],
 [/\bcheer you (on)\b/gi,'cheer on의 일부 · 응원하다'],
 [/\bwith the tv on\b/gi,'텔레비전이 켜져 있는 상태로'],
 [/\blet me know(?= if any problems arise\b)/gi,'제게 알려 주세요'],
 [/\bif the problem persists, please (let us know)\b/gi,'저희에게 알려 주세요'],
 [/\bsat down(?= to lace up\b)/gi,'자리에 앉았다'],
 [/\blace (up)(?= my boots\b)/gi,'lace up의 일부 · 끈을 매다'],
 [/\bcurled (up)(?= beside the heater\b)/gi,'curl up의 일부 · 웅크리다'],
 [/\bsnuggled (up to)(?= me on the couch\b)/gi,'~에게 바싹 붙어'],
 [/\bpayment (go through)(?=\?$)/gi,'정상적으로 처리되다'],
 [/\blook at(?= the architecture of the system\b)/gi,'살펴보다'],
 [/\blook at(?= the washer\b)/gi,'점검하다'],
 [/\blet us know(?= if you need assistance\b)/gi,'저희에게 알려 주세요'],
 [/\bmake up(?= most of my wardrobe\b)/gi,'~을 차지하다'],
 [/\bfolds out(?= into a bed\b)/gi,'펼쳐지다'],
 [/\bratings (went up)(?= last week\b)/gi,'올랐다'],
 [/\bgive it a shot(?=\?$)/gi,'시도해 보다'],
 [/\bat all(?= when my windows are closed\b)/gi,'전혀'],
 [/\bbring our tickets (with us)(?=\.?$)/gi,'함께 챙겨서'],
 [/\bat first(?=[, ]+(?:but now|i felt lonely)\b)/gi,'처음에는'],
 [/\btaking(?= a short walk by the river\b)/gi,'~을 하다'],
 [/\btook(?= together\.?$)/gi,'다녀왔다'],
 [/\bcome with(?= furniture\b)/gi,'~이 딸려 있다'],
 [/\bkeep(?= pets in the building\b)/gi,'기르다'],
 [/\bwould it be possible(?= to (?:move into the apartment|check out late)\b)/gi,'~하는 게 가능할까요'],
 [/\blet me know(?= if the noise\b)|\bif the noise bothers you, please (let me know)/gi,'제게 알려 주세요'],
 [/\bthe power (went out)\b/gi,'나갔다'],
 [/\bfront door(?= when the power\b)|\bflashlight(?: on my phone)? to find the (front door)(?=\.?$)/gi,'현관문'],
 [/\bsugar(?: out)? (if you like)(?=\.?$)/gi,'원한다면'],
 [/\bthree ways(?=\?$)/gi,'세 몫으로'],
 [/\blet me know(?= when we get to the next stop\b)/gi,'제게 알려 주세요'],
 [/\bthis car (run on)(?= diesel\b)/gi,'~을 연료로 쓰다'],
 [/\bprinted them out(?= at the library\b)/gi,'그 표들을 출력했다'],
 [/\bget in(?= for free on sundays\b)/gi,'입장하다'],
 [/\blet us know(?= in advance\b)/gi,'저희에게 알려 주세요'],
 [/\blet me know(?= when you have a moment\b)/gi,'알려 주세요'],
 [/\bworks best(?= for you\b)/gi,'가장 잘 맞다'],
 [/\bget(?= stage fright\b)/gi,'~을 느끼다'],
 [/\btickets for opening night (are gone)\b/gi,'모두 팔렸다'],
 [/\bby heart(?=\.?$)/gi,'외워서'],
 [/\brunning low on(?= office supplies\b)/gi,'~이 얼마 남지 않다'],
 [/\bcome with(?= the meal\b)/gi,'~에 딸려 나오다'],
 [/\bcome to(?= room temperature\b)/gi,'~이 되다'],
 [/\bbecause of(?= jet lag\b)/gi,'~ 때문에'],
 [/\bwhat if(?= i miss my connecting flight\b)/gi,'~하면 어떻게 하죠'],
 [/\bboth ways(?=\.?$)/gi,'갈 때와 올 때 모두'],
 [/\btook(?= a day trip\b)/gi,'다녀왔다'],
 [/\bget(?= motion sickness\b)/gi,'~을 하다'],
 [/\btook(?= a guided tour of the museum\b)/gi,'참가했다'],
 [/\bat a time(?=\.?$)/gi,'한 번에'],
 [/\b(?:took|take|takes|taking) part in\b/gi,'~에 참여하다'],
 [/\bbecause of(?= the stormy weather\b)/gi,'~ 때문에'],
 [/\bover here(?=\?$)/gi,'이쪽에'],
 [/\bon time(?=\.?$)/gi,'제시간에'],
 [/\blights suddenly (went out)\b/gi,'꺼졌다'],
 [/\bout of(?= its cage\b)/gi,'~에서 밖으로'],
 [/\bemail (went straight)(?= to my spam folder\b)/gi,'곧바로 들어갔다'],
 [/\bstay in touch\b/gi,'계속 연락하고 지내다'],
 [/\bzoom out(?=\.?$)/gi,'축소하다'],
 [/\bat any time\b/gi,'언제든지'],
 [/\bcame out(?= blurry\b)/gi,'사진이 나왔다'],
 [/\bfor years(?=\.?$)/gi,'몇 년 동안'],
 [/\bfell asleep\b/gi,'잠들었다'],
 [/\bin the distance(?=\.?$)/gi,'멀리서'],
 [/\bhold on to(?= the railing\b)/gi,'~을 붙잡다'],
 [/\btake turns(?= taking out the trash\b)/gi,'번갈아 하다'],
 [/\bsoy milk\b/gi,'두유'],
 [/\bfried rice\b/gi,'볶음밥'],
 [/\bmoved in(?=\.?$)/gi,'이사 왔다'],
 [/\bcame with(?= two kinds of salsa\b)/gi,'~이 곁들여 나왔다'],
 [/\bwell into(?= her nineties\b)/gi,'~에 한참 들어서도록'],
 [/\bfrom memory(?=\.?$)/gi,'외워서'],
 [/\bcame back(?= on stage\b)/gi,'돌아왔다'],
 [/\bat the movies\b/gi,'영화관에서'],
 [/\bstayed up(?= late to finish\b)/gi,'자지 않고 깨어 있었다'],
 [/\bset in(?= Paris\b)/g,'~을 배경으로 한'],
 [/\b(?:scored twice|comeback|took the lead) in (the second half)(?=\.?$)/gi,'후반전'],
 [/\btook turns(?= jumping on\b)/gi,'번갈아 했다'],
 [/\bwent up(?= this year\b)/gi,'올랐다'],
 [/\bin place of(?= a name\b)/gi,'~ 대신에'],
 [/\bwent up(?= in May\b)/gi,'올랐다'],
 [/\btakes attendance\b/gi,'출석을 확인하다'],
 [/\bgreen onions\b/gi,'파, 쪽파'],
 [/\bveggie wrap\b/gi,'채소를 얇은 빵에 말아 만든 음식'],
 [/\bcable car station\b/gi,'케이블카 승강장'],
 [/\bobservation tower\b/gi,'전망탑'],
 [/\bvisitor center\b/gi,'관광 안내소'],
 [/\bcommunity center\b/gi,'지역 주민을 위한 문화 센터'],
 [/\bmain gate\b/gi,'정문'],
 [/\bhardware store\b/gi,'철물점'],
 [/\bopera house\b/gi,'오페라 극장'],
 [/\bconcert hall\b/gi,'공연장'],
 [/\bdental clinic\b/gi,'치과'],
 [/\bon Sundays\b/gi,'일요일마다'],
 [/\bwalked back(?= from\b)/gi,'걸어 돌아왔다'],
 [/\b(?:clean|cleans|cleaned|cleaning) out(?= the fridge\b)/gi,'안을 비우고 정리하다'],
 [/\bcoupon is (good for)\b/gi,'~을 받는 데 쓸 수 있는'],
 [/\b(?:with|including) tax(?=\?$)/gi,'세금을 포함해서'],
 [/\bthanks to(?= a last-minute cancellation\b)/gi,'~ 덕분에'],
 [/\bsoup stock\b/gi,'육수'],
 [/\bout of(?= the bottle\b)/gi,'~에서 밖으로'],
 [/\bwarning light(?=\.?$)/gi,'경고등'],
 [/\bheadlight (is out)(?=\.?$)/gi,'불이 나갔다'],
 [/\bout of(?= petrol\b)/gi,'~이 다 떨어진'],
 [/\bbecause of(?= sickness\b)/gi,'~ 때문에'],
 [/\bpaper jam\b/gi,'종이 걸림'],
 [/\bgot married(?= in a small chapel\b)/gi,'결혼했다'],
 [/\bsends out(?= a weekly bulletin\b)/gi,'발송하다'],
 [/\bcame undone(?=\.?$)/gi,'풀렸다'],
 [/\bout of(?= an old towel\b)/gi,'~로'],
 [/\bcoming off(?=\.?$)/gi,'떨어지고 있는'],
 [/\bshaped like(?= a star\b)/gi,'~ 모양인'],
 [/\bcaught my eye\b/gi,'눈길을 끌었다'],
 [/\bfell off(?= my grandmother's necklace\b)/gi,'~에서 떨어졌다'],
 [/\bseat (cover)\b/gi,'덮개'],
 [/\ba good cleaning\b/gi,'깨끗이 닦는 것'],
 [/\bdark chocolate\b/gi,'다크 초콜릿'],
 [/\bunder construction\b/gi,'공사 중인'],
 [/\bcame on(?= as a substitute\b)/gi,'경기에 들어왔다'],
 [/\bzip up(?= your jacket\b)/gi,'지퍼를 잠그다'],
 [/\bsome (paint)(?= on my sleeve\b)/gi,'페인트'],
 [/\bhurry up(?=[.!])/gi,'서두르다'],
 [/\bfor now(?=\.?$)/gi,'우선, 일단'],
 [/\bin the wash(?=\.?$)/gi,'세탁할 때'],
 [/\bthese days\b/gi,'요즘'],
 [/\bby hand(?=\.?$)/gi,'손으로 직접'],
 [/\bfor a second\b(?! (?:interview|bag)\b)/gi,'잠깐'],
 [/\b(?:cut|cuts|cutting) back on(?= sugar\b)/gi,'~의 섭취를 줄이다'],
 [/\b(?:put|puts|putting) my phone away(?= at night\b)/gi,'휴대폰을 치워 두다'],
 [/\b(?:take|takes|taking) time(?= to relax\b)/gi,'시간을 내다'],
 [/\bas much as(?= it did yesterday\b)/gi,'~만큼 많이'],
 [/\bfor later(?=\.?$)/gi,'나중을 위해'],
 [/\bstill(?= or sparkling water\b)/gi,'탄산이 없는'],
 [/\bdental floss\b/gi,'치실'],
 [/\bin place(?= with a pin\b)/gi,'제자리에'],
 [/\bbulb in the hallway (burned out)\b/gi,'수명이 다해 꺼졌다'],
 [/\bout of(?= (?:wire|cardboard)\b)/gi,'~로'],
 [/\bblew out(?= all the candles\b)/gi,'불어 껐다'],
 [/\bcandles (at once)\b/gi,'한꺼번에'],
 [/\bturn the heater down\b/gi,'난방 온도를 낮추다'],
 [/\bcoat of paint\b/gi,'한 겹의 페인트칠'],
 [/\bgot off(?= the hook\b)/gi,'빠져나왔다'],
 [/\bfor a living\b/gi,'생계를 위해'],
 [/\bno need(?= to hurry\b)/gi,'~할 필요가 없음'],
 [/\bstarted out(?= as an ordinary\b)/gi,'시작되었다'],
 [/\bsaid goodbye\b/gi,'작별 인사를 했다'],
 [/\bmy name is (June)\b/gi,'준 (이름)'],
 [/\blighter(?= (?:shade of blue|color)\b)/gi,'더 밝은 (light의 비교급)'],
 [/\bknocked down(?= two trees\b)/gi,'쓰러뜨렸다'],
 [/\bknocked me over\b/gi,'나를 넘어뜨렸다'],
 [/\bgarbage cans\b/gi,'쓰레기통'],
 [/\bpulled up(?= outside the building\b)/gi,'차를 세웠다'],
 [/\bout of breath\b/gi,'숨이 찬'],
 [/\bcame out(?= after the author's death\b)/gi,'출간되었다'],
 [/\bspeak up(?=\.?$)/gi,'자신의 생각을 말하다'],
 [/\bgrew up(?= in a loving family\b)/gi,'자랐다'],
 [/\bcut off(?= the power\b)/gi,'끊다'],
 [/\bcomes in(?= at six\b)/gi,'출근하다'],
 [/\bout of(?= (?:glass cleaner|paper again|laundry detergent)\b)/gi,'~이 다 떨어진'],
 [/\bfell out of(?= my ear\b)/gi,'~에서 빠졌다'],
 [/\bfill out(?= this form\b)/gi,'작성하다'],
 [/\bcame to(?= thirty dollars\b)/gi,'합계가 ~이 되었다'],
 [/\bmade it to(?= the final\b)/gi,'~에 진출했다'],
 [/\bcomes with(?= one bed\b)/gi,'~이 갖춰져 있다'],
 [/\blet me(?= (?:give you a general idea|zip up your jacket)\b)/gi,'제가 ~할게요'],
 [/\bwhat if(?= we fail again\b)/gi,'~하면 어떻게 하죠'],
 [/\bdrop off(?= the rental car\b)/gi,'반납하다'],
 [/\bput up(?= (?:our|their|a|the) tent\b)/gi,'치다'],
 [/\bset up(?= camp\b)/gi,'마련하다'],
 [/\bcalls for(?= (?:only three ingredients|one ounce of butter)\b)/gi,'필요로 하다'],
 [/\broll up(?= the mat\b)/gi,'돌돌 말다'],
 [/\b(?:prepare|prepares|prepared|preparing) the (slides)\b/gi,'발표용 슬라이드'],
 [/\b(?:fill|fills|filling|filled) in(?= the table\b)/gi,'빈칸을 채우다'],
 [/\b(?:fill|fills|filling|filled) out(?= the application\b)/gi,'작성하다'],
 [/\b(?:set|sets|setting) up(?= the printer\b)/gi,'설정하다'],
 [/\b(?:set|sets|setting) up(?= the chairs\b)/gi,'배치하다'],
 [/\b(?:set|sets|setting) up(?= the registration desk\b)/gi,'설치하다'],
 [/\bare we (supposed to)\b/gi,'~하기로 되어 있는'],
 [/\b(let me know)(?= as soon as\b| once it's done\b)/gi,'제게 알려 주다'],
 [/\bonce it's done\b/gi,'일이 끝나면'],
 [/\bout of the office(?=\?$)/gi,'사무실을 비운 상태'],
 [/\bfresh in our minds\b/gi,'기억에 생생한'],
 [/\bgive me a minute(?= while\b)/gi,'잠시만 기다려 주세요'],
 [/\bthe next time(?= I need to\b)/gi,'다음에 ~할 때'],
 [/\bcame in(?= early this morning\b)/gi,'출근했다'],
 [/\beveryone else(?= arrived\b)/gi,'다른 사람들 모두'],
 [/\bwalked up to(?= me and offered to help\b)/gi,'~에게 다가왔다'],
 [/\bclosed for repairs(?=, so you'll need\b)/gi,'보수 공사로 통행이 금지된'],
 [/\bgo around the block(?=\.$)/gi,'한 블록 돌아가다'],
 [/\bfor the rest of the way(?=\?$)/gi,'남은 길을 가는 동안'],
 [/\beverything else(?= on hers\b)/gi,'나머지 전부'],
 [/\bput into words(?= how\b)/gi,'말로 표현하다'],
 [/\bgive me a call(?= and I'll make time\b)/gi,'내게 전화하다'],
 [/\bmake time(?= to listen\b)/gi,'시간을 내다'],
 [/\bto be honest(?=, I didn't expect to feel\b)/gi,'솔직히 말하면'],
 [/\bthe first time(?= I spoke in front of a crowd\b)/gi,'처음 ~했을 때'],
 [/\bthe last time(?= we visited this island\b)/gi,'지난번에 ~했을 때'],
 [/\bon the day(?= we arrived\b)/gi,'~한 날에'],
 [/\bthe next time(?= we [^,]+, let's invite the neighbors\b)/gi,'다음에 ~할 때'],
 [/\bmoved in(?= across the street\b)/gi,'이사 왔다'],
 [/\bmoved in (across the street)(?=\.$)/gi,'길 건너편에'],
 [/\blooking at our phones(?=\.$)/gi,'휴대폰을 보는 것'],
 [/\bone last time(?=\.$)/gi,'마지막으로 한 번 더'],
 [/\bwho (brought up)(?= .+ at the meeting\?$)/gi,'화제로 꺼내다'],
 [/\bwhat it's like(?= to be (?:a|an) )/gi,'어떤 경험인지'],
 [/\bover the years(?=\.$)/gi,'여러 해에 걸쳐'],
 [/\bfrom my hometown(?=\.$)/gi,'내 고향 출신인'],
 [/\bsocial worker\b/gi,'사회복지사'],
 [/\bphysical therapist\b/gi,'물리치료사'],
 [/\brescue diver\b/gi,'구조 잠수사'],
 [/\bmanagement consultant\b/gi,'경영 컨설턴트'],
 [/\bcity planning\b/gi,'도시 계획'],
 [/\bair quality\b/gi,'대기질'],
 [/\bwater quality\b/gi,'수질'],
 [/\bstreet lighting\b/gi,'가로등 조명'],
 [/\b(let me know)(?= when this .+ goes on sale\.$)/gi,'제게 알려 주다'],
 [/\bgoes on sale(?=\.$)/gi,'할인 판매를 시작하다'],
 [/\balong with(?= the box\.$)/gi,'~와 함께'],
 [/\bjust as(?= I was about to leave,)/gi,'막 ~하려는 바로 그때'],
 [/\b(?:I didn't have|I had) my .+ (with me)(?= when I went through security,|\.$)/gi,'내가 지니고'],
 [/\bbe back(?= to pick it up tomorrow\?)/gi,'다시 오다'],
 [/\bhurt (so much)(?=\.$)/gi,'그렇게 많이'],
 [/\bcomes and goes(?= throughout the day\.$)/gi,'나타났다 사라지기를 반복하다'],
 [/\bthe first time I've had .+ (in years)(?=\.$)/gi,'몇 년 만에'],
 [/\bmake an appointment(?= this morning\.$)/gi,'예약하다'],
 [/\bIt turned out to be harder .+ (on a regular basis)(?=\.$)/gi,'규칙적으로'],
 [/\bstick(?:ing)? to a sleep schedule\b/gi,'일정한 수면 시간을 지키다'],
 [/\bevery time(?= I try to book )/gi,'~할 때마다'],
 [/\bruns on(?= solar power\.$)/gi,'~을 동력으로 쓰다'],
 [/\bsewing machine(?= to me\.$)/gi,'재봉틀'],
 [/\bcan you (name)(?= the past participle of\b)/gi,'말하다'],
 [/\blet's (have a break)(?=\.$)/gi,'잠깐 쉬다'],
 [/\bhovering (in the air)(?=\.$)/gi,'공중에'],
 [/\bhad (run out of)(?= beans\.$)/gi,'~이 다 떨어지다'],
 [/\bthe bus had already (pulled away)\b/gi,'출발하다'],
 [/\btoo late to (turn back)(?=\.$)/gi,'돌아가다'],
 [/\banyone can (enter)(?= the contest\.$)/gi,'참가하다'],
 [/\bacross the hall\b/gi,'복도 건너편에'],
 [/\blocked myself out(?= and had to call my brother)/gi,'문이 잠겨 내가 들어가지 못하다'],
 [/\bmy grandmother (on the phone)(?=\?$)|\bon the phone(?= with my grandmother\?$)/gi,'전화로'],
 [/\bcleaned out(?= the closet at the end)/gi,'안의 물건을 꺼내 정리하다'],
 [/\bthat(?= I forgot the first line of)/gi,'그 결과 ~하다'],
 [/\bin my own words(?=\?$)/gi,'내 말로'],
 [/\bjust before I (went to bed)(?=\.$)/gi,'잠자리에 들었다'],
 [/\bmelted away(?=\.$)/gi,'완전히 녹다'],
 [/\blease (term)(?= for this apartment\?$)/gi,'계약 기간'],
 [/\bexpect my security deposit (back)(?=\?$)/gi,'돌려받는 것을'],
 [/\bout of order(?= since Monday\.$)/gi,'고장 난'],
 [/\bput up(?= curtains instead of these blinds\?)/gi,'달다'],
 [/\b(?:let|letting) me know(?= when the apartment| how long it usually takes| if you can hear)/gi,'제게 알려 주다'],
 [/\bcall my (cell)(?=\?$)/gi,'휴대폰'],
 [/\bjust as well(?= in this recipe\.$)/gi,'똑같이 잘'],
 [/\bwe'd (be happy to)(?= move a few rows back)/gi,'기꺼이 ~하다'],
 [/\b(traveled)(?= three stops in the wrong direction)/gi,'이동했다'],
 [/\bbe back(?= on (?:board|the boat)\?)/gi,'돌아와 있다'],
 [/\btaken a wrong turn\b/gi,'길을 잘못 들다'],
 [/\bcome back(?= with the same ticket\?)/gi,'다시 들어오다'],
 [/\bthe old town(?= early)/gi,'구시가지'],
 [/\bgo (for the day)(?=, but there was so much)/gi,'당일치기로'],
 [/\bknocked over(?= our trash can)/gi,'넘어뜨렸다'],
 [/\bput us in touch with(?= a local supplier)/gi,'우리를 ~와 연결해 주었다'],
 [/\bwalked over to(?= the fence)/gi,'~로 걸어왔다'],
 [/\bput up(?= a scaffold)/gi,'세우다'],
 [/\bto what extent(?= do you agree with the author)/gi,'어느 정도까지'],
 [/\btell a leopard and a cheetah (apart)\b/gi,'서로 구별하여'],
 [/\bmove on to(?= the next step\b)/gi,'~로 넘어가다'],
 [/\bmeeting minutes\b/gi,'회의록'],
 [/\bprice quote\b/gi,'견적서'],
 [/\b(?:put|puts|putting) up(?= the signs\b)/gi,'설치하다'],
 [/\b(?:send|sends|sending|sent) out(?= the agenda\b)/gi,'보내다, 배포하다'],
 [/\b(?:take|takes|taking|taken|took)(?= a screenshot\b)/gi,'캡처하다'],
 [/\b(?:take|takes|taking|taken|took)(?= the practice quiz\b)/gi,'퀴즈를 풀다'],
 [/\b(?:sign|signs|signing|signed) up for(?= the class\b)/gi,'~을 신청하다'],
 [/\bpermission slip\b/gi,'동의서'],
 [/\bby noon\b/gi,'정오까지'],
 [/\bif that helps\b/gi,'도움이 된다면'],
 [/\bcan you [^?.!]+ (?:cable|printer|charger|battery|computer|router|monitor|laptop|mouse|keyboard) (for me)(?=\?$)/gi,'저 대신'],
 [/\bbefore anything else(?=\.?$)/gi,'다른 일보다 먼저'],
 [/\bfor the next few days\b/gi,'앞으로 며칠 동안'],
 [/\bthey say(?= it'll be\b)/gi,'~라고 해요'],
 [/\baround here(?=\?$)/gi,'이 근처에'],
 [/\ball week\b/gi,'일주일 내내'],
 [/\bat the age of thirty\b/gi,'서른 살에'],
 [/\bover lunch\b/gi,'점심을 먹으면서'],
 [/\bmail carrier\b/gi,'우편 집배원'],
 [/\bguided (hike)\b/gi,'산행'],
 [/\bcome with(?= a manual\b)/gi,'~이 함께 제공되다'],
 [/\baccess to(?= clean water\b)/gi,'~을 이용할 수 있는 여건'],
 [/\b[Pp]lay(?:s|ed|ing)? (Go)\b/g,'바둑'],
 [/\b(?:do|does|did|doing|done) some (stretches)\b/gi,'스트레칭 동작'],
 [/\b(?:meditate|meditates|meditated|meditating) (in silence)\b/gi,'말없이 조용히'],
 [/\bhorseback riding\b/gi,'승마'],
 [/\b(?:take|takes|took|taking|taken)(?= a (?:dance|fitness) class\b)/gi,'수업을 듣다'],
 [/\banyone else(?= who['’]d like to\b)/gi,'다른 누군가'],
 [/\b(?:have|having|had|has)(?= a picnic\b)/gi,'소풍을 즐기다'],
 [/\b(?:thanks|thank you) for(?= helping me\b)/gi,'~해 줘서 고마워요'],
 [/\bchanged tables(?= earlier\b)/gi,'자리를 옮겼다'],
 [/\bthe order never (went through)(?= on their end\b)/gi,'처리됐다'],
 [/\bon their end(?=\.$)/gi,'상대방 쪽에서'],
 [/\blet me know(?= whether there's a way\b)/gi,'제게 알려 주다'],
 [/\bbusy streets(?=\.$)/gi,'차가 많이 다니는 도로'],
 [/\bcall ahead(?= to make sure its hours\b)/gi,'미리 전화하다'],
 [/\bleft for work(?= this morning\b)/gi,'출근했다'],
 [/\bhung up(?= the laundry before I left for work\b)/gi,'널다'],
 [/\bput away(?= the groceries before I left for work\b)/gi,'제자리에 정리하다'],
 [/\bmade the beds(?= before I left for work\b)/gi,'침구를 정돈했다'],
 [/\bleft for the day(?= without even realizing\b)/gi,'그날 일과를 마치고 돌아갔다'],
 [/\binstructions (made it sound)(?=\.$)/gi,'그렇게 들리게 했다'],
 [/\bmore times than I could count\b/gi,'셀 수 없이 여러 번'],
 [/\blet me know(?= by the end of the day\b)/gi,'제게 알려 주다'],
 [/\bbefore the team (comes in)(?= tomorrow\b)/gi,'출근하다'],
 [/\bbefore everyone (gets in)(?= tomorrow\b)/gi,'출근하다'],
 [/\bshort on time(?=, I would have offered\b)/gi,'시간이 부족한'],
 [/\bwent back (for another look)(?= rather than risk\b)/gi,'다시 살펴보려고'],
 [/\bthe (student services office)(?= will be closed\b)/gi,'학생지원실'],
 [/\bthe way I spoke(?= that I was feeling\b)/gi,'내 말투'],
 [/\bwhat had just happened(?=\.$)/gi,'방금 일어난 일'],
 [/\bmoved out(?=, I probably wouldn't have\b)/gi,'집을 나와 독립했다'],
 [/\bthink it through(?=\.$)/gi,'충분히 생각하다'],
 [/\btalk it over(?=\.$)/gi,'함께 의논하다'],
 [/\bon the other side of the mountain\b/gi,'산 너머에'],
 [/\bstill (make time)(?= to\b)/gi,'시간을 내다'],
 [/\ba try(?=, I might never have discovered\b)/gi,'한 번의 시도'],
 [/\bAs much as(?= I'd love to\b)/gi,'~하고 싶기는 하지만'],
 [/\bgrowing up(?=, I doubt\b)/gi,'자라면서'],
 [/\baccess to(?= (?:fresh food|sports facilities|public transportation|language services)\b)/gi,'~을 이용할 수 있는 여건'],
 [/\bdigital divide\b/gi,'정보 격차'],
 [/\burban planner\b/gi,'도시 계획가'],
 [/\bfollow-up story(?= about\b)/gi,'후속 기사'],
 [/\bgoing into(?= that line of work\b)/gi,'~ 분야에 뛰어드는 것'],
 [/\bit wasn't until(?= I started working that I realized\b)/gi,'~하고 나서야 비로소'],
 [/\bwhat it meant(?= to be an? .+ because my father was one\b)/gi,'무엇을 의미하는지'],
 [/\bgo on sale(?= today, I would have waited\b)/gi,'할인 판매를 시작하다'],
 [/\bfull price(?= when I first saw it\b)/gi,'정가'],
 [/\ba few more days(?= instead of paying\b)/gi,'며칠 더'],
 [/\boriginal form of payment\b/gi,'원래 결제 수단'],
 [/\bdelivery crew(?= take my old one away\b)/gi,'배송 기사들'],
 [/\bnot until(?= the bus had pulled away\b)/gi,'~하고 나서야'],
 [/\bthe bus had (pulled away)(?= did I realize\b)/gi,'출발하다'],
 [/\bgoes away(?= by the time I get to work\b)/gi,'가라앉다'],
 [/\bwhich is why(?= I made this appointment\b)/gi,'바로 그런 이유로'],
 [/\bmade this appointment\b/gi,'이번 진료를 예약했다'],
 [/\bevery single day(?=, I decided to start with\b)/gi,'하루도 빠짐없이'],
 [/\bcalled back(?= to book\b)/gi,'다시 전화했다'],
 [/\bpayment details(?=, could you tell me\b)/gi,'결제 정보'],
 [/\bin full(?= today\?$)/gi,'전액을'],
 [/\bthat same week(?=\?$)/gi,'바로 그 주에'],
 [/\bhow much(?= this .+ actually cost\b)/gi,'얼마인지'],
 [/\broom (for two)(?=, the last available room\b)/gi,'두 사람이 묵을'],
]
function commonNotes(text:string){
 const notes=contractions(text)
 for(const [pattern,long] of contextPairs)for(const [match,part] of text.matchAll(pattern))notes.push({short:part??match,long})
 for(const short of new Set(text.match(compoundPattern)))notes.push({short,long:compoundNotes.get(short.toLowerCase())!})
 for(const short of new Set(text.match(/\b[1-9]\d\d0s\b/g)))notes.push({short,long:short.slice(0,4)+'년대'})
 if(text.includes('-'))for(const short of new Set(tokensOf(text))){
  const match=measureModifier(short)
  if(match)notes.push({short,long:match.label})
 }
 for(const short of new Set(text.match(fixedPattern)))notes.push({short,long:fixedNotes.get(short)!})
 return notes
}
export function notation(text:string){
 const notes=commonNotes(text)
 for(const {short,long} of notesBySentence.get(text)??[])notes.push({short,long})
 return notes
}
function fits(expected:string[][],words:string[],start:number){
 return expected.every((options,n)=>{
  const position=start+n
  if(position<0)return options.includes('^')
  if(position>=words.length)return options.includes('$')
  if(options.includes(':duration')){
    const unit=measureModifier(words[position])?.unit
    if(unit==='minute'||unit==='hour')return true
  }
  if(options.includes(':digits')&&measureModifier(words[position])?.unit==='digit')return true
  return options.includes(words[position])||options.includes('*')
 })
}
function byCue(candidates:Item[],words:string[],index:number){
 for(const lemma of new Set(candidates.map(i=>i.en.toLowerCase()))){
  for(const rule of rules.get(lemma)??[]){
   if(rule.form&&rule.form!==words[index])continue
   if(!fits(rule.before,words,index-rule.before.length)||!fits(rule.after,words,index+1))continue
   const selected=candidates.find(i=>i.ko===rule.gloss&&i.en.toLowerCase()===lemma)
   if(selected)return selected
  }
 }
}

// A slot identifies the adjective even when it is also a past participle.
// Only these reviewed cases have several adjectival senses in the same topic.
const stateGlosses:Record<string,string>={anxious:'불안한',cool:'서늘한',gray:'흐린'}
function inState(item:Item,word:string,candidates:Item[]){
 const adjectives=candidates.filter(i=>i.en===word&&i.pos==='형용사')
 if(adjectives.length===1)return adjectives[0]
 const relevant=adjectives.filter(i=>i.topic===item.topic||i.topics?.includes(item.topic))
 return relevant.length===1?relevant[0]:relevant.find(i=>i.ko===stateGlosses[word])
}

export type Usage={token:string,gloss:string}
export type WordLink={item:Item,token:string,ambiguous:boolean,choices?:Item[],grammar?:string,usage?:Usage}

// A local translation like “동안” in “for ten minutes” explains this sentence.
// It must never change a saved dictionary meaning or the item's answer key.
function usageAt(word:Item,token:string,words:string[],index:number):Usage|undefined{
 if(word.level!==1&&word.level!==2)return
 const pattern=usageRules.get(word.en.toLowerCase())?.find(rule=>
    (!rule.form||rule.form===words[index])&&fits(rule.before,words,index-rule.before.length)&&fits(rule.after,words,index+1))
 if(pattern&&pattern.gloss!==word.ko)return {token,gloss:pattern.gloss}
}
export function wordLinks(item:Item):WordLink[]{
 return dictionaryLinks(item)
}

type Action=NonNullable<ReturnType<typeof actionFor>>

type Repeated={action?:Action,start:number,end:number,slot:string}

// Preserve a reading only inside one unambiguous occurrence of the authored
// phrase. In "I like painting pictures", the verb has changed form, but the
// noun still refers to paintings, unlike "taking pictures".
function repeatedPart(source:Item,en:string):Repeated|undefined{
 if(!source.slot||!source.pattern||source.id!=='drill:'+source.pattern+':'+source.slot)return
 if(source.example!==en&&!source.alt?.includes(en))return
 const action=actionFor(source)
 const inserted=action?.phrase??insertionFor(source)
 if(!inserted)return
 const phrase=tokensOf(inserted.toLowerCase())
 const tokens=tokensOf(en.toLowerCase())
 // A registered paraphrase may switch between a participle and a past
 // or base form. Keep the object reading only when the verb also matches.
 const changedVerb=action&&source.alt?.includes(en)&&['task-already','task-done','task-forgot','play-once'].includes(source.pattern)
 const matches=tokens.flatMap((word,n)=>{
  if(!phrase.slice(1).every((part,k)=>part===tokens[n+k+1]))return []
  if(word===phrase[0])return [n]
  const gerund=action&&source.pattern==='play-like'&&word.endsWith('ing')
  return (changedVerb||gerund)&&formCandidates(word).some(i=>i.pos==='동사'&&i.en===phrase[0])?[n]:[]
 })
 if(matches.length!==1)return
 const start=matches[0]
 return {action:action?{...action,offset:start}:undefined,start,end:start+phrase.length,slot:source.slot}
}

// The same menu item can be ordered with either “get” or “have”.
// These overrides only apply to the opening of a reviewed question or
// one of its registered answers. They never change a free example.
function openingSense(pattern:string|undefined,word:string,index:number,reviewed:boolean){
 if(!reviewed)return
 if(pattern==='debate-recommend'&&word==='article')return {lemma:'article',gloss:'기사'}
 if((pattern==='debate-subject'||pattern==='debate-suggest')&&word==='about')return {lemma:'about',gloss:'관하여'}
 if((pattern==='office-by'||pattern==='task-mind')&&index===0&&word==='could')return {lemma:'could',gloss:'해 주시겠어요'}
 if(index!==2)return
 if((pattern==='order-instead'&&word==='get')||(pattern==='menu-to-go'&&word==='have'))
  return {lemma:word,gloss:'주문하다'}
}
// Keep pronouns, intensifiers and verbs tied to their role in each frame.
// In a longer forecast, 'it' may refer to the forecast itself.
const weatherFrames=new Set(['day-yet','day-sky','day-this','day-week','day-weekend','day-usual','day-place','day-often','day-forecast','day-extra','day-surprise','day-beach','day-remember','day-pictures','day-start'])
const usageByFrame=new Map<string,Map<string,string>>([
 ['office-accountability',new Map([['incomplete','불완전한'],['it','지금 확보한 정보'],['though','~이긴 해도'],['available','확보한'],['would','~할 것이다 · 가정의 결과']])],
 ['debate-neutral',new Map([['on','~에 관한'],['those','그'],['where','어떤 점에서'],['differ','의견이 다르다'],['forestry','산림 관리'],['conservation','절약'],['engagement','참여'],['youth','청년']])],
 ['debate-only',new Map([['on','~에 대한'],['much','많이'],['do','도치에 쓰인 조동사']])],
 ['debate-voice',new Map([['whose','앞에 나온 사람들의'],['on','~에 관한'],['in','~에서'],['me','내게'],['final','마지막']])],
 ['debate-rewrite',new Map([['over','~에 대한'],['devote','할애하다'],['to','~에'],['background','배경 설명']])],
 ['debate-evidence',new Map([['it','앞의 주장'],['that','앞의 가정을 설명하는 말'],['test','검증하다'],['real-world','실제의']])],
 ['debate-minority',new Map([['those','~하는 사람들'],['who','앞의 사람들을 설명하는 말'],['fail','~하지 못하다']])],
 ['people-interview',new Map([['what','~하는 것'],['strike','인상 깊게 다가오다'],['how','얼마나'],['little','적은'],['much','많이'],['spend','시간을 쓰다'],['qualification','자격 요건']])],
 ['people-expect',new Map([['appreciation','가치에 대한 이해'],['for','~에 대한'],['prove','~임이 드러나다']])],
 ['people-learning',new Map([['much','많이']])],
 ['mood-answer',new Map([['what','~한 것'],['reach','이르다'],['point','상태'],['for','~ 때문에'],['uncertain','확신이 없는'],['vulnerable','상처받기 쉬운']])],
 ['mood-future',new Map([['how','얼마나'],['first','처음으로'],['try','노력하다'],['of','~을']])],
 ['day-doc',new Map([['what','~하는 것'],['it','날씨를 나타내는 주어'],['how','얼마나'],['once','~하자마자'],['hazy','연무가 낀']])],
 ['play-routine',new Map([['how','얼마나'],['much','많이']])],
 ['play-view',new Map([['what','~한 것'],['excuse','구실'],['bring','한데 모으다'],['from','~ 소속의']])],
 ['craft-experience',new Map([['while','비록 ~이지만'],['comfortable','익숙한'],['enough','충분히'],['show','시범을 보이다']])],
 ['shop-match',new Map([['amount','금액'],['list','표시하다'],['you','상대방']])],
 ['habit-change',new Map([['about','~에 관한 것'],['less','~라기보다는'],['organize','일과를 짜다'],['day','하루']])],
 ['travel-desk',new Map([['who','앞의 직원을 설명하는 말'],['agent','예약 담당자'],['which','어떤'],['could','~할 수 있다'],['would','~할지']])],
 ['menu-fix',new Map([['what','~한 것'],['it','뒤의 to부정사를 대신하는 주어'],['would','~할 수 있을까요']])],
 ['way-detour',new Map([['trip','가는 길'],['add','더 걸리게 하다']])],
 ['digital-caused',new Map([['me','나에게'],['be','~할 수 있었다 · was I able to']])],
 ['class-focus',new Map([['meet','모이다']])],
 ['reading-criteria',new Map([['what','~하는 것'],['should','~해야 한다']])],
 ['office-confusion',new Map([['assume','당연히 ~라고 여기다'],['it','앞에 나온 업무'],['us','우리']])],
 ['office-promise',new Map([['should','아마 ~할 수 있을 것이다'],['extension','기한 연장']])],
 ['office-action',new Map([['over','끝난'],['anyone','누군가'],['they','그 일을 맡을 사람'],['would','~할지']])],
 ['office-condition',new Map([['which','어느']])],
 ['office-divide',new Map([['who','앞의 동료를 설명하는 말'],['from','~ 소속의'],['this','이번'],['with','~와 함께']])],
 ['task-decide',new Map([['need','~해야 하다']])],
 ['task-early',new Map([['no','~이 없는'],['need','필요']])],
 ['task-check',new Map([['please','~해 주세요']])],
 ['class-assign',new Map([['by','~까지'],['so','그래서']])],
 ['class-teach',new Map([['tell','~하라고 지시하다'],['us','우리에게']])],
 ['class-rubric',new Map([['it','뒤의 how절을 대신하는 주어']])],
 ['office-person',new Map([['it','뒤의 to부정사를 대신하는 주어']])],
 ['device-office',new Map([['this','오늘']])],
 ['office-switch',new Map([['this','오늘']])],
 ['digital-button',new Map([['which','어떤']])],
 ['campus-step',new Map([['me','제게'],['need','~해야 하다']])],
 ['help-write',new Map([['need','~해야 하다']])],
 ['order-remember',new Map([['come','주문한 메뉴가 나오다']])],
 ['order-told',new Map([['could','~할 수 있다고'],['close','영업을 마치다']])],
 ['order-receipt',new Map([['this','이'],['on','~에']])],
 ['menu-not-ours',new Map([['on','~에'],['who','앞의 두 사람을 설명하는 말']])],
 ['menu-split',new Map([['on','~에'],['put','계산에 넣다'],['hers','그분의 계산서']])],
 ['menu-run-out',new Map([['me','저']])],
 ['menu-accident',new Map([['us','저희에게']])],
 ['menu-time',new Map([['me','제게'],['it','걸리는 시간을 말할 때 쓰는 주어']])],
 ['way-rain',new Map([['it','날씨를 나타내는 주어']])],
 ['way-stop',new Map([['another','추가로']])],
 ['way-directions',new Map([['me','저에게']])],
 ['way-confused',new Map([['need','~해야 하다']])],
 ['way-directions-note',new Map([['direction','길 안내']])],
 ['venue-door',new Map([['light','조명'],['lock','잠긴'],['at','~에']])],
 ['visit-trade',new Map([['explore','둘러보다'],['on my own','우리끼리']])],
 ['store-hold',new Map([['hold','따로 빼 두다']])],
 ['store-sell',new Map([['what','~하는 것']])],
 ['mood-never',new Map([['this','이렇게까지']])],
 ['mood-normal',new Map([['normal','자연스러운'],['this','이렇게'],['it','뒤의 to부정사를 대신하는 주어']])],
 ['mood-tell',new Map([['tell','알아차리다'],['by','~을 듣고'],['be','~하다']])],
 ['mood-talk',new Map([['how','얼마나'],['for','~을']])],
 ['mood-admit',new Map([['how','얼마나'],['until','~하고 나서야'],['that','강조한 시점과 뒤의 사건을 이어 주는 말']])],
 ['mood-vivid',new Map([['how','얼마나'],['be','~하다']])],
 ['mood-memory',new Map([['how','얼마나'],['in','~에'],['journal','일기장']])],
 ['mood-listen',new Map([['ever','혹시라도'],['just','그냥']])],
 ['day-race',new Map([['should','~하는 게 좋을까요']])],
 ['day-remember',new Map([['this','이']])],
 ['day-pictures',new Map([['how','얼마나']])],
 ['day-start',new Map([['take a break','오래 쉬다'],['be','~하다']])],
 ['day-wrap',new Map([['me','나에게'],['for','~을 기념해']])],
 ['play-years',new Map([['while','얼마간의 시간'],['since','~한 지']])],
 ['play-together',new Map([['who','앞의 이웃들을 설명하는 말']])],
 ['play-regular',new Map([['it','뒤의 to부정사를 대신하는 목적어'],['much','훨씬'],['long','고된']])],
 ['play-reminder',new Map([['them','그들과'],['about','~하던 때를 떠올리면']])],
 ['play-tradition',new Map([['what','~하는 점'],['us','우리에게'],['it','앞에서 말한 활동']])],
 ['sport-learn',new Map([['mean','~할 생각이다'],['on','~에'],['anyone','누군가']])],
 ['partner-place',new Map([['where','앞의 장소를 설명하는 말'],['week','몇 주']])],
 ['craft-supply',new Map([['would','~할까요']])],
 ['craft-class',new Map([['who','앞의 사람을 설명하는 말'],['idea','아이디어'],['me','저에게'],['for','~에 관한']])],
 ['debate-recommend',new Map([['on','~에 관한']])],
 ['debate-missing',new Map([['in','~에'],['mention','언급하다']])],
 ['debate-enough',new Map([['on','~에'],['into','~에 관한'],['much','많이']])],
 ['debate-views',new Map([['on','~에 대한'],['move','이사하다']])],
 ['debate-agree',new Map([['to','~의 말에']])],
 ['debate-reason',new Map([['join','가입하다']])],
 ['debate-location',new Map([['hold','개최하다']])],
 ['debate-notice',new Map([['carefully','찬찬히'],['notice','안내문']])],
 ['people-job',new Map([['who','앞의 사람을 설명하는 말']])],
 ['people-choice',new Map([['work','노력'],['do','의문문을 만드는 조동사'],['it','앞에서 말한 직업을 갖는 일']])],
 ['people-advice',new Map([['what','어떤'],['who','앞의 사람을 설명하는 말'],['would','~하시겠어요'],['be','~이 되다']])],
 ['people-books',new Map([['career','진로'],['with','~와 나눈']])],
 ['people-cv',new Map([['us','저희에게'],['please','~해 주세요'],['your','본인의']])],
 ['people-shadow',new Map([['project','과제'],['job','하는 일']])],
 ['shop-last',new Map([['if','~인지']])],
 ['shop-buyer',new Map([['what','~하는 것']])],
 ['shop-stock',new Map([['please','~해 주세요'],['when','~할 때']])],
 ['shop-refund',new Map([['back','다시'],['you','판매자에게']])],
 ['shop-website',new Map([['in person','실제로 보면'],['from','~와 비교해'],['way','모습'],['in','~에서'],['on','~에'],['your','판매자 측의']])],
 ['shop-cart',new Map([['online','온라인으로']])],
 ['shop-gift-slip',new Map([['who','앞의 친구를 설명하는 말'],['for','~에 대한'],['to','~에게']])],
 ['shop-power',new Map([['can','~해 주실 수 있나요']])],
 ['shop-warranty',new Map([['cover','보증 범위에 포함하다'],['by','~에 의해'],['for','~에 대한']])],
 ['shop-door',new Map([['fit','크기가 맞아 들어가다']])],
 ['shop-space',new Map([['fit','크기가 맞아 들어가다'],['need','~해야 하다']])],
 ['object-distract',new Map([['leave','두고 오다'],['for','~의 값으로'],['to','~와']])],
 ['object-found',new Map([['leave','놓아두다'],['where','~한 곳에'],['search','뒤지다'],['for','~을 찾으려고']])],
 ['object-assist',new Map([['them','그 사람에게']])],
 ['object-disappeared',new Map([['security','보안 검색대'],['go','지나다']])],
 ['object-talk',new Map([['leave','두고 가다']])],
 ['object-found-desk',new Map([['turn in','분실물을 맡기다']])],
 ['shop-replace',new Map([['take away','수거하다'],['one','제품'],['arrange','신청하다']])],
 ['body-night',new Map([['this','오늘'],['bad','더 심한'],['worse','더 심한'],['it','앞에서 말한 통증']])],
 ['body-check',new Map([['where','앞의 부위를 설명하는 말'],['me','내게'],['to','~을']])],
 ['body-describe',new Map([['it','앞에서 말한 통증']])],
 ['symptom-nurse',new Map([['me','내게']])],
 ['symptom-journal',new Map([['first','처음으로'],['appointment','진료'],['it','앞에서 말한 날짜'],['at','~할 때']])],
 ['habit-difficult',new Map([['make','시간을 내다']])],
 ['habit-week',new Map([['try','~하려고 노력하다'],['a few','몇']])],
 ['habit-routine',new Map([['could','~할 수 있도록']])],
 ['habit-notice',new Map([['it','뒤의 행동을 대신하는 주어'],['hard','더 어려운']])],
 ['habit-phone',new Map([['phone','휴대폰'],['on','~에'],['busy','가장 바쁜']])],
 ['travel-how',new Map([['how far','얼마나']])],
 ['travel-resend',new Map([['through','~을 통해'],['your','예약을 받는 곳의']])],
 ['travel-problem',new Map([['freeze','화면이 멈추다'],['confirm','확정하다']])],
 ['travel-concierge',new Map([['us','저희를']])],
 ['stay-check',new Map([['from','~에서']])],
])
function frameUsage(pattern:string,lemma:string,at:number|undefined,question:boolean){
 const gloss=usageByFrame.get(pattern)?.get(lemma)
 if(gloss)return gloss
 if(pattern==='mood-admit'&&lemma==='it'&&at===0)return '시점을 강조하는 문장의 주어'
 if(pattern==='travel-online'&&lemma==='online')return '온라인으로'
 if(pattern==='travel-availability'&&lemma==='available')return '예약 가능한'
 if(pattern==='travel-advance'&&lemma==='should')return '~하는 게 좋을까요'
 if(pattern==='symptom-report'&&lemma==='with')return '~이 있는 상태로'
 if(pattern==='body-less'&&lemma==='do')return '앞의 hurt를 대신함'
 if(pattern==='body-less'&&lemma==='it')return '앞에서 말한 부위'
 if(pattern==='body-ask'&&lemma==='look')return '살펴보다'
 if(pattern==='body-ask'&&lemma==='at')return '~을'
 if(pattern==='object-home'&&lemma==='leave')return '두고 오다'
 if(pattern==='object-ask'&&lemma==='hold')return '들고 있다'
 if(pattern==='object-class'&&lemma==='back')return '다시'
 if(pattern==='object-check'&&lemma==='need')return '~할 필요가 있다'
 if(pattern==='object-return'&&lemma==='who')return '앞의 사람을 설명하는 말'
 if(pattern==='object-return'&&lemma==='right')return '맞죠?'
 if(['object-class','object-call'].includes(pattern)&&lemma==='please')return '~해 주세요'
 if(pattern==='object-call'&&lemma==='me')return '저에게'
 if((pattern==='task-done'||pattern==='office-anyone')&&lemma==='yet'&&question)return '이제, 지금쯤'
 if((pattern==='order-please'||pattern==='order-phrase')&&lemma==='please')return '~ 주세요'
 if(lemma==='it'&&weatherFrames.has(pattern))return pattern==='day-forecast'?'날씨를 나타내는 말':'날씨를 나타내는 주어'
 if(lemma==='be'&&(weatherFrames.has(pattern)||['day-report','mood-are','mood-guess','mood-yesterday'].includes(pattern)))return '~하다'
 if(lemma==='make'&&(pattern==='mood-good'||pattern==='mood-makes'))return '~하게 하다'
 if(lemma==='it'&&pattern==='mood-good')return '뒤의 행동을 대신하는 주어'
 if(lemma==='so'&&pattern==='mood-state')return '무척'
 if(at!==0)return
 if(pattern==='device-next'&&lemma==='should')return '~하는 게 좋을까요'
 if(pattern==='menu-try'&&lemma==='try')return '맛보다'
 if(['order-get','menu-to-go','order-instead'].includes(pattern)&&['can','could'].includes(lemma))return '~을 주시겠어요'
 if(pattern==='chores-us'&&lemma==='let')return '같이 ~하자'
 if((pattern==='office-by'||pattern==='device-please'||pattern==='help-learn')&&lemma==='can')return '~해 주실 수 있나요'
}

// A short contextual translation need not identify a dictionary sense.
// For instance, both paying by card and going by bus can use “~로”.
// Require positive context for these alternatives instead of linking a
// new definition solely because it accepts the same Korean answer.
const usageNeedsCue=new Set(['~로','~에 걸쳐','조금이라도','일부','나오다','시내'])

function dictionaryLinks(item:Item,repeated?:Repeated,example?:ReturnType<typeof exampleRules.get>):WordLink[]{
 if(item.level===1)return []
 const action=repeated?.action??actionFor(item)
 const {pattern,slot}=item
 const reviewed=pattern&&slot&&item.id==='drill:'+pattern+':'+slot
 const fixed=reviewed?patternRules.get(pattern):undefined
 const inserted=reviewed?slotRules.get(slot):undefined
 const raw=tokensOf(item.en)
 const question=item.en.trimEnd().endsWith('?')
 // Numbers can disambiguate a following word without becoming dictionary links.
 const possessive=/s['’]\s/i.test(item.en)
 const original=raw.includes('')||possessive?item.en.trim().split(/\s+/):[]
 const words=raw.map((w,index)=>!w&&/^[+-]?\d+(?:[.,]\d+)?[°,.?!]?$/.test(original[index])?'#':w.toLowerCase())
 // Retain a plural possessive in the visible cue without changing dictionary lookup.
 const display=possessive?raw.map((w,n)=>/s['’]$/i.test(original[n])?w+"'":w):raw
 const notes=commonNotes(item.en)
 const scoped=notesBySentence.get(item.en)
 // Suppress misleading literal readings only within this occurrence of
 // a fixed expression. A note can cover more than two tokens.
 const explained=new Set<number>()
 for(const {short} of notes){
  const terms=short.split(' ')
  for(let start=0;start<=raw.length-terms.length;start++){
   if(terms.every((term,n)=>term===raw[start+n]))terms.forEach((_,n)=>explained.add(start+n))
  }
 }
 const expanded=new Map(notes.filter(note=>note.short.includes("'")).map(note=>[note.short,note.long]))
 const result=new Map<string,WordLink>()
 function add(word:Item,token:string,choices?:Item[],at?:number){
  // Some expressions, such as "take a trip", have a helpful local reading
  // without a corresponding dictionary entry. Keep every sense selectable.
  const sameWord=!choices||choices.every(v=>v.id===word.id&&v.en===word.en)
  const context=reviewed?frameUsage(pattern,word.en,at,question):undefined
  const usage=context?{token,gloss:context}:at!==undefined&&sameWord?usageAt(word,token,words,at):undefined
  const key=(choices?'?'+token.toLowerCase():word.id+'|'+word.ko)+'|'+(usage?.gloss??'')
  if(!result.has(key))result.set(key,{item:word,token,ambiguous:!!choices,choices,usage})
 }
 let particle=-1
 const helpers=new Set<number>()
 for(let index=0;index<words.length;index++){
  // A helper in “I've got back pain” cannot begin the verb “get back”.
  if(index===particle||helpers.has(index)||scoped?.some(n=>index>=n.start&&index<n.end))continue
  const word=words[index]
  if(!word)continue
  const token=display[index]
  const phrase=expressionAt(words,index)
  const overlapsVerb=phrase&&action&&!action.skip&&index<=action.offset&&index+phrase.parts.length>action.offset
  if(phrase&&!overlapsVerb&&!scoped?.some(n=>n.start>index&&n.start<index+phrase.parts.length)){
   if(phrase.entry.id!==item.id){
    const entry=phrase.entry
    const spelling=raw.slice(index,index+phrase.parts.length).join(' ')
    if(entry.senses){
     const choices=entry.senses.map(s=>inSense(entry,s.ko))
     const context=[...words.slice(0,index),entry.en,...words.slice(index+phrase.parts.length)]
     const selected=phrase.separated&&phrase.gloss?choices.find(i=>i.ko===phrase.gloss):byCue(choices,context,index)
     add(selected??choices[0],spelling,selected?undefined:choices,index)
    }else add(entry,spelling,undefined,index)
   }
   if(phrase.separated)particle=index+phrase.parts.length-1
   else index+=phrase.parts.length-1
   continue
  }
  if(action&&index>=action.offset&&index<action.offset+action.skip)continue
  if(index!==action?.offset){
   const role=auxiliaryAt(words,index,expanded.get(token),question)
   if(role){
    const entry=findWord(role.lemma)
    if(entry){
     const cue=display.slice(role.start??index,role.end+1).join(' ')
     const name=reviewed&&pattern==='day-start'&&role.name==='과거의 계획'?'과거 시점의 예상':role.name
     const key='!'+name+'|'+cue.toLowerCase()
     result.set(key,{item:entry,token:cue,ambiguous:false,grammar:name})
     if(role.skip)for(const helper of role.skip)helpers.add(helper)
     continue
    }
   }
  }
  const modifier=measureModifier(word)
  if(modifier){
   const entry=findWord(modifier.unit)
   if(entry)result.set('!measure|'+word,{item:entry,token,ambiguous:false,grammar:'복합 형용사'})
   continue
  }
  // A reviewed main verb still has its own dictionary entry when
  // a note explains the entire phrase, e.g. “clean out the fridge”.
  // "water quality" and "street lighting" also have a reviewed literal noun.
  const within=repeated&&index>=repeated.start&&index<repeated.end
  const assigned=within?slotRules.get(repeated.slot):inserted
  const literalNoun=(slot==='river-quality'&&word==='water')||(slot==='street-lighting'&&word==='lighting')
  if(explained.has(index)&&index!==action?.offset&&!(literalNoun&&assigned?.has(word)))continue
  const pair=pairedSpelling(word,words[index+1])
  if(pair&&(!action||action.offset!==index&&action.offset!==index+1)){
   add(pair,token+' '+raw[++index])
   continue
  }
  const range=decadeRange(words,index)
  const all=formCandidates(range?.lemma??word)
  if(!all.length)continue
  // An example can require a different verb (found → find). Never let a
  // decision made for one sense select it in free text or a neighboring card.
  const pick=example?.get(word)
  if(pick&&words.indexOf(word)===words.lastIndexOf(word)){
   const entry=all.find(i=>i.en.toLowerCase()===pick.lemma&&i.ko===pick.gloss)
   if(entry){add(entry,token,undefined,index);continue}
  }
  // An added sense is a search result, not a reason to undo a reviewed
  // reading in a previously issued sentence. Reuse that reading unless
  // its actual context selects a new sense. New examples and personal
  // text keep the full ambiguity when no context is available.
  const affected=all.length>1&&all.some(c=>c.priorGrade===null)
  const prior=affected&&item.priorGrade!==null&&!item.id.startsWith('user-')?
   all.filter(c=>c.priorGrade!==null):[]
  const candidates=prior.length?prior:all
  if(action&&index===action.offset){
   const lemma=action.phrase.split(' ')[0]
   const verbs=candidates.filter(i=>i.pos==='동사'&&i.en===lemma&&(!action.sense||i.ko===action.sense))
   if(verbs.length===1){add(verbs[0],token,undefined,index);continue}
  }
  if(prior.length&&prior.length<all.length){
   const original=prior[0]
   const usage=reviewed?frameUsage(pattern,original.en,index,question):undefined
   const local=usage??usageAt(original,token,words,index)?.gloss
   const exact=local?all.filter(c=>c.id===original.id&&(c.ko===local||
    !usageNeedsCue.has(local)&&c.meanings?.includes(local))):[]
   const cue=byCue(all,words,index)
   const active=cue??(exact.length===1?exact[0]:undefined)
   if(active?.priorGrade===null&&!fixed?.has(word)&&!assigned?.has(word)){
    add(active,token,undefined,index)
    continue
   }
  }
  if(candidates.length===1){add(candidates[0],token,undefined,index);continue}
  const adjective=adjectiveAt(item,index)===word?inState(item,word,candidates):undefined
  // Never assume a repeated token in the frame means the same thing as the inserted one.
  const rule=openingSense(pattern,word,index,!!reviewed)??fixed?.get(word)??(assigned?.has(word)&&words.indexOf(word)===words.lastIndexOf(word)?assigned.get(word):undefined)
  const sense=rule?candidates.find(i=>i.en===rule.lemma&&i.ko===rule.gloss):undefined
  const selected=adjective??sense??(range?candidates.find(i=>i.ko===range.gloss):byCue(candidates,words,index))
  if(selected){add(selected,token,undefined,index);continue}
  // Ambiguous spellings stay explorable without presenting a guessed translation.
  add(candidates[0],token,candidates,index)
 }
 return [...result.values()]
}
// These alternatives change only a fixed opening. All remaining words
// keep the same role in the order, purchase or search.
const paraphrases=new Map([
 ['way-arrive',['Text me when ','Send me a text when ']],['way-lost',['Could you show me ','Could you tell me ']],
 ['order-instead',['Could I have ','Could I get ']],['menu-to-go',['Can I get ','Could I get ','Can I have ']],
 ['chores-us',["Let's ",'Let us ']],['order-get',['Can I get ','Could I get ']],['order-me',["I'll have ",'I will have ']],
 ['shop-take',["I'll take ",'I will take ']],['object-find',["I can't find ",'I cannot find ']],
 ['object-help',['Can you help me find ','Could you help me find ']],
 ['travel-online',['Where can I reserve ','Where can I book ']],
 ['habit-week',["I've been trying to ",'I have been trying to ']],
 ['symptom-before',["I've had ",'I have had ']],
 ['body-ask',['Could you take a look at ','Could you look at ']],
 ['object-run',["I was late because I couldn't find ",'I was late because I could not find ']],
 ['office-by',['Can you ','Could you ']]
])
function equivalentPattern(item:Item,en:string){
 const pair=item.pattern&&paraphrases.get(item.pattern)
 // Only the time expression or clause order changes in these alternatives.
 if(item.pattern==='object-ask'&&item.alt?.includes(en)&&en===item.en.replace(/ for a second\?$/,' for a moment?'))return item.pattern
 if(item.pattern==='object-call'&&item.alt?.includes(en)&&en===item.en.replace(/^If you find (.+), please call me\.$/,'Please call me if you find $1.'))return item.pattern
 if(item.pattern==='body-less'&&item.alt?.includes(en)&&en===item.en.replace(" doesn't hurt "," does not hurt "))return item.pattern
 if(item.pattern==='task-done'&&item.alt?.includes(en)&&en.startsWith('Have you ')&&en.endsWith(' yet?'))return item.pattern
 if(item.pattern==='task-mind'&&item.alt?.includes(en)&&en.startsWith('Could you ')&&en.endsWith(' before you leave?'))return item.pattern
 if(item.alt?.includes(en)){
  if(item.pattern==='shop-power'&&en===item.en.replace(/turn (this .+) on\?$/,'turn on $1?'))return item.pattern
  if(item.pattern==='debate-suggest'&&en===item.en.replace(/^Let's discuss /,"Let's talk about "))return item.pattern
  if(item.pattern==='debate-subject'&&en===item.en.replace(/^It's /,'It is '))return item.pattern
  if(item.pattern==='debate-recommend'&&en===item.en.replace('an article about ','an article on '))return item.pattern
  if(item.pattern==='debate-missing'&&en===item.en.replace("wasn't mentioned",'was not mentioned'))return item.pattern
 }
 if(item.pattern==='travel-phrase'&&item.example===en&&en==='Can I '+item.en+'?')return item.pattern
 if(item.pattern==='way-near'&&item.example===en&&en.toLowerCase()==="let's meet "+item.en.toLowerCase()+'.')return item.pattern
 if(item.pattern==='order-phrase'&&item.example===en&&en.toLowerCase()===item.en.toLowerCase()+', please.')return item.pattern
 if(!pair||!item.alt?.includes(en)||!item.en.startsWith(pair[0]))return
 const body=item.en.slice(pair[0].length)
 if(pair.slice(1).some(opening=>en===opening+body))return item.pattern
}
// Other examples and answers can use a completely different construction.
export function sentenceReading(item:Item,en:string){
 const example:Item={...item,level:3,pattern:equivalentPattern(item,en),en}
 // Keep the adjective when the registered answer expands I've to I have.
 // An unrelated example may use the same word as a noun.
 if(item.pattern==='mood-never'&&item.alt?.includes(en)&&adjectiveAt(item,4)&&
    en===item.en.replace(/^I've /,'I have ').replace(/\.$/,' before.')){
  example.pattern=item.pattern
  setAdjectives(example,5,item.en.slice("I've never felt this ".length,-1))
 }
 const assigned=item.level===1&&item.priorGrade===null&&item.example===en?
  exampleRules.get(exampleKey(item)):undefined
 const links=dictionaryLinks(example,repeatedPart(item,en),assigned).filter(link=>
  link.grammar||link.item.id!==item.id&&!link.choices?.some(choice=>choice.id===item.id)
 )
 return {links,notes:notation(en)}
}
