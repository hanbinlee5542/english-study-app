import type {Item} from '../domain/model'
import {measureModifier} from '../domain/quantities'
import wordLinks from './grammar-words.txt?raw'

export type GrammarEntry=[title:string,structure:string,description:string,example:string,translation:string]
export const grammar:GrammarEntry[]=[
 ['문장 구조','주어 + 동사 + 목적어','누가 무엇을 하는지 주어와 동사로 시작해요. 행동의 대상이 있으면 동사 뒤에 놓아요.','I read a book.','저는 책을 읽어요.'],
 ['be동사','주어 + am / are / is + 상태','I에는 am, you와 복수에는 are, he·she·it에는 is를 붙여요. 형용사가 어떤 상태인지 설명해요.',"I'm hungry.",'배가 고파요.'],
 ['현재 시제','주어 + 동사원형 / 동사-s','습관과 일반적인 사실에 써요. he·she·it처럼 3인칭 단수 주어 뒤에서는 보통 -s를 붙여요.','She takes the bus every day.','그녀는 매일 버스를 타요.'],
 ['현재진행형','am / are / is + 동사-ing','지금 일어나고 있거나 현재 진행 중인 일을 말해요.','They are making dinner.','그들은 저녁을 준비하고 있어요.'],
 ['현재완료','have / has + 과거분사','과거의 경험이나 지금까지 이어지는 일, 지금도 남아 있는 결과를 말해요. yesterday처럼 지난 시점을 밝힐 때는 보통 과거형을 써요.',"I've lost my keys.",'열쇠를 잃어버려서 지금 없어요.'],
 ['현재완료진행','have / has been + 동사-ing','과거부터 이어진 활동 자체나 지속 기간을 강조해요.',"I've been waiting for an hour.",'한 시간째 기다리고 있어요.'],
 ['과거완료','had + 과거분사','과거의 한 시점을 기준으로 그보다 먼저 일어난 일을 표현해요.','The bus had already left when I arrived.','제가 도착했을 때 버스는 이미 떠났어요.'],
 ['조동사','can / could / should + 동사원형','주어와 관계없이 조동사 다음에는 동사원형을 써요. could로 정중한 부탁을 할 수 있어요.','Could you call me later?','나중에 전화해 주시겠어요?'],
 ['전치사','in / on / at + 시간·장소','큰 범위나 내부에는 in, 표면이나 특정 날짜에는 on, 지점이나 시각에는 at을 주로 써요.','Meet me at the station at noon.','정오에 역에서 만나요.'],
 ['부정사','to + 동사원형','하고 싶은 행동, 목적이나 이유를 나타낼 수 있어요.','I came here to see you.','당신을 만나러 여기 왔어요.'],
 ['동명사','동사-ing','동작을 명사처럼 사용해요. enjoy나 finish 뒤에 행동을 쓸 때는 동명사가 와요.','I enjoy swimming.','저는 수영하는 걸 좋아해요.'],
 ['관계절','명사 + who / which / that + 절','앞 명사를 설명해요. 사람에는 who, 사물에는 which를 쓸 수 있어요. 목적어를 대신하는 경우 생략할 수도 있어요.','This is the café that I told you about.','여기가 제가 말씀드린 카페예요.'],
 ['수동태','be + 과거분사','행동을 받는 쪽을 주어로 둬요. 행위자를 밝히고 싶다면 by 뒤에 덧붙여요.','The letter was delivered yesterday.','편지가 어제 배달됐어요.'],
 ['가정법','If + 주어 + had + 과거분사, 주어 + would have + 과거분사','실제로 일어나지 않은 과거와 그에 따른 결과를 가정해요. 가능했던 일을 말할 때는 would 대신 could를 쓸 수 있어요.',"If I'd known, I would have called.",'알았더라면 전화했을 거예요.'],
 ['분사구문','현재분사·과거분사 + 구, 주절','주절과 주어가 같은 부사절을 줄일 때 써요. 능동이면 보통 -ing, 수동이면 과거분사를 써요.','Walking home, I saw a rainbow.','집으로 걸어가다가 무지개를 봤어요.'],
 ['비교급과 최상급','-er than / more … than / the most …','비교급은 두 대상을 비교하고 최상급은 범위 안에서 가장 두드러진 것을 나타내요.','This route is faster than that one.','이 길이 저 길보다 빨라요.'],
 ['조건문','If + 현재형, 주어 + will / can + 동사','미래의 실제 가능한 조건에는 if 절에 현재형을 사용해요.',"If it rains, I'll stay home.",'비가 오면 집에 있을게요.'],
 ['의문사와 to부정사','how / what / where + to + 동사원형','방법, 할 일, 목적지를 짧게 말할 수 있어요. how to get to는 가는 방법, what to do는 할 일을 뜻해요.','Show me how to get to the station.','역으로 가는 방법을 알려 주세요.'],
 ['간접의문문','의문사 + 주어 + 동사','질문을 다른 문장에 넣을 때 주어와 동사의 순서에 유의해요.','Do you know where she lives?','그녀가 어디에 사는지 아세요?'],
 ['양보절','Although / Even though + 절','예상과 어긋나는 결과 앞에 배경을 제시해요. 같은 문장의 주절에 but을 겹쳐 쓰지 않아요.','Although it was cold, I went out.','추웠지만 밖에 나갔어요.'],
 ['도치','부정어구 + 조동사 + 주어 + 동사','부정어구를 앞으로 보내 강조할 때 조동사와 주어의 순서가 바뀌어요.','Never have I seen such a view.','이런 풍경은 처음 봐요.'],
 ['과거 시제','주어 + 동사의 과거형','과거에 끝난 일을 이야기해요. 규칙동사에는 보통 -ed를 붙이고 go처럼 불규칙한 동사는 따로 익혀요.','We went to the park yesterday.','어제 공원에 갔어요.'],
 ['과거진행형','was / were + 동사-ing','과거 특정 시각에 하고 있던 일을 말해요. I was wondering은 지금 하는 부탁을 부드럽게 꺼낼 때도 써요.','I was cooking when you called.','전화했을 때 저는 요리하고 있었어요.'],
 ['미래진행형','will be + 동사-ing','미래의 어느 시점에 진행 중일 일이나 예정된 일정을 말해요.',"I'll be arriving after midnight.",'자정이 지나 도착할 예정이에요.'],
 ['미래 표현','will / be going to + 동사원형','말하는 순간에 결정한 일이나 약속에는 will을 많이 써요. 이미 세운 계획은 be going to로 말할 수 있어요.',"I'll call you tonight.",'오늘 밤에 전화할게요.'],
 ['명사구','(관사) + (형용사) + 명사','사람이나 사물을 가리키는 말들을 한 덩어리로 묶어요. 수량이나 종류가 드러나도록 명사 앞뒤에 정보를 더할 수 있어요.','A glass of cold water would be nice.','찬물 한 잔이면 좋겠어요.'],
 ['동사구','동사 + 목적어·부사 등','행동과 그에 딸린 말을 묶어서 익혀요. 시제와 주어에 따라 앞의 동사형이 달라져요.','She takes care of the dog.','그녀는 개를 돌봐요.'],
 ['명령문','동사원형 / Don’t + 동사원형','상대에게 행동을 요청할 때 보통 주어 you를 생략해요. please를 덧붙이면 부탁을 부드럽게 할 수 있어요.','Please close the door.','문을 닫아 주세요.'],
 ['권유 표현','Would you like + 명사?','음식이나 음료를 권할 때 써요. 원하면 Yes, please.로, 정중히 사양할 때는 No, thank you.로 답할 수 있어요.','Would you like some tea?','차 좀 드시겠어요?'],
 ['요청 표현','명사구 + please / Could I have …?','가게에서 원하는 것을 말하고 please를 붙이면 짧게 주문할 수 있어요. 문장으로 주문할 때는 Could I have를 써 보세요.','Two tickets, please.','표 두 장 주세요.'],
 ['도움 제안','Do you want me to / Would you like me to + 동사원형?','내가 어떤 일을 해 줄지 상대방에게 물어요. me가 뒤에 나오는 일을 할 사람이에요. Would you like me to로 물으면 더 정중해요.','Would you like me to save the file?','제가 파일을 저장할까요?'],
 ['제안','Let’s + 동사원형 / Shall we + 동사원형?','같이 무언가를 하자고 말할 때 Let’s 뒤에는 동사원형을 써요. Shall we go?는 함께 갈지 묻는 말이에요. How about 뒤에 동명사를 붙여도 제안할 수 있어요.',"Let's eat outside.",'밖에서 먹자.'],
 ['의문문','의문사 + be동사 + 주어?','무엇을 묻는지 먼저 말하고 be동사와 주어의 순서를 바꿔요. 일반동사의 현재형을 물을 때는 보통 do나 does를 써요.','Where is my phone?','내 휴대폰은 어디에 있지?'],
 ['관사','a / an / the + 명사','처음 언급한 하나의 대상을 a나 an으로 소개해요. 특정한 대상을 함께 알고 있다면 the를 써요.','I found a key. The key was under my chair.','열쇠 하나를 찾았어요. 그 열쇠는 의자 밑에 있었어요.'],
 ['존재 표현','There is / are + 명사','무엇이 있음을 처음 소개할 때 써요. 뒤에 나오는 명사가 단수이면 is, 복수이면 are를 써요.','There are three chairs in the room.','방에 의자가 세 개 있어요.'],
 ['형용사','형용사 + 명사 / 주어 + 연결동사 + 형용사','명사 앞 또는 be, seem, look 같은 동사 뒤에서 성질이나 상태를 설명해요.','The soup smells good.','수프 냄새가 좋아요.'],
 ['부사','주어 + 빈도부사 + 일반동사','부사는 동작의 빈도나 방식, 시간 등을 덧붙여요. usually 같은 빈도부사는 보통 일반동사 앞, be동사 뒤에 와요.','I usually walk to work.','저는 보통 걸어서 출근해요.'],
 ['접속사','절 + and / but / so + 절','비슷한 내용을 이을 때는 and, 대조할 때는 but, 결과를 말할 때는 so를 써요.','It was late, so we took a taxi.','늦은 시간이라 택시를 탔어요.'],
 ['이유 부사절','주절 + because + 주어 + 동사','왜 그랬는지 설명하는 절을 because로 연결해요. 명사로 이유를 말할 때는 because of를 쓸 수 있어요.','I turned on the light because it was dark.','어두워서 불을 켰어요.'],
 ['시간 부사절','when / while / as soon as + 주어 + 동사','행동의 시점이나 순서를 말해요. 미래의 일을 나타내는 시간 부사절에는 보통 현재형을 써요.',"I'll text you when I arrive.",'도착하면 문자할게요.'],
 ['간접화법','주어 + said (that) + 절','누군가 한 말을 자신의 관점에서 전해요. 과거의 말을 전할 때 인칭이나 시제, 시간 표현이 달라질 수 있어요.','He said he was ready.','그는 준비가 됐다고 했어요.'],
 ['명사절','that / what / whether + 절','문장이 다른 문장 안에서 주어나 목적어 같은 명사 역할을 해요. what은 보통 ‘~하는 것’으로 해석해요.','What you said helped me.','네가 한 말이 내게 도움이 됐어.'],
 ['주어와 동사','주어의 수 + 알맞은 동사형','주어와 동사 사이에 꾸미는 말이 길어도 핵심 명사가 단수인지 복수인지 먼저 살펴보세요.','The box of letters is on the desk.','편지가 든 상자는 책상 위에 있어요.'],
 ['병렬 구조','A and B / both A and B','같은 역할을 하는 단어나 구를 연결할 때는 형태도 나란히 맞춰요.','I enjoy reading and writing.','저는 읽는 것과 쓰는 것을 즐겨요.'],
 ['구동사','동사 + 부사·전치사','동사에 짧은 말이 더해져 하나의 뜻을 이루어요. turn off처럼 분리할 수 있는 표현은 대명사를 가운데에 놓아요.','Please turn it off.','그걸 꺼 주세요.'],
 ['인칭대명사','I → me / she → her / they → them','주어 자리에 I, she, they를 쓰고 동사나 전치사 뒤의 목적어 자리에는 me, her, them을 써요. you와 it은 두 자리에서 형태가 같아요.','She called me, and I thanked her.','그녀가 전화를 해 줘서 제가 고맙다고 했어요.'],
 ['감탄문','What + a/an + 형용사 + 단수 명사!','보고 듣거나 느낀 것에 감탄할 때 써요. 여러 개이거나 셀 수 없는 것에는 a나 an을 쓰지 않아요.','What a nice day!','정말 좋은 날이네요!'],
 ['증상 말하기','have / have got + 증상','지금 어디가 불편한지 말할 때 have를 써요. 대화에서는 I have 대신 I’ve got도 자주 써요.',"I've got a headache.",'머리가 아파요.'],
 ['소유 표현','my + 명사 / mine','소유를 나타내는 my, your, her 뒤에는 명사를 붙여요. 무엇을 가리키는지 분명하면 mine, yours, hers처럼 한 단어로 말할 수 있어요.','Your bag is here. Mine is in the car.','네 가방은 여기 있어. 내 건 차에 있고.'],
 ['재귀대명사','주어 + 동사 + -self / -selves','행동을 한 사람과 그 대상이 같을 때 써요. 단수는 myself, yourself처럼 -self로, 복수는 ourselves, yourselves처럼 -selves로 끝나요. 주체를 강조하거나 by 뒤에서 혼자 했다는 뜻을 나타내기도 해요.','We taught ourselves to swim.','우리는 수영을 독학했어요.'],
 ['지시 표현','this / that + 단수, these / those + 복수','가까운 대상을 하나 가리킬 때 this, 여럿이면 these를 써요. 먼 대상에는 that, those를 써요. 명사 없이 단독으로 쓸 수도 있어요.','This is my desk. Those are your books.','이건 내 책상이고 저것들은 네 책이야.'],
 ['부정대명사','someone / anyone / nothing + 단수 동사','특정하지 않은 사람이나 사물을 가리켜요. -one, -body, -thing으로 끝나는 부정대명사는 주어일 때 일반적으로 단수로 다뤄요. 꾸며 주는 형용사는 뒤에 둬요.','Is anybody here free this afternoon?','여기 오늘 오후에 시간 되는 사람 있나요?'],
 ['셀 수 없는 명사','some + 명사 / a piece of + 명사','advice, information, furniture처럼 보통 낱개로 세지 않는 명사에는 바로 a를 붙이거나 복수형을 쓰지 않아요. 개수를 셀 때는 알맞은 단위를 더해요.','She gave me two pieces of advice.','그녀가 제게 조언을 두 가지 해 줬어요.'],
 ['복합 형용사','숫자-단위 + 명사','숫자와 단위를 붙여 뒤의 명사를 꾸밀 때는 하이픈(-)으로 연결하고 단위는 단수로 써요. ten minutes가 a ten-minute walk로 바뀌어요. 층을 나타내는 fifth-floor처럼 순서를 나타내는 말도 쓸 수 있어요.','It’s a ten-minute walk to the station.','역까지 걸어서 10분 거리예요.'],
 ['수량 표현','many / few + 복수 명사, much / little + 셀 수 없는 명사','개수는 many, few로, 양은 much, little로 나타내요. few와 little은 거의 없다는 뜻이고 a few와 a little은 조금 있다는 뜻이에요.','We have a few cups but very little tea.','컵은 몇 개 있지만 차는 거의 없어요.'],
 ['위치를 나타내는 전치사','위치 + 기준이 되는 대상','above는 기준보다 높은 곳, below는 낮은 곳에 써요. 두 물건 사이에는 between A and B를, 여럿에 둘러싸여 있을 때는 among을 쓸 수 있어요.','The clock is above the door.','시계가 문 위쪽에 있어요.'],
 ['이동을 나타내는 전치사','동사 + into / onto / toward + 장소','into는 안으로, onto는 표면 위로 옮겨 가는 움직임을 말해요. toward는 어느 쪽으로 가는지 방향을 알려 줘요.','A cat jumped onto the bench.','고양이 한 마리가 벤치 위로 뛰어올랐어요.'],
 ['정중한 부탁','Could you + 동사원형? / Would you mind + 동사-ing?','상대방에게 부탁할 때 Could you 뒤에 원하는 행동을 말해요. Would you mind로 시작할 때는 그 행동을 동명사로 나타내요.',"Would you mind turning the music down?",'음악 소리 좀 줄여 주시겠어요?'],
 ['권유와 희망','Would you like + 명사? / would like to + 동사원형','음식이나 음료를 권할 때 Would you like 뒤에 대상을 붙여요. 같이 할 일을 제안할 때는 그 뒤에 to와 동사원형을 붙일 수 있어요.','Would you like to join us?','우리와 함께하실래요?'],
 ['과거의 습관','과거 시점 + would + 동사원형','예전의 어느 때인지 알려 준 다음, 그때 반복해서 했던 행동을 말할 수 있어요. 과거의 상태까지 나타낼 때는 used to를 쓸 수 있어요.','When I was a child, we would go camping every July.','어릴 때 우리 가족은 7월마다 캠핑을 가곤 했어요.'],
 ['현재와 다른 가정','If + 주어 + 과거형, 주어 + would + 동사원형','현재 사실과 다른 상상을 말해요. 여기서 if절의 과거형은 상상이 현실과 떨어져 있다는 걸 나타내요.','If I lived closer, I would walk to work.','더 가까이 산다면 걸어서 출근할 텐데요.'],
 ['과거에 대한 후회','should have + 과거분사','지난 일에 대해 달리 행동하는 편이 좋았을 거라고 말해요. 하지 말았어야 했다는 뜻은 should not have 다음에 과거분사를 붙여요.',"I should have asked for help.",'도움을 청했어야 했어요.'],
 ['과거에 대한 추측','must have + 과거분사','과거에 그런 일이 일어났다고 강하게 추측해요. 반면 must 뒤에 동사원형을 바로 써서 현재의 상황을 짐작할 수 있어요.',"She must have missed the bus.",'그녀가 버스를 놓친 게 틀림없어요.'],
 ['조언과 예상','should + 동사원형','사람에게 권하는 일이나 상황상 일어날 가능성이 높은 일을 말해요. 같은 should라도 문맥에 따라 달라져요.','The store should be open by now.','지금쯤이면 가게가 열려 있을 거예요.'],
 ['가능성과 허락','may / might / can + 동사원형','어떤 일이 일어날 수도 있을 때 may, might, could를 써요. 허락을 구할 때는 Can I…?, Could I…? 또는 좀 더 격식 있게 May I…?라고 물어요.','It might rain, so may I borrow your umbrella?','비가 올지도 모르는데 우산을 빌려도 될까요?'],
 ['조건을 나타내는 unless','unless + 주어 + 동사','unless는 보통 if … not과 비슷하게 ‘~하지 않는 한’이라는 뜻이에요. 미래 일을 말해도 조건을 나타내는 절에서는 보통 현재형을 써요.',"We'll walk unless it rains.",'비가 오지 않는 한 걸어갈 거예요.'],
 ['의문사 없는 간접의문문','whether / if + 주어 + 동사','예나 아니요로 답하는 질문을 문장 속에 넣을 때 whether나 if를 써요. whether 뒤에 or not을 붙여 양쪽 가능성을 보여 줄 수 있어요.',"I'm not sure whether the store is open.",'가게가 열려 있는지 잘 모르겠어요.'],
 ['선호 표현','would rather + 동사원형 (+ than + 동사원형)','선택지 중 더 원하는 쪽을 먼저 말해요. 동사 앞에 to를 붙이지 않아요. 하고 싶지 않을 때는 would rather not을 써요.',"I'd rather wait here than walk in the rain.",'비를 맞으며 걷느니 여기서 기다리겠어요.'],
 ['경험을 묻는 현재완료','Have you ever + 과거분사?','지금까지 한 번이라도 해 본 적이 있는지 물어요. 답할 때 경험이 없으면 never를 쓸 수 있어요. 구체적인 과거 시점이 나오면 보통 과거형을 써요.','Have you ever seen a whale?','고래를 본 적 있나요?'],
 ['대안을 나타내는 표현','instead / instead of + 명사 또는 동사-ing','대안을 말한 뒤에 instead를 붙일 수 있어요. 무엇을 대신하는지도 말할 때는 instead of 뒤에 그 대상을 이어요.','I made tea instead of buying coffee.','커피를 사는 대신 차를 끓였어요.'],
 ['방향과 장소를 나타내는 부사','go / come / stay + 장소 부사','upstairs, downstairs, abroad, indoors 같은 부사는 이동 방향이나 머무는 곳을 나타내요. 이때 go upstairs처럼 앞에 to를 붙이지 않아요.','We went upstairs after dinner.','저녁을 먹고 위층으로 올라갔어요.'],
 ['막연한 장소 표현','somewhere / anywhere / nowhere / everywhere + 형용사','어딘지 정하지 않고 말할 때 써요. 형용사로 장소를 꾸밀 때는 somewhere warm처럼 뒤에 붙여요. nowhere만으로 부정의 뜻이 나요.',"Let's sit somewhere quiet.",'어디 조용한 곳에 앉자.'],
 ['부정의 뜻을 가진 부사','주어 + hardly / rarely / seldom + 일반동사','hardly는 정도가 아주 낮을 때, rarely와 seldom은 횟수가 드물 때 써요. 이미 부정의 뜻이 있어서 같은 의미로 not을 덧붙이지 않아요.','I hardly ever watch TV.','저는 TV를 거의 보지 않아요.'],
 ['정도를 나타내는 부사','very / quite / rather + 형용사 또는 부사','성질이나 동작이 어느 정도인지 덧붙여요. rather는 예상과 다르거나 조금 의외라는 느낌을 줄 수 있어요.','The soup was rather salty.','수프가 좀 짰어요.'],
 ['문장 전체를 꾸미는 부사','Luckily / Unfortunately / Sadly, + 문장','문장 앞에서 뒤에 나오는 일에 대한 말하는 사람의 태도나 판단을 덧붙여요. 문두의 부사 뒤에는 흔히 쉼표를 써요.','Luckily, we caught the last bus.','다행히 우리는 막차를 탔어요.'],
 ['이미 지난 일에 대한 아쉬움','I wish + 주어 + had + 과거분사','이미 일어난 일이 실제와 달랐다면 좋았을 거라고 말해요. I wish I had called는 전화를 하지 않아서 아쉽다는 뜻이에요.','I wish I had stayed a little longer.','조금 더 머물렀더라면 좋았을 텐데요.'],
 ['정도와 결과','so + 형용사 또는 부사 + that + 주어 + 동사','so 뒤에서 정도를 말하고 that 뒤에서 그로 인한 결과를 설명해요. so와 that 사이에 얼마나 춥거나 빠른지 같은 정보가 들어가요.','It was so cold that the lake froze.','날씨가 너무 추워서 호수가 얼었어요.'],
 ['목적을 나타내는 so that','so that + 주어 + can / could + 동사원형','앞 행동을 한 목적을 뒤에서 설명해요. so와 that을 붙여 쓰고 뒤에 어떤 일을 할 수 있게 하려는지 말해요. 대화에서는 that을 빼기도 해요.','I wrote it down so that I could remember it.','기억해 두려고 적어 놓았어요.'],
 ['사역동사 make','make + 목적어 + 동사원형','누군가 무엇을 하게 만들 때 써요. 행동을 하는 사람을 make 뒤에 놓고 그다음 동사 앞에는 to를 붙이지 않아요.','Her stories always make me laugh.','그 애가 들려주는 이야기는 언제나 나를 웃게 해요.'],
 ['한계를 나타내는 표현','too + 형용사 또는 부사 + (for + 사람) + to + 동사원형','정도가 지나쳐서 어떤 일을 하기 어렵다고 말해요. 누가 그 일을 하기 어려운지 밝힐 때는 to 앞에 for me처럼 덧붙여요.','The box is too heavy for me to lift.','상자가 너무 무거워서 제가 들 수 없어요.'],
 ['과거의 계획','was / were going to + 동사원형','과거에 어떤 일을 할 계획이었다고 말해요. 뒤에 but으로 말을 이으면 계획이 어떻게 달라졌는지 설명할 수 있어요.','I was going to walk home, but it started to rain.','걸어서 집에 가려고 했는데 비가 내리기 시작했어요.'],
 ['목적어의 상태 설명','find / make / keep + 목적어 + 형용사','형용사가 목적어의 상태를 설명해요. find는 그 상태라고 여기거나 느낄 때, make는 그렇게 만들 때, keep은 그 상태를 유지할 때 써요.','I found the final question difficult.','마지막 문제가 어렵게 느껴졌어요.'],
 ['가목적어 it','find + it + 형용사 + to + 동사원형','어떤 일을 하기 쉽거나 어렵다고 느낄 때 먼저 it을 목적어 자리에 놓아요. 그 일이 무엇인지는 형용사 뒤의 to부정사로 설명해요.','I find it hard to say no.','저는 거절하기가 어려워요.'],
 ['조심스럽게 부탁하기',"I’d appreciate it if you + 과거형 / could + 동사원형",'앞으로 해 주었으면 하는 일을 부드럽게 부탁할 때 써요. if 뒤에서 과거형을 쓰면 부탁을 조심스럽게 전할 수 있어요.',"I’d appreciate it if you kept this between us.",'이 얘기는 우리 둘만 알고 있으면 좋겠어요.'],
 ['예전의 습관과 상태','used to + 동사원형','예전에 자주 했던 일이나 지금과 달랐던 상태를 말해요. used to live는 예전에 살았지만 지금은 살지 않는다는 뜻이에요.','We used to live near the station.','우리는 예전에 역 근처에 살았어요.'],
 ['익숙해지는 과정','get used to + 명사 또는 동사-ing','점차 익숙해지는 일을 나타내요. 여기서 to는 전치사라서 뒤에 행동을 넣을 때 동명사를 써요. 이미 익숙하면 be used to라고 해요.',"I’m getting used to working at night.",'밤에 일하는 데 익숙해지고 있어요.'],
 ['부분 부정','not necessarily / not always / not all','모든 경우에 해당하는 것은 아니라고 말해요. not necessarily는 꼭 그렇지는 않다는 뜻이고 not always는 항상 그렇지는 않다는 뜻이에요.','The most expensive option is not necessarily the best.','가장 비싼 선택지가 반드시 가장 좋은 건 아니에요.'],
 ['함께 변하는 두 요소','the + 비교급 …, the + 비교급 …','한쪽이 바뀔수록 다른 쪽이 어떻게 달라지는지 말해요. 두 비교급 앞에 각각 the를 붙여요. 두 변화의 방향은 같을 수도, 다를 수도 있어요.','The more I practice, the easier it gets.','연습할수록 더 쉬워져요.'],
 ['only로 시작하는 도치','Only after + 주어 + 동사, 조동사 + 주어 + 동사','어떤 일이 있고 나서야 다음 일이 일어났다고 강조해요. after로 시작하는 부분은 평소 어순을 유지하고 주절에서만 조동사를 주어 앞으로 옮겨요.','Only after I got home did I notice the mistake.','집에 와서야 실수를 알아차렸어요.'],
 ['둘 중 하나 또는 둘 다 아님','either + 단수 명사 / neither + 단수 명사','either는 두 가지 중 어느 하나, neither는 두 가지 모두 해당되지 않을 때 써요. 둘을 가리키는 말이 이미 있다면 either of them이나 neither of them으로도 표현할 수 있어요.','Either day is fine, but neither time works for me.','날짜는 어느 쪽이든 괜찮지만 시간은 둘 다 안 돼요.'],
 ['두 가지를 잇는 접속사','either A or B / neither A nor B','둘 중 선택할 때는 either와 or를, 둘 다 부정할 때는 neither와 nor를 짝지어 써요. A와 B에는 역할이 같은 말을 나란히 놓아요.',"The shop sells neither tea nor coffee.",'그 가게에서는 차도 커피도 팔지 않아요.'],
 ["과거완료진행","had been + 동사-ing","과거의 한 시점까지 어떤 활동이 계속되고 있었음을 나타내요. 얼마나 오래 이어졌는지 함께 말할 수 있어요.","I had been walking for an hour when it started to rain.","비가 내리기 시작했을 때 저는 한 시간째 걷고 있었어요."],
 ["완료 수동태","have / has / had been + 과거분사","주어가 겪은 일이 기준 시점까지 일어났음을 나타내요. have와 has는 현재, had는 과거를 기준으로 해요.","The meeting has been canceled.","회의가 취소됐어요."],
 ["진행 수동태","am / are / is / was / were + being + 과거분사","주어가 어떤 동작의 대상이고 그 일이 진행 중일 때 써요. being을 과거분사 앞에 넣어요.","The package is being weighed.","지금 소포의 무게를 재고 있어요."],
 ["의무와 필요","have to / has to / had to + 동사원형","상황 때문에 무언가를 해야 한다고 말할 때 써요. do not have to는 할 필요가 없다는 뜻이에요.","I have to leave early today.","오늘은 일찍 떠나야 해요."],
 ["일반동사 의문문","Do / Does / Did + 주어 + 동사원형?","질문하는 역할은 do가 맡아요. 현재는 주어에 따라 do나 does, 과거는 did를 쓰고 뒤의 동사는 원형으로 두세요.","Did you lock the door?","문 잠갔어요?"],
 ["일반동사 부정문","주어 + do / does / did + not + 동사원형","행동을 하지 않는다고 말할 때 not을 붙여요. 말할 때는 don’t, doesn’t, didn’t로 줄여 쓰기도 해요.","She doesn't drink coffee.","그녀는 커피를 마시지 않아요."],
 ["과거에 대한 가정","would have + 과거분사","과거에 조건이 달랐으면 어떤 결과가 생겼을지 말해요. 앞의 조건을 이미 알고 있다면 결과만 말할 수도 있어요.","I would have waited if I had known.","알았더라면 기다렸을 텐데요."],
 ["과거의 가능성","could / may / might have + 과거분사","이미 일어난 일에 대해 가능성을 말해요. could have는 할 수 있었지만 실제로는 하지 않은 일에도 써요.","We could have taken the bus.","우리는 버스를 탈 수도 있었어요."],
 ["미래완료","will have + 과거분사","미래의 어느 시점까지 일이 끝나 있을 것으로 예상할 때 써요.","I will have finished the report by noon.","정오까지는 보고서를 끝냈을 거예요."],
 ['아직 하지 않은 일','have / has yet to + 동사원형','지금까지 일어나지 않았거나 앞으로 해야 할 일을 나타내요. not을 따로 붙이지 않아요.','We have yet to hear back from the hotel.','아직 호텔에서 답이 오지 않았어요.'],
 ['완료 분사구문','Having + 과거분사, 주어 + 동사','주절의 일보다 먼저 끝난 행동을 문장 앞에 놓아요. 두 행동을 하는 사람이 같아야 해요.','Having finished my homework, I went for a walk.','숙제를 마치고 산책을 나갔어요.'],
 ['가정법 도치','Had + 주어 + 과거분사, 주어 + would / could / might have + 과거분사','과거를 다르게 가정할 때 if를 빼고 had를 주어 앞으로 보낼 수 있어요. Had I known은 If I had known과 같은 뜻이에요.','Had I known about the delay, I would have called.','지연된다는 걸 알았더라면 전화를 했을 텐데요.'],
 ['생략','(공통되거나 분명한 말) + 핵심 표현','상황상 뜻이 분명한 말은 가벼운 대화에서 생략하기도 해요. 완전한 문장과 함께 익혀 보세요.','Ready to go?','갈 준비 됐어?']
]

