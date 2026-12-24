// Picture descriptions can differ in meaning from the model sentence.
// Only the open-ended picture task accepts these alternatives.
export type Description=[english:string,korean:string]
function scene(label:string,concepts:string,descriptions:Description[]){
 return {label,concepts:concepts.split('|').map(v=>v.split('/')),descriptions,examples:descriptions.map(([en])=>en)}
}
export const scenes={
 hatching:scene('깨진 알 껍데기 위로 노란 병아리가 모습을 드러내는 장면','chick/chicken|hatching/egg/eggshell',[
   ["A chick is coming out of an egg.","병아리가 알에서 나오고 있어요."],
   ["The egg is hatching.","알이 부화하고 있어요."],
   ["A yellow chick is in an eggshell.","노란 병아리가 알 껍데기 안에 있어요."],
   ["I see a baby chicken.","병아리 한 마리가 보여요."],
   ["The chick is breaking out of its shell.","병아리가 껍데기를 깨고 나오고 있어요."],
   ["A chick has just hatched.","병아리 한 마리가 방금 알에서 깨어났어요."]
 ]),
 jumper:scene('갈색 사슴이 두 앞다리를 뻗어 나무 울타리를 뛰어넘는 순간','deer|leaps/jumps/jumping/leaping|fence',[
   ["The deer is jumping over a wooden fence.","사슴이 나무 울타리를 뛰어넘고 있어요."],
   ["A deer is in the air.","사슴 한 마리가 공중에 떠 있어요."],
   ["I see a deer jumping over a fence.","사슴이 울타리를 뛰어넘는 모습이 보여요."],
   ["The deer jumps over the fence.","사슴이 울타리를 뛰어넘어요."],
   ["A brown deer is leaping over a fence.","갈색 사슴이 울타리를 훌쩍 뛰어넘고 있어요."]
 ]),
 penguin:scene('바다 한가운데 작은 빙산 위에 펭귄 한 마리가 서 있는 모습','penguin|iceberg/ice',[
   ["A penguin is on an iceberg.","펭귄 한 마리가 빙산 위에 있어요."],
   ["I see a penguin on the ice.","얼음 위에 펭귄 한 마리가 보여요."],
   ["The penguin is standing on a piece of ice.","펭귄이 얼음 조각 위에 서 있어요."],
   ["There's a penguin on an iceberg.","빙산 위에 펭귄이 한 마리 있어요."],
   ["A penguin is standing on the ice.","펭귄 한 마리가 얼음 위에 서 있어요."]
 ]),
 caterpillar:scene('초록색 애벌레가 큰 잎 위에서 잎맥을 따라 움직이는 모습','caterpillar|crawls/crawling/moving|leaf',[
   ["A caterpillar is crawling on a leaf.","애벌레가 잎 위를 기어가고 있어요."],
   ["There is a green caterpillar on a leaf.","잎 위에 초록색 애벌레가 한 마리 있어요."],
   ["The caterpillar is moving along the leaf.","애벌레가 잎을 따라 움직이고 있어요."],
   ["I see a caterpillar.","애벌레 한 마리가 보여요."],
   ["A caterpillar is on a leaf.","애벌레가 잎 위에 있어요."]
 ]),
 seaotter:scene('조개껍데기를 가슴에 안고 등을 물에 댄 채 떠 있는 수달','otter/sea otter|floating/floats|back/water/sea',[
   ["A sea otter is floating on its back.","해달 한 마리가 등을 대고 물에 떠 있어요."],
   ["An otter is holding a shell.","수달이 조개껍데기를 들고 있어요."],
   ["An otter is floating in the water.","수달 한 마리가 물에 떠 있어요."],
   ["The otter is on its back.","수달이 등을 대고 누워 있어요."],
   ["I see an otter in the water.","물속에 수달 한 마리가 보여요."],
   ["An otter floats in the sea.","수달 한 마리가 바다에 떠 있어요."]
 ]),
 lava:scene('어두운 연기를 내뿜는 화산에서 붉은 용암이 분출해 흘러내리는 장면','volcano/lava|erupting/erupts/flowing/eruption',[
   ["I see an erupting volcano.","분화하는 화산이 보여요."],
   ["Lava is flowing down a volcano.","용암이 화산을 따라 흘러내리고 있어요."],
   ["The volcano erupts.","화산이 분화해요."],
   ["Smoke is rising from a volcano.","화산에서 연기가 피어오르고 있어요."],
   ["There is lava coming out of the volcano.","화산에서 용암이 나오고 있어요."],
   ["A volcano is spewing lava.","화산이 용암을 뿜어내고 있어요."]
 ]),
 surf:scene('바위에 부딪히며 흰 거품을 일으키는 커다란 파도','waves/wave|crashing/breaking/hitting/crash',[
   ["A big wave is crashing against the rocks.","큰 파도가 바위에 부딪혀 부서지고 있어요."],
   ["The waves are hitting the rocks.","파도가 바위를 때리고 있어요."],
   ["A wave is breaking.","파도 하나가 부서지고 있어요."],
   ["I see a large wave.","커다란 파도가 보여요."],
   ["Waves crash against the rocks.","파도가 바위에 부딪혀 부서져요."],
   ["There are waves in the ocean.","바다에 파도가 일고 있어요."],
   ["The sea is rough.","바다가 거칠어요."]
 ]),
 bolt:scene('폭풍우 속에서 번개가 뾰족한 탑 꼭대기에 내리치는 순간','lightning/bolt|tower|strikes/hits/striking/hitting/struck',[
   ["Lightning is striking a tower.","번개가 탑에 내리치고 있어요."],
   ["The tower is struck by lightning.","탑이 벼락을 맞아요."],
   ["A bolt of lightning strikes a tower.","한 줄기 번개가 탑에 내리쳐요."],
   ["I see lightning above a tower.","탑 위로 번개가 보여요."],
   ["Lightning is hitting the tower.","번개가 탑에 내리치고 있어요."],
   ["There is a thunderstorm.","천둥 번개를 동반한 폭풍이 일고 있어요."]
 ]),
 solarroof:scene('집 지붕을 덮은 푸른 태양광 패널 세 장과 밝은 해','solar panels/panels|roof/rooftop',[
   ["There are solar panels on the roof.","지붕에 태양광 패널들이 있어요."],
   ["I see three solar panels.","태양광 패널 세 장이 보여요."],
   ["The house has solar panels on its roof.","그 집 지붕에는 태양광 패널들이 있어요."],
   ["Solar panels are on the roof.","태양광 패널들이 지붕 위에 있어요."],
   ["There are three solar panels on the roof.","지붕에 태양광 패널 세 장이 있어요."],
   ["The sun is shining on the solar panels.","태양광 패널 위로 햇빛이 비치고 있어요."]
 ]),
 orbit:scene('우주에서 인공위성이 점선 궤도를 따라 푸른 지구 주위를 도는 장면','satellite|orbiting/orbits/around/orbit|earth/planet',[
   ["I see a satellite in space.","우주에 인공위성 하나가 보여요."],
   ["The satellite is orbiting Earth.","인공위성이 지구 주위를 돌고 있어요."],
   ["A satellite orbits the Earth.","인공위성 하나가 지구 주위를 돌아요."],
   ["There is a satellite above the Earth.","지구 위에 인공위성이 하나 있어요."],
   ["A satellite is flying around the planet.","인공위성이 행성 주위를 돌며 날고 있어요."],
   ["A satellite is going around the Earth.","인공위성 하나가 지구 주위를 돌고 있어요."]
 ]),
 heli:scene('착륙장 위 한곳에 떠 있는 노란 헬리콥터와 돌아가는 회전날개','helicopter/chopper|hovering/flying/hovers/in the air',[
   ["A helicopter is hovering above a helipad.","헬리콥터 한 대가 착륙장 위에 떠 있어요."],
   ["A yellow helicopter is flying.","노란 헬리콥터가 날고 있어요."],
   ["I see a helicopter in the air.","공중에 헬리콥터 한 대가 보여요."],
   ["There is a helicopter above the city.","도시 위에 헬리콥터 한 대가 있어요."],
   ["The helicopter is in the air.","헬리콥터가 공중에 떠 있어요."],
   ["A helicopter is flying.","헬리콥터 한 대가 날고 있어요."]
 ]),
 dockship:scene('파란 물살을 가르며 오른쪽 나무 부두에 다가가는 배','ship/boat/ferry|dock/docking/pier/harbor/port',[
   ["A boat is approaching the dock.","배 한 척이 부두로 다가가고 있어요."],
   ["The boat is docking.","배가 부두에 접안하고 있어요."],
   ["The ship is next to a pier.","배가 부두 옆에 있어요."],
   ["A ship is in the harbor.","항구에 배 한 척이 있어요."],
   ["A ferry is coming into port.","여객선 한 척이 항구로 들어오고 있어요."],
   ["There is a ship by the dock.","부두 옆에 배가 한 척 있어요."],
   ["A boat is pulling up to the pier.","배 한 척이 선착장에 다가가고 있어요."]
 ]),
 passes:scene('나란히 놓여 있는 푸른색 여권과 비행기 그림이 있는 탑승권','passport|boarding pass/ticket/plane ticket',[
   ["I see a passport and a boarding pass.","여권과 탑승권이 보여요."],
   ["A boarding pass is next to a passport.","여권 옆에 탑승권이 있어요."],
   ["There's a passport and a plane ticket.","여권과 비행기 표가 있어요."],
   ["There is a ticket beside a passport.","여권 옆에 표 한 장이 있어요."],
   ["The passport is beside the ticket.","여권이 표 옆에 있어요."],
   ["A blue passport is next to a boarding pass.","탑승권 옆에 파란색 여권이 있어요."]
 ]),
 cyclehelm:scene('자전거 핸들에 끈으로 매달려 있는 주황색 헬멧','helmet|handlebars/bike/bicycle',[
   ["A helmet is hanging on a bicycle.","자전거에 헬멧이 걸려 있어요."],
   ["There's a helmet on the handlebars.","핸들에 헬멧이 있어요."],
   ["I see a bike and a helmet.","자전거와 헬멧이 보여요."],
   ["A bike helmet is hanging from the handlebars.","자전거 헬멧이 핸들에 매달려 있어요."],
   ["The helmet is hanging on the bike.","헬멧이 자전거에 걸려 있어요."],
   ["A helmet is on a bike.","자전거에 헬멧 하나가 있어요."]
 ]),
 baggage:scene('공항 수하물 벨트 위 주황색 여행 가방 한 개','suitcase/bag/luggage/baggage|belt/carousel/conveyor',[
   ["There is a bag on the conveyor belt.","컨베이어 벨트에 가방 하나가 있어요."],
   ["A suitcase is on a baggage carousel.","여행 가방이 수하물 벨트 위에 있어요."],
   ["An orange suitcase is on the belt.","주황색 여행 가방이 벨트 위에 있어요."],
   ["I see luggage on a conveyor belt.","컨베이어 벨트에 짐이 보여요."],
   ["The bag is on the belt.","가방이 벨트 위에 있어요."],
   ["A suitcase is moving along the conveyor belt.","여행 가방이 컨베이어 벨트를 따라 이동하고 있어요."],
   ["There's a suitcase at the airport.","공항에 여행 가방이 하나 있어요."]
 ]),
 spill:scene('가득 찬 유리잔 양쪽에서 물이 탁자 위로 넘치는 모습','glass/cup|overflowing/spilling/spills/overflows',[
   ["The glass is full of water.","유리잔에 물이 가득해요."],
   ["Water is spilling over the edge of the glass.","잔 가장자리로 물이 넘쳐흐르고 있어요."],
   ["Water is spilling out of the glass.","유리잔에서 물이 쏟아지고 있어요."],
   ["The cup is overflowing.","컵에서 물이 넘치고 있어요."],
   ["The water is overflowing.","물이 넘치고 있어요."],
   ["Water is flowing over the rim.","물이 가장자리 너머로 흘러넘치고 있어요."]
 ]),
 flame:scene('어두운 곳에서 노란 양초의 불꽃이 한쪽으로 일렁이는 모습','candle/flame|flickering/burning/lit/flickers',[
   ["A candle is burning.","양초 하나가 타고 있어요."],
   ["The candle is lit.","양초에 불이 켜져 있어요."],
   ["The flame flickers.","불꽃이 일렁여요."],
   ["I see a burning candle.","불이 붙은 양초가 보여요."],
   ["The candle is burning.","양초가 타고 있어요."],
   ["A candle is flickering.","촛불 하나가 일렁이고 있어요."]
 ]),
 weighbox:scene('테이프를 붙인 갈색 소포 하나가 전자저울 위에 놓인 모습','parcel/package/box|scale/scales',[
   ["There is a box on the scale.","저울 위에 상자가 하나 있어요."],
   ["The package is on a scale.","소포가 저울 위에 있어요."],
   ["A box is on the scale.","상자 하나가 저울 위에 있어요."],
   ["I see a parcel on a scale.","저울 위에 놓인 소포가 보여요."],
   ["The box is being weighed.","상자의 무게를 재고 있어요."],
   ["Someone is weighing a package.","누군가 소포의 무게를 재고 있어요."]
 ]),
 tapleak:scene('은색 수도꼭지에서 물방울이 세면대로 떨어지는 모습','faucet/tap|leaking/dripping/leaks/drips/leaky/leak',[
   ["Water is dripping from the faucet.","수도꼭지에서 물이 똑똑 떨어져요."],
   ["The tap is leaking.","수도꼭지에서 물이 새고 있어요."],
   ["I see a leaky faucet.","물이 새는 수도꼭지가 보여요."],
   ["Water is leaking from the tap.","수도꼭지에서 물이 새고 있어요."],
   ["The tap is dripping.","수도꼭지에서 물이 똑똑 떨어지고 있어요."],
   ["The faucet leaks.","수도꼭지에서 물이 새요."],
   ["The faucet drips.","수도꼭지에서 물이 똑똑 떨어져요."]
 ]),
 damage:scene('스마트폰 화면 한쪽에서 여러 방향으로 뻗은 금','screen/phone/smartphone|cracked/broken/damaged/crack/cracks',[
   ["The phone screen is cracked.","휴대폰 화면에 금이 가 있어요."],
   ["The phone has a cracked screen.","휴대폰의 화면이 갈라져 있어요."],
   ["I see a broken phone.","망가진 휴대폰이 보여요."],
   ["There are cracks in the screen.","화면에 여러 군데 금이 가 있어요."],
   ["The smartphone screen is broken.","스마트폰 화면이 깨져 있어요."],
   ["The screen is broken.","화면이 깨져 있어요."],
   ["There is a crack in the phone screen.","휴대폰 화면에 금이 하나 가 있어요."]
 ]),
 seaturtle:scene('물방울 사이에서 지느러미를 뻗어 헤엄치는 바다거북','turtle/sea turtle|swimming/swims|water/ocean/sea/underwater',[
   ["A sea turtle is swimming.","바다거북이 헤엄치고 있어요."],
   ["The turtle is swimming underwater.","거북이가 물속에서 헤엄치고 있어요."],
   ["I see a sea turtle.","바다거북 한 마리가 보여요."],
   ["There's a turtle in the water.","물속에 거북이가 한 마리 있어요."],
   ["A turtle is swimming in the ocean.","거북이가 바다에서 헤엄치고 있어요."],
   ["The turtle is under the water.","거북이가 물속에 있어요."],
   ["I see a turtle swimming.","헤엄치는 거북이가 보여요."]
 ]),
 crab:scene('조개껍데기 두 개 사이에 있는 빨간 게','crab|between/in the middle of|shells/seashells',[
   ["A red crab is between two shells.","빨간 게 한 마리가 조개껍데기 두 개 사이에 있어요."],
   ["There is a crab between two seashells.","조개껍데기 두 개 사이에 게가 한 마리 있어요."],
   ["The crab is between two shells.","게가 조개껍데기 두 개 사이에 있어요."],
   ["I see a crab on the beach.","해변에 게 한 마리가 보여요."],
   ["There are two shells and a crab.","조개껍데기 두 개와 게 한 마리가 있어요."],
   ["I see a crab and two shells.","게 한 마리와 조개껍데기 두 개가 보여요."],
   ["The crab is on the sand.","게가 모래 위에 있어요."]
 ]),
 rivertent:scene('산과 나무가 보이는 강가의 주황색 텐트','tent|river/stream|beside/by/next to/near',[
   ["The tent is by the river.","텐트가 강가에 있어요."],
   ["There's a tent near the river.","강 근처에 텐트가 있어요."],
   ["An orange tent is beside the river.","주황색 텐트가 강 옆에 있어요."],
   ["I see a tent next to a river.","강 옆에 텐트 하나가 보여요."],
   ["A tent is beside a river.","텐트 하나가 강 옆에 있어요."],
   ["There is a tent next to the river.","강 옆에 텐트가 하나 있어요."],
   ["The tent is next to the river.","텐트가 강 바로 옆에 있어요."]
 ]),
 ringbell:scene('한쪽으로 기울어 울리는 커다란 금빛 종','bell|ringing/rings/swinging',[
   ["A big bell is ringing.","커다란 종이 울리고 있어요."],
   ["The bell is swinging.","종이 앞뒤로 흔들리고 있어요."],
   ["I see a ringing bell.","울리고 있는 종이 보여요."],
   ["The golden bell is ringing.","황금빛 종이 울리고 있어요."],
   ["I see a gold bell.","금색 종이 보여요."],
   ["There is a yellow bell.","노란 종이 하나 있어요."]
 ]),
 rocket:scene('아래로 불꽃과 연기를 뿜으며 하늘로 솟아오르는 로켓','rocket/spaceship|rising/going up/flying/taking off/launching|sky/space',[
   ["A rocket is taking off.","로켓이 이륙하고 있어요."],
   ["A rocket is flying into the sky.","로켓이 하늘로 날아가고 있어요."],
   ["The rocket is flying up.","로켓이 위로 날아오르고 있어요."],
   ["The rocket is launching.","로켓이 발사되고 있어요."],
   ["I see a rocket in the sky.","하늘에 로켓이 보여요."],
   ["The rocket is flying into space.","로켓이 우주로 날아가고 있어요."],
   ["A rocket is rising.","로켓 하나가 솟아오르고 있어요."]
 ]),
 baby:scene('두 눈을 감고 입을 크게 벌리며 웃고 있는 아기','baby/child|laughing/smiling/happy/laughs',[
   ["The baby is smiling.","아기가 미소 짓고 있어요."],
   ["I see a happy baby.","행복해 보이는 아기가 보여요."],
   ["The baby looks happy.","아기가 행복해 보여요."],
   ["A baby is smiling.","아기 한 명이 미소 짓고 있어요."],
   ["It's a laughing baby.","웃고 있는 아기예요."],
   ["The baby is laughing with its eyes closed.","아기가 눈을 감고 웃고 있어요."],
   ["I see a baby laughing.","웃고 있는 아기가 보여요."]
 ]),
 autumn:scene('빨갛고 노란 나뭇잎이 가지에서 땅으로 떨어지는 모습','leaves/leaf|falling/fall/dropping|tree/branch/autumn',[
   ["Leaves are falling from a tree.","나무에서 잎들이 떨어지고 있어요."],
   ["The leaves are falling from the tree.","그 나무에서 나뭇잎들이 떨어지고 있어요."],
   ["Red and yellow leaves are falling.","빨갛고 노란 나뭇잎들이 떨어지고 있어요."],
   ["I see falling leaves.","떨어지는 나뭇잎들이 보여요."],
   ["The leaves are falling to the ground.","나뭇잎들이 땅으로 떨어지고 있어요."],
   ["There are leaves on the ground.","땅에 나뭇잎들이 있어요."]
 ]),
 melting:scene('햇빛 아래 녹아 물웅덩이가 생긴 눈사람','snowman|melting/melts|sun/sunshine/sunlight',[
   ["The snowman is melting in the sun.","눈사람이 햇볕에 녹고 있어요."],
   ["A snowman is melting in the sunshine.","눈사람 하나가 햇빛을 받아 녹고 있어요."],
   ["The sun is melting the snowman.","햇볕이 눈사람을 녹이고 있어요."],
   ["I see a melting snowman.","녹고 있는 눈사람이 보여요."],
   ["There is a snowman in the sun.","햇볕 아래 눈사람이 있어요."],
   ["The snowman is starting to melt.","눈사람이 녹기 시작하고 있어요."]
 ]),
 boilpot:scene('주황빛 수프에 기포가 올라오는 빨간 냄비와 수증기','soup/stew|boiling/bubbling/hot|pot',[
   ["Soup is boiling in a pot.","냄비에서 수프가 끓고 있어요."],
   ["The soup is boiling in a red pot.","빨간 냄비에서 수프가 끓고 있어요."],
   ["I see a pot of soup.","수프가 든 냄비가 보여요."],
   ["There's hot soup in the pot.","냄비에 뜨거운 수프가 있어요."],
   ["The soup is bubbling.","수프가 보글보글 끓고 있어요."],
   ["A pot of soup is boiling.","수프 한 냄비가 끓고 있어요."],
   ["The pot is on the stove.","냄비가 가스레인지 위에 있어요."]
 ]),
 charging:scene('충전선으로 콘센트에 연결된 스마트폰과 배터리 표시','phone/smartphone/cell phone|charging/plugged in',[
   ["A phone is charging.","휴대폰 한 대가 충전되고 있어요."],
   ["The cell phone is charging.","휴대 전화가 충전되고 있어요."],
   ["The smartphone is charging.","스마트폰이 충전되고 있어요."],
   ["The phone is plugged in.","휴대폰이 전원에 연결돼 있어요."],
   ["A smartphone is plugged in.","스마트폰 한 대가 전원에 연결돼 있어요."],
   ["I see a phone and a charger.","휴대폰과 충전기가 보여요."],
   ["Someone is charging a phone.","누군가 휴대폰을 충전하고 있어요."]
 ]),
 ladder:scene('창문 옆 벽에 비스듬히 기댄 나무 사다리','ladder|wall/window|against/leaning/beside/next to',[
   ["The ladder is against the wall.","사다리가 벽에 기대어 있어요."],
   ["The ladder is leaning against the wall.","사다리가 벽에 비스듬히 기대어 있어요."],
   ["There's a ladder against a wall.","벽에 기대 놓은 사다리가 있어요."],
   ["A ladder is next to the window.","사다리 하나가 창문 옆에 있어요."],
   ["The ladder is by the window.","사다리가 창가에 있어요."],
   ["I see a wooden ladder.","나무 사다리가 보여요."],
   ["There is a ladder next to the window.","창문 바로 옆에 사다리가 있어요."]
 ]),
 berries:scene('딸기가 담긴 바구니와 옆에 놓인 딸기 한 알','strawberries/berries/strawberry|basket',[
   ["The strawberries are in a basket.","딸기들이 바구니에 담겨 있어요."],
   ["I see a basket of strawberries.","딸기 한 바구니가 보여요."],
   ["There are some strawberries in a basket.","바구니 안에 딸기가 몇 알 있어요."],
   ["The basket is full of strawberries.","바구니에 딸기가 가득해요."],
   ["A strawberry is next to the basket.","바구니 옆에 딸기가 한 알 있어요."],
   ["There are strawberries in a basket.","바구니 안에 딸기가 있어요."],
   ["Some strawberries are in the basket.","딸기 몇 알이 바구니에 들어 있어요."]
 ]),
 tableball:scene('둥근 탁자 아래에 놓인 공','ball|under/beneath/underneath|table',[
   ["The ball is under the table.","공이 탁자 아래에 있어요."],
   ["A ball is underneath a table.","공 하나가 탁자 밑에 있어요."],
   ["I see a ball under the table.","탁자 아래에 공이 보여요."],
   ["There is a ball under a table.","탁자 밑에 공이 하나 있어요."]
 ]),
 stars:scene('짙은 밤하늘에 밝게 빛나는 별 다섯 개','five/5|stars|sky/night',[
   ["I see five stars.","별 다섯 개가 보여요."],
   ["There are five stars.","별이 다섯 개 있어요."],
   ["I see five stars in the sky.","하늘에 별 다섯 개가 보여요."],
   ["Five stars are shining in the sky.","하늘에서 별 다섯 개가 빛나고 있어요."]
 ]),
 kitten:scene('침대 위 이불에 엎드려 잠든 고양이','cat/kitten|on|bed',[
   ["A cat is sleeping on the bed.","고양이 한 마리가 침대 위에서 자고 있어요."],
   ["There's a cat on the bed.","침대 위에 고양이가 한 마리 있어요."],
   ["The kitten is on the bed.","아기 고양이가 침대 위에 있어요."],
   ["The cat is asleep.","고양이가 잠들어 있어요."]
 ]),
 ducklings:scene('물 위에 떠서 헤엄치는 오리 두 마리','two/2|ducks/ducklings|water/pond/lake/swimming',[
   ["Two ducks are swimming.","오리 두 마리가 헤엄치고 있어요."],
   ["I see two ducks.","오리 두 마리가 보여요."],
   ["Two ducks are on the water.","물 위에 오리 두 마리가 있어요."],
   ["Two ducklings are swimming in the pond.","새끼 오리 두 마리가 연못에서 헤엄치고 있어요."]
 ]),
 deskbook:scene('나무 책상 위에 놓인 초록색 책 한 권','green|book|desk/table',[
   ["The green book is on the desk.","초록색 책이 책상 위에 있어요."],
   ["A book is on the desk.","책 한 권이 책상 위에 있어요."],
   ["There's a green book on the table.","탁자 위에 초록색 책이 한 권 있어요."],
   ["I see a green book.","초록색 책이 보여요."]
 ]),
 boxcup:scene('열린 상자 안에 들어 있는 컵','cup/mug|in/inside|box',[
   ["A cup is in a box.","컵 하나가 상자 안에 있어요."],
   ["There is a mug in the box.","상자 안에 머그잔이 있어요."],
   ["The mug is inside the box.","머그잔이 상자 속에 있어요."],
   ["I see a cup in the box.","상자 안에 컵이 보여요."]
 ]),
 eggs:scene('파란 접시에 담긴 흰 달걀 두 개','two/2|white|eggs',[
   ["I see two white eggs.","흰 달걀 두 개가 보여요."],
   ["There are two eggs on a plate.","접시 위에 달걀이 두 개 있어요."],
   ["Two eggs are on a blue plate.","파란 접시 위에 달걀 두 개가 있어요."],
   ["I see two eggs.","달걀 두 개가 보여요."]
 ]),
 redcar:scene('도로 위에 있는 빨간 자동차 한 대','car/automobile|red',[
   ["It's a red car.","빨간 차예요."],
   ["I see a red car.","빨간 차 한 대가 보여요."],
   ["There is a red car.","빨간 차가 한 대 있어요."],
   ["This is a red car.","이건 빨간 차예요."]
 ]),
 train:scene('연기를 내며 철길을 달리는 기차','train/locomotive',[
   ["It's a train.","기차예요."],
   ["There is a train.","기차가 한 대 있어요."],
   ["I see a steam train.","증기 기관차가 보여요."],
   ["A train is moving.","기차가 움직이고 있어요."]
 ]),
 cottage:scene('잔디밭에 서 있는 빨간 지붕의 집 한 채','house/home/cottage',[
   ["It's a house.","집이에요."],
   ["There is a house.","집이 한 채 있어요."],
   ["I see a small house.","작은 집이 보여요."],
   ["The house has a red roof.","그 집은 지붕이 빨간색이에요."]
 ]),
 airplane:scene('구름 사이를 날아가는 비행기 한 대','plane/airplane|sky/clouds/air',[
   ["The plane is flying.","비행기가 날고 있어요."],
   ["A plane is flying in the sky.","비행기 한 대가 하늘을 날고 있어요."],
   ["I see an airplane.","비행기가 한 대 보여요."],
   ["The airplane is in the sky.","비행기가 하늘에 있어요."]
 ]),
 rabbit:scene('풀밭에 앉아 있는 흰 토끼 한 마리','rabbit/bunny|white',[
   ["It's a white rabbit.","흰 토끼예요."],
   ["I see a white bunny.","하얀 토끼가 보여요."],
   ["There is a white rabbit.","흰 토끼가 한 마리 있어요."],
   ["A white rabbit is sitting on the grass.","하얀 토끼 한 마리가 풀밭에 앉아 있어요."]
 ]),
 birds:scene('나뭇가지에 마주 보고 앉은 새 두 마리','two/2|birds',[
   ["There are two birds.","새가 두 마리 있어요."],
   ["Two birds are on a branch.","새 두 마리가 나뭇가지 위에 있어요."],
   ["I see two birds on a branch.","나뭇가지 위에 새 두 마리가 보여요."],
   ["The birds are sitting on a branch.","새들이 나뭇가지에 앉아 있어요."]
 ]),
 balloons:scene('끈을 묶어 놓은 분홍색 풍선 세 개','balloons|pink',[
   ["I see three pink balloons.","분홍색 풍선 세 개가 보여요."],
   ["There are three balloons.","풍선이 세 개 있어요."],
   ["There are three pink balloons.","분홍색 풍선이 세 개 있어요."],
   ["I see pink balloons.","분홍색 풍선들이 보여요."]
 ]),
 pencil:scene('끝을 깎은 노란색 연필 한 자루','pencil',[
   ["I see a pencil.","연필 한 자루가 보여요."],
   ["The pencil is yellow.","연필이 노란색이에요."],
   ["It's a yellow pencil.","노란 연필이에요."],
   ["There is a pencil.","연필 한 자루가 있어요."]
 ]),
 yellowflower:scene('커다란 노란색 꽃 한 송이','flower/sunflower|yellow',[
   ["I see a yellow flower.","노란 꽃 한 송이가 보여요."],
   ["This is a yellow flower.","이건 노란 꽃이에요."],
   ["It's a sunflower.","해바라기예요."],
   ["The sunflower is yellow.","해바라기가 노란색이에요."]
 ]),
 cap:scene('챙이 달린 파란색 모자 한 개','hat/cap|blue',[
   ["It's a blue hat.","파란 모자예요."],
   ["I see a blue cap.","파란색 모자가 보여요."],
   ["There is a blue hat.","파란 모자가 하나 있어요."],
   ["The baseball cap is blue.","야구 모자가 파란색이에요."]
 ]),
 branch:scene('나무의 가지 사이에 앉아 있는 파랑새 한 마리','bird/bluebird|in/on|tree/branch',[
   ["A bird is in a tree.","나무에 새 한 마리가 있어요."],
   ["A bird is sitting on a branch.","새 한 마리가 나뭇가지에 앉아 있어요."],
   ["The bird is on a branch.","새가 나뭇가지 위에 있어요."],
   ["There's a bird in the tree.","나무에 새가 한 마리 있어요."]
 ]),
 crayons:scene('빨강, 노랑, 파랑 크레용 세 개','three/3|crayons',[
   ["There are three crayons.","크레용이 세 자루 있어요."],
   ["These are three crayons.","이건 크레용 세 자루예요."],
   ["The crayons are red, yellow and blue.","크레용은 빨간색, 노란색, 파란색이에요."]
 ]),
 coffee:scene('따뜻한 커피 한 잔에서 김이 오르는 모습','coffee|cup/mug',[
   ["It's a cup of coffee.","커피 한 잔이에요."],
   ["There's a cup of coffee.","커피가 한 잔 있어요."],
   ["The coffee is hot.","커피가 뜨거워요."],
   ["I see a cup of coffee.","커피 한 잔이 보여요."]
 ]),
 tennis:scene('코트 위의 테니스 라켓과 공','tennis|racket/racquet/ball',[
   ["I see a tennis racket.","테니스 라켓이 보여요."],
   ["There is a tennis ball.","테니스공이 하나 있어요."],
   ["It's a tennis racket.","테니스 라켓이에요."],
   ["There's a racket and a ball.","라켓과 공이 있어요."]
 ]),
 rain:scene('구름 아래로 빗방울이 떨어지는 풍경','rain/raining/rainy',[
   ["It's rainy.","비가 오는 날씨예요."],
   ["The rain is falling.","비가 내리고 있어요."],
   ["It's raining outside.","밖에 비가 오고 있어요."]
 ]),
 sun:scene('언덕 위로 햇살이 내리쬐는 맑은 하늘','sun/sunny|shining/shines/bright/sunny',[
   ["It's sunny.","날씨가 맑아요."],
   ["The sun is bright.","해가 밝아요."],
   ["It's a sunny day.","화창한 날이에요."]
 ]),
 bag:scene('의자 옆에 놓인 파란색 배낭','blue|bag/backpack',[
   ["The bag is blue.","가방이 파란색이에요."],
   ["It's a blue backpack.","파란 배낭이에요."],
   ["I see a blue bag.","파란 가방이 보여요."],
   ["The backpack is blue.","배낭이 파란색이에요."]
 ]),
 apples:scene('나란히 놓인 빨간 사과 두 개','two/2|apples',[
   ["I see two apples.","사과 두 개가 보여요."],
   ["There are two red apples.","빨간 사과가 두 개 있어요."],
   ["These are two apples.","이건 사과 두 개예요."]
 ]),
 snow:scene('집 앞마당에 눈송이가 내리는 모습','snow/snowing/snowy',[
   ["It's snowy.","눈이 오는 날씨예요."],
   ["Snow is falling.","눈이 내리고 있어요."],
   ["It's snowing outside.","밖에 눈이 오고 있어요."]
 ]),
 windy:scene('나뭇잎이 날리고 깃발이 휘날리는 언덕','wind/windy|blowing/windy',[
   ["It's a windy day.","바람이 부는 날이에요."],
   ["The wind is blowing.","바람이 불고 있어요."],
   ["It's very windy.","바람이 아주 많이 불어요."]
 ]),
 sunset:scene('바닷가 수평선 아래로 지는 해와 붉은 노을','sun/sunset|setting/sets/sunset',[
   ["It's a sunset.","해 질 녘이에요."],
   ["I see a sunset.","해가 지는 모습이 보여요."],
   ["The sun is going down.","해가 지고 있어요."]
 ]),
 moon:scene('별이 보이는 밤하늘에 환하게 뜬 보름달','moon|bright/full/shining',[
   ["The moon is shining.","달이 빛나고 있어요."],
   ["It's a full moon.","보름달이에요."],
   ["The moon is full.","달이 둥글게 꽉 찼어요."]
 ]),
 puppy:scene('쿠션 위에서 눈을 감고 잠든 강아지','dog/puppy|asleep/sleeping/sleeps',[
   ["The dog is asleep.","개가 잠들어 있어요."],
   ["A dog is sleeping.","개 한 마리가 자고 있어요."],
   ["The puppy is sleeping.","강아지가 자고 있어요."],
   ["The puppy is asleep.","강아지가 잠들어 있어요."]
 ]),
 butterfly:scene('들꽃 위를 날아다니는 나비 한 마리','butterfly|flying/flies',[
   ["A butterfly is flying.","나비 한 마리가 날고 있어요."],
   ["The butterfly flies.","나비가 날아요."],
   ["I see a butterfly.","나비 한 마리가 보여요."]
 ]),
 toast:scene('작은 버터 조각이 올라간 노릇한 토스트','toast/bread|butter/buttered',[
   ["This is toast.","이건 토스트예요."],
   ["It's a slice of toast.","토스트 한 조각이에요."],
   ["It's buttered toast.","버터를 바른 토스트예요."],
   ["There is butter on the toast.","토스트 위에 버터가 있어요."]
 ]),
 kite:scene('하늘 높이 떠 있는 빨간색 마름모꼴 연','kite|red/flying/flies',[
   ["It's a red kite.","빨간 연이에요."],
   ["A red kite is flying.","빨간 연 하나가 날고 있어요."],
   ["I see a red kite.","빨간 연이 보여요."],
   ["The kite is flying.","연이 날고 있어요."]
 ]),
 books:scene('책상에 포개 놓은 책 세 권','three/3|books',[
   ["There are three books.","책이 세 권 있어요."],
   ["These are three books.","이건 책 세 권이에요."],
   ["I can see three books.","책 세 권이 보여요."]
 ]),
 banana:scene('접시 위의 노란 바나나 한 개','banana|yellow',[
   ["The banana is yellow.","바나나가 노란색이에요."],
   ["I see a banana.","바나나 하나가 보여요."],
   ["This is a banana.","이건 바나나예요."]
 ]),
 duck:scene('물결을 일으키며 헤엄치는 오리 한 마리','duck|swimming/swims',[
   ["A duck is swimming.","오리 한 마리가 헤엄치고 있어요."],
   ["The duck swims.","오리가 헤엄쳐요."],
   ["The duck is on the water.","오리가 물 위에 있어요."]
 ]),
 bench:scene('나무 옆에 있는 빈 공원 벤치','bench|by/beside/next to/near|tree',[
   ["There's a bench next to a tree.","나무 옆에 벤치가 있어요."],
   ["A bench is beside a tree.","벤치 하나가 나무 바로 옆에 있어요."],
   ["The bench is by the tree.","벤치가 나무 옆에 있어요."]
 ]),
 bike:scene('울타리 바로 옆에 세워 놓은 빨간 자전거','bike/bicycle|red|fence',[
   ["A red bicycle is next to the fence.","빨간 자전거 한 대가 울타리 옆에 있어요."],
   ["There's a red bike by the fence.","울타리 옆에 빨간 자전거가 있어요."],
   ["The bicycle is red.","자전거가 빨간색이에요."]
 ]),
 umbrella:scene('빗속에서 펼쳐진 노란 우산','umbrella|yellow|open/opened',[
   ["The umbrella is yellow.","우산이 노란색이에요."],
   ["The yellow umbrella is open.","노란 우산이 펼쳐져 있어요."],
   ["It's a yellow umbrella.","노란 우산이에요."]
 ]),
 cat:scene('의자 아래에 앉아 있는 고양이 한 마리','cat/kitten|under/beneath/underneath|chair',[
   ["A cat is under the chair.","고양이 한 마리가 의자 아래에 있어요."],
   ["There's a cat under a chair.","의자 밑에 고양이가 한 마리 있어요."],
   ["The kitten is under the chair.","아기 고양이가 의자 밑에 있어요."]
 ]),
 mug:scene('둥근 탁자 위에 놓인 초록색 컵','cup/mug|on|table',[
   ["A mug is on the table.","머그잔 하나가 탁자 위에 있어요."],
   ["There's a cup on the table.","탁자 위에 컵이 있어요."],
   ["The green cup is on the table.","초록색 컵이 탁자 위에 있어요."]
 ]),
 ball:scene('열린 상자 안에 들어 있는 빨간 공','red|ball|in/inside|box',[
   ["The red ball is in the box.","빨간 공이 상자 안에 있어요."],
   ["There's a red ball in the box.","상자 안에 빨간 공이 있어요."],
   ["The ball is inside the box.","공이 상자 속에 있어요."]
 ]),
 fish:scene('물속에서 헤엄치는 물고기 세 마리','three/3|fish|swimming/swim',[
   ["I see three fish.","물고기 세 마리가 보여요."],
   ["There are three fish.","물고기가 세 마리 있어요."],
   ["Three fish are swimming in the water.","물고기 세 마리가 물속에서 헤엄치고 있어요."]
 ]),
 boat:scene('파란 돛을 올리고 호수에 떠 있는 배','boat/sailboat|lake/water',[
   ["A sailboat is on the lake.","돛단배 한 척이 호수에 떠 있어요."],
   ["The boat is on the water.","배가 물 위에 떠 있어요."],
   ["There is a boat on the lake.","호수에 배가 한 척 있어요."]
 ]),
 castle:scene('모래사장에 쌓은 작은 모래성','sandcastle/sand castle|beach/sand',[
   ["There's a sandcastle on the beach.","해변에 모래성이 있어요."],
   ["I see a sandcastle.","모래성 하나가 보여요."],
   ["The sandcastle is on the beach.","모래성이 해변에 있어요."]
 ]),
 clock:scene('짧은 바늘이 세 시, 긴 바늘이 열두 시를 가리키는 시계',"three/3/3:00|o'clock/clock/3:00",[
   ["It's three.","세 시예요."],
   ["It is 3:00.","3시예요."],
   ["The clock shows three o'clock.","시계가 세 시를 가리켜요."],
   ["It's three o'clock.","세 시 정각이에요."]
 ]),
 flowers:scene('꽃병에 꽂힌 분홍 튤립 세 송이','pink|flowers/tulips|vase',[
   ["There are pink flowers in the vase.","꽃병에 분홍색 꽃들이 있어요."],
   ["The flowers are pink.","꽃들이 분홍색이에요."],
   ["Three tulips are in a vase.","튤립 세 송이가 꽃병에 꽂혀 있어요."]
 ]),
 bus:scene('정류장 앞에 멈춰 있는 노란 버스','bus|at/by/stopped|stop',[
   ["A bus is at the bus stop.","버스 한 대가 정류장에 있어요."],
   ["The bus has stopped.","버스가 멈춰 섰어요."],
   ["The yellow bus is at the bus stop.","노란 버스가 정류장에 있어요."]
 ]),
 bridge:scene('강을 가로지르는 돌다리','bridge|over/across|river',[
   ["There's a bridge over the river.","강 위에 다리가 있어요."],
   ["The bridge crosses the river.","다리가 강을 가로질러 놓여 있어요."],
   ["A bridge goes across the river.","다리 하나가 강을 가로질러 이어져 있어요."]
 ])
}
export type SceneName=keyof typeof scenes
export function pictureData(name?:string){
 if(name&&Object.hasOwn(scenes,name))return scenes[name as SceneName]
}

// Restore picture prompts created with the initial six general-purpose sentences.
export function legacyScene(id:string):SceneName|undefined{
 switch(id){
  case 'base-i-like-coffee':return 'coffee'
  case 'base-i-play-tennis':return 'tennis'
  case 'base-my-bag-is-blue':return 'bag'
 }
}