export const grammarIndex=new Map(grammar.map(entry=>[entry[0],entry]))

export const wordTopics=wordLinks.split(/\r?\n/).flatMap(row=>{
 if(!row.trim()||row.startsWith('#'))return []
 const [topic,pos,words]=row.split('|')
 return words.trim().split(/\s+/).map(word=>{
  const [en,gloss]=word.split(':')
  return {topic,pos,en:en.replaceAll('_',' '),ko:gloss?.replaceAll('_',' ')}
 })
})

export function grammarFor(item:Item){
 if(item.grammar)return item.grammar
 const pos=item.level===2&&(item.id.startsWith('phrase:')||item.id.startsWith('base-'))?'표현':
    item.level===1&&item.id.startsWith('base-')?item.pos:undefined
 if(!pos)return
 const en=item.en.toLowerCase()
 return wordTopics.find(link=>link.en===en&&link.pos===pos&&(!link.ko||link.ko===item.ko))?.topic
}

// Match classroom notation ("too … to") separately from continuous phrases ("so that").
function searchKey(value:string){
 return value.toLowerCase().replace(/[‘’]/g,"'").replace(/(?:\.{2,}|[~～…])+/g,'…').replace(/\s+/g,'')
}
const patterns=new Map<string,string>([
 ['아직 하지 않은 일','have yet to|has yet to|had yet to'],
 ['완료 분사구문','having pp|having p.p.'],
 ['복합 형용사','하이픈|숫자 단위|복합형용사|수사 명사'],
 ['가정법 도치','had I known|had we known'],
 ['의문사와 to부정사','how to|how to get to|where to|what to|의문사 to 부정사'],
 ['권유 표현','would you like|음식 권하기'],
 ['의무와 필요','have to|has to|had to'],
 ['도움 제안','do you want me to|would you like me to|want me to|제가 할까요'],
 ['일반동사 의문문','do you|does she|did you|do 의문문|did 의문문'],
 ['일반동사 부정문',"don't|doesn't|didn't|do not|does not|did not|do 부정문"],
 ['과거완료진행','had been ing|had been doing|과거완료진행형'],
 ['진행 수동태','be being pp|is being pp|was being pp'],
 ['완료 수동태','have been pp|has been pp|had been pp|현재완료 수동태|과거완료 수동태'],
 ['과거에 대한 가정','would have|would have pp'],
 ['과거의 가능성','could have|might have|may have'],
 ['미래완료','will have|will have pp'],
 ['이미 지난 일에 대한 아쉬움','I wish|I wish I had|wish had|wish 과거완료'],
 ['과거에 대한 후회','should have|should have pp|should have p.p.'],
 ['사역동사 make','make|make me|makes me|made me|make 목적어 동사원형'],
 ['목적어의 상태 설명','목적격 보어|목적어 형용사|find 목적어 형용사'],
 ['가목적어 it','find it|found it|가목적어'],
 ['정도와 결과','so … that|so 형용사 that|so 부사 that'],
 ['목적을 나타내는 so that','so that'],
 ['한계를 나타내는 표현','too … to|too to|too 형용사 to|too … for … to'],
 ['예전의 습관과 상태','used to'],
 ['익숙해지는 과정','get used to|be used to|getting used to'],
 ['과거의 계획','was going to|were going to'],
 ['조심스럽게 부탁하기',"I'd appreciate it|I would appreciate it|appreciate it if"],
 ['함께 변하는 두 요소','the more|the more the more|the more the less|the 비교급 the 비교급'],
 ['두 가지를 잇는 접속사','neither nor|either or|neither ... nor|either ... or|상관접속사'],
 ['둘 중 하나 또는 둘 다 아님','either of|neither of'],
 ['부분 부정','not necessarily|not always|not all'],
 ['only로 시작하는 도치','only after|only 도치'],
 ['도치','not until|부정어 도치'],
 ['부정사','to 부정사'],
].flatMap(([name,aliases])=>aliases.split('|').map(alias=>[searchKey(alias),name] as const)))
const searchable=grammar.map(row=>({row,key:searchKey(row.join(' '))}))
export function searchGrammar(query:string){
 const term=searchKey(query)
 if(!term)return grammar
 const pattern=measureModifier(term)?'복합 형용사':patterns.get(term)
 const topics=new Set(wordTopics.filter(link=>searchKey(link.en)===term).map(link=>link.topic))
 const singleWord=/^[a-z]+$/.test(term)&&topics.size?new RegExp('\\b'+term+'\\b','i'):undefined
 const matches:GrammarEntry[]=[],others:GrammarEntry[]=[]
 for(const {row,key} of searchable){
   if(row[0]===pattern||searchKey(row[0])===term)matches.unshift(row)
   else if(topics.has(row[0]))matches.push(row)
   else if(singleWord?singleWord.test(row.join(' ')):key.includes(term))others.push(row)
 }
 return [...matches,...others]
}
