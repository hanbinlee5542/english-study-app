// Picture descriptions can differ in meaning from the model sentence.
// Only the open-ended picture task accepts these alternatives.
function scene(label:string,concepts:string,examples:string[]){
 return {label,concepts:concepts.split('|').map(v=>v.split('/')),examples}
}
export const scenes={
 hatching:scene('깨진 알 껍데기 위로 노란 병아리가 모습을 드러내는 장면','chick/chicken|hatching/egg/eggshell',["A chick is coming out of an egg.","The egg is hatching.","A yellow chick is in an eggshell.","I see a baby chicken.","The chick is breaking out of its shell.","A chick has just hatched."]),
 jumper:scene('갈색 사슴이 두 앞다리를 뻗어 나무 울타리를 뛰어넘는 순간','deer|leaps/jumps/jumping/leaping|fence',["The deer is jumping over a wooden fence.","A deer is in the air.","I see a deer jumping over a fence.","The deer jumps over the fence.","A brown deer is leaping over a fence."]),
 penguin:scene('바다 한가운데 작은 빙산 위에 펭귄 한 마리가 서 있는 모습','penguin|iceberg/ice',["A penguin is on an iceberg.","I see a penguin on the ice.","The penguin is standing on a piece of ice.","There's a penguin on an iceberg.","A penguin is standing on the ice."]),
 caterpillar:scene('초록색 애벌레가 큰 잎 위에서 잎맥을 따라 움직이는 모습','caterpillar|crawls/crawling/moving|leaf',["A caterpillar is crawling on a leaf.","There is a green caterpillar on a leaf.","The caterpillar is moving along the leaf.","I see a caterpillar.","A caterpillar is on a leaf."]),
 seaotter:scene('조개껍데기를 가슴에 안고 등을 물에 댄 채 떠 있는 수달','otter/sea otter|floating/floats|back/water/sea',["A sea otter is floating on its back.","An otter is holding a shell.","An otter is floating in the water.","The otter is on its back.","I see an otter in the water.","An otter floats in the sea."]),
 lava:scene('어두운 연기를 내뿜는 화산에서 붉은 용암이 분출해 흘러내리는 장면','volcano/lava|erupting/erupts/flowing/eruption',["I see an erupting volcano.","Lava is flowing down a volcano.","The volcano erupts.","Smoke is rising from a volcano.","There is lava coming out of the volcano.","A volcano is spewing lava."]),
 surf:scene('바위에 부딪히며 흰 거품을 일으키는 커다란 파도','waves/wave|crashing/breaking/hitting/crash',["A big wave is crashing against the rocks.","The waves are hitting the rocks.","A wave is breaking.","I see a large wave.","Waves crash against the rocks.","There are waves in the ocean.","The sea is rough."]),
 bolt:scene('폭풍우 속에서 번개가 뾰족한 탑 꼭대기에 내리치는 순간','lightning/bolt|tower|strikes/hits/striking/hitting/struck',["Lightning is striking a tower.","The tower is struck by lightning.","A bolt of lightning strikes a tower.","I see lightning above a tower.","Lightning is hitting the tower.","There is a thunderstorm."]),
 solarroof:scene('집 지붕을 덮은 푸른 태양광 패널 세 장과 밝은 해','solar panels/panels|roof/rooftop',["There are solar panels on the roof.","I see three solar panels.","The house has solar panels on its roof.","Solar panels are on the roof.","There are three solar panels on the roof.","The sun is shining on the solar panels."]),
 orbit:scene('우주에서 인공위성이 점선 궤도를 따라 푸른 지구 주위를 도는 장면','satellite|orbiting/orbits/around/orbit|earth/planet',["I see a satellite in space.","The satellite is orbiting Earth.","A satellite orbits the Earth.","There is a satellite above the Earth.","A satellite is flying around the planet.","A satellite is going around the Earth."]),
 heli:scene('착륙장 위 한곳에 떠 있는 노란 헬리콥터와 돌아가는 회전날개','helicopter/chopper|hovering/flying/hovers/in the air',["A helicopter is hovering above a helipad.","A yellow helicopter is flying.","I see a helicopter in the air.","There is a helicopter above the city.","The helicopter is in the air.","A helicopter is flying."]),
 dockship:scene('파란 물살을 가르며 오른쪽 나무 부두에 다가가는 배','ship/boat/ferry|dock/docking/pier/harbor/port',["A boat is approaching the dock.","The boat is docking.","The ship is next to a pier.","A ship is in the harbor.","A ferry is coming into port.","There is a ship by the dock.","A boat is pulling up to the pier."]),
 passes:scene('나란히 놓여 있는 푸른색 여권과 비행기 그림이 있는 탑승권','passport|boarding pass/ticket/plane ticket',["I see a passport and a boarding pass.","A boarding pass is next to a passport.","There's a passport and a plane ticket.","There is a ticket beside a passport.","The passport is beside the ticket.","A blue passport is next to a boarding pass."]),
 cyclehelm:scene('자전거 핸들에 끈으로 매달려 있는 주황색 헬멧','helmet|handlebars/bike/bicycle',["A helmet is hanging on a bicycle.","There's a helmet on the handlebars.","I see a bike and a helmet.","A bike helmet is hanging from the handlebars.","The helmet is hanging on the bike.","A helmet is on a bike."]),
 baggage:scene('공항 수하물 벨트 위 주황색 여행 가방 한 개','suitcase/bag/luggage/baggage|belt/carousel/conveyor',["There is a bag on the conveyor belt.","A suitcase is on a baggage carousel.","An orange suitcase is on the belt.","I see luggage on a conveyor belt.","The bag is on the belt.","A suitcase is moving along the conveyor belt.","There's a suitcase at the airport."]),
 spill:scene('가득 찬 유리잔 양쪽에서 물이 탁자 위로 넘치는 모습','glass/cup|overflowing/spilling/spills/overflows',["The glass is full of water.","Water is spilling over the edge of the glass.","Water is spilling out of the glass.","The cup is overflowing.","The water is overflowing.","Water is flowing over the rim."]),
 flame:scene('어두운 곳에서 노란 양초의 불꽃이 한쪽으로 일렁이는 모습','candle/flame|flickering/burning/lit/flickers',["A candle is burning.","The candle is lit.","The flame flickers.","I see a burning candle.","The candle is burning.","A candle is flickering."]),
 weighbox:scene('테이프를 붙인 갈색 소포 하나가 전자저울 위에 놓인 모습','parcel/package/box|scale/scales',["There is a box on the scale.","The package is on a scale.","A box is on the scale.","I see a parcel on a scale.","The box is being weighed.","Someone is weighing a package."]),
 tapleak:scene('은색 수도꼭지에서 물방울이 세면대로 떨어지는 모습','faucet/tap|leaking/dripping/leaks/drips/leaky/leak',["Water is dripping from the faucet.","The tap is leaking.","I see a leaky faucet.","Water is leaking from the tap.","The tap is dripping.","The faucet leaks.","The faucet drips."]),
 damage:scene('스마트폰 화면 한쪽에서 여러 방향으로 뻗은 금','screen/phone/smartphone|cracked/broken/damaged/crack/cracks',["The phone screen is cracked.","The phone has a cracked screen.","I see a broken phone.","There are cracks in the screen.","The smartphone screen is broken.","The screen is broken.","There is a crack in the phone screen."]),
 seaturtle:scene('물방울 사이에서 지느러미를 뻗어 헤엄치는 바다거북','turtle/sea turtle|swimming/swims|water/ocean/sea/underwater',["A sea turtle is swimming.","The turtle is swimming underwater.","I see a sea turtle.","There's a turtle in the water.","A turtle is swimming in the ocean.","The turtle is under the water.","I see a turtle swimming."]),
 crab:scene('조개껍데기 두 개 사이에 있는 빨간 게','crab|between/in the middle of|shells/seashells',["A red crab is between two shells.","There is a crab between two seashells.","The crab is between two shells.","I see a crab on the beach.","There are two shells and a crab.","I see a crab and two shells.","The crab is on the sand."]),
 rivertent:scene('산과 나무가 보이는 강가의 주황색 텐트','tent|river/stream|beside/by/next to/near',["The tent is by the river.","There's a tent near the river.","An orange tent is beside the river.","I see a tent next to a river.","A tent is beside a river.","There is a tent next to the river.","The tent is next to the river."]),
 ringbell:scene('한쪽으로 기울어 울리는 커다란 금빛 종','bell|ringing/rings/swinging',["A big bell is ringing.","The bell is swinging.","I see a ringing bell.","The golden bell is ringing.","I see a gold bell.","There is a yellow bell."]),
 rocket:scene('아래로 불꽃과 연기를 뿜으며 하늘로 솟아오르는 로켓','rocket/spaceship|rising/going up/flying/taking off/launching|sky/space',["A rocket is taking off.","A rocket is flying into the sky.","The rocket is flying up.","The rocket is launching.","I see a rocket in the sky.","The rocket is flying into space.","A rocket is rising."]),
 baby:scene('두 눈을 감고 입을 크게 벌리며 웃고 있는 아기','baby/child|laughing/smiling/happy/laughs',["The baby is smiling.","I see a happy baby.","The baby looks happy.","A baby is smiling.","It's a laughing baby.","The baby is laughing with its eyes closed.","I see a baby laughing."]),
 autumn:scene('빨갛고 노란 나뭇잎이 가지에서 땅으로 떨어지는 모습','leaves/leaf|falling/fall/dropping|tree/branch/autumn',["Leaves are falling from a tree.","The leaves are falling from the tree.","Red and yellow leaves are falling.","I see falling leaves.","The leaves are falling to the ground.","There are leaves on the ground."]),
 melting:scene('햇빛 아래 녹아 물웅덩이가 생긴 눈사람','snowman|melting/melts|sun/sunshine/sunlight',["The snowman is melting in the sun.","A snowman is melting in the sunshine.","The sun is melting the snowman.","I see a melting snowman.","There is a snowman in the sun.","The snowman is starting to melt."]),
 boilpot:scene('주황빛 수프에 기포가 올라오는 빨간 냄비와 수증기','soup/stew|boiling/bubbling/hot|pot',["Soup is boiling in a pot.","The soup is boiling in a red pot.","I see a pot of soup.","There's hot soup in the pot.","The soup is bubbling.","A pot of soup is boiling.","The pot is on the stove."]),
 charging:scene('충전선으로 콘센트에 연결된 스마트폰과 배터리 표시','phone/smartphone/cell phone|charging/plugged in',["A phone is charging.","The cell phone is charging.","The smartphone is charging.","The phone is plugged in.","A smartphone is plugged in.","I see a phone and a charger.","Someone is charging a phone."]),
 ladder:scene('창문 옆 벽에 비스듬히 기댄 나무 사다리','ladder|wall/window|against/leaning/beside/next to',["The ladder is against the wall.","The ladder is leaning against the wall.","There's a ladder against a wall.","A ladder is next to the window.","The ladder is by the window.","I see a wooden ladder.","There is a ladder next to the window."]),
 berries:scene('딸기가 담긴 바구니와 옆에 놓인 딸기 한 알','strawberries/berries/strawberry|basket',["The strawberries are in a basket.","I see a basket of strawberries.","There are some strawberries in a basket.","The basket is full of strawberries.","A strawberry is next to the basket.","There are strawberries in a basket.","Some strawberries are in the basket."]),
 tableball:scene('둥근 탁자 아래에 놓인 공','ball|under/beneath/underneath|table',["The ball is under the table.","A ball is underneath a table.","I see a ball under the table.","There is a ball under a table."]),
 stars:scene('짙은 밤하늘에 밝게 빛나는 별 다섯 개','five/5|stars|sky/night',["I see five stars.","There are five stars.","I see five stars in the sky.","Five stars are shining in the sky."]),
 kitten:scene('침대 위 이불에 엎드려 잠든 고양이','cat/kitten|on|bed',["A cat is sleeping on the bed.","There's a cat on the bed.","The kitten is on the bed.","The cat is asleep."]),
 ducklings:scene('물 위에 떠서 헤엄치는 오리 두 마리','two/2|ducks/ducklings|water/pond/lake/swimming',["Two ducks are swimming.","I see two ducks.","Two ducks are on the water.","Two ducklings are swimming in the pond."]),
 deskbook:scene('나무 책상 위에 놓인 초록색 책 한 권','green|book|desk/table',["The green book is on the desk.","A book is on the desk.","There's a green book on the table.","I see a green book."]),
 boxcup:scene('열린 상자 안에 들어 있는 컵','cup/mug|in/inside|box',["A cup is in a box.","There is a mug in the box.","The mug is inside the box.","I see a cup in the box."]),
 eggs:scene('파란 접시에 담긴 흰 달걀 두 개','two/2|white|eggs',["I see two white eggs.","There are two eggs on a plate.","Two eggs are on a blue plate.","I see two eggs."]),
 redcar:scene('도로 위에 있는 빨간 자동차 한 대','car/automobile|red',["It's a red car.","I see a red car.","There is a red car.","This is a red car."]),
 train:scene('연기를 내며 철길을 달리는 기차','train/locomotive',["It's a train.","There is a train.","I see a steam train.","A train is moving."]),
 cottage:scene('잔디밭에 서 있는 빨간 지붕의 집 한 채','house/home/cottage',["It's a house.","There is a house.","I see a small house.","The house has a red roof."]),
 airplane:scene('구름 사이를 날아가는 비행기 한 대','plane/airplane|sky/clouds/air',["The plane is flying.","A plane is flying in the sky.","I see an airplane.","The airplane is in the sky."]),
 rabbit:scene('풀밭에 앉아 있는 흰 토끼 한 마리','rabbit/bunny|white',["It's a white rabbit.","I see a white bunny.","There is a white rabbit.","A white rabbit is sitting on the grass."]),
 birds:scene('나뭇가지에 마주 보고 앉은 새 두 마리','two/2|birds',["There are two birds.","Two birds are on a branch.","I see two birds on a branch.","The birds are sitting on a branch."]),
 balloons:scene('끈을 묶어 놓은 분홍색 풍선 세 개','balloons|pink',["I see three pink balloons.","There are three balloons.","There are three pink balloons.","I see pink balloons."]),
 pencil:scene('끝을 깎은 노란색 연필 한 자루','pencil',["I see a pencil.","The pencil is yellow.","It's a yellow pencil.","There is a pencil."]),
 yellowflower:scene('커다란 노란색 꽃 한 송이','flower/sunflower|yellow',["I see a yellow flower.","This is a yellow flower.","It's a sunflower.","The sunflower is yellow."]),
 cap:scene('챙이 달린 파란색 모자 한 개','hat/cap|blue',["It's a blue hat.","I see a blue cap.","There is a blue hat.","The baseball cap is blue."]),
 branch:scene('나무의 가지 사이에 앉아 있는 파랑새 한 마리','bird/bluebird|in/on|tree/branch',["A bird is in a tree.","A bird is sitting on a branch.","The bird is on a branch.","There's a bird in the tree."]),
 crayons:scene('빨강, 노랑, 파랑 크레용 세 개','three/3|crayons',["There are three crayons.","These are three crayons.","The crayons are red, yellow and blue."]),
 coffee:scene('따뜻한 커피 한 잔에서 김이 오르는 모습','coffee|cup/mug',["It's a cup of coffee.","There's a cup of coffee.","The coffee is hot.","I see a cup of coffee."]),
 tennis:scene('코트 위의 테니스 라켓과 공','tennis|racket/racquet/ball',["I see a tennis racket.","There is a tennis ball.","It's a tennis racket.","There's a racket and a ball."]),
 rain:scene('구름 아래로 빗방울이 떨어지는 풍경','rain/raining/rainy',["It's rainy.","The rain is falling.","It's raining outside."]),
 sun:scene('언덕 위로 햇살이 내리쬐는 맑은 하늘','sun/sunny|shining/shines/bright/sunny',["It's sunny.","The sun is bright.","It's a sunny day."]),
 bag:scene('의자 옆에 놓인 파란색 배낭','blue|bag/backpack',["The bag is blue.","It's a blue backpack.","I see a blue bag.","The backpack is blue."]),
 apples:scene('나란히 놓인 빨간 사과 두 개','two/2|apples',["I see two apples.","There are two red apples.","These are two apples."]),
 snow:scene('집 앞마당에 눈송이가 내리는 모습','snow/snowing/snowy',["It's snowy.","Snow is falling.","It's snowing outside."]),
 windy:scene('나뭇잎이 날리고 깃발이 휘날리는 언덕','wind/windy|blowing/windy',["It's a windy day.","The wind is blowing.","It's very windy."]),
 sunset:scene('바닷가 수평선 아래로 지는 해와 붉은 노을','sun/sunset|setting/sets/sunset',["It's a sunset.","I see a sunset.","The sun is going down."]),
 moon:scene('별이 보이는 밤하늘에 환하게 뜬 보름달','moon|bright/full/shining',["The moon is shining.","It's a full moon.","The moon is full."]),
 puppy:scene('쿠션 위에서 눈을 감고 잠든 강아지','dog/puppy|asleep/sleeping/sleeps',["The dog is asleep.","A dog is sleeping.","The puppy is sleeping.","The puppy is asleep."]),
 butterfly:scene('들꽃 위를 날아다니는 나비 한 마리','butterfly|flying/flies',["A butterfly is flying.","The butterfly flies.","I see a butterfly."]),
 toast:scene('작은 버터 조각이 올라간 노릇한 토스트','toast/bread|butter/buttered',["This is toast.","It's a slice of toast.","It's buttered toast.","There is butter on the toast."]),
 kite:scene('하늘 높이 떠 있는 빨간색 마름모꼴 연','kite|red/flying/flies',["It's a red kite.","A red kite is flying.","I see a red kite.","The kite is flying."]),
 books:scene('책상에 포개 놓은 책 세 권','three/3|books',["There are three books.","These are three books.","I can see three books."]),
 banana:scene('접시 위의 노란 바나나 한 개','banana|yellow',["The banana is yellow.","I see a banana.","This is a banana."]),
 duck:scene('물결을 일으키며 헤엄치는 오리 한 마리','duck|swimming/swims',["A duck is swimming.","The duck swims.","The duck is on the water."]),
 bench:scene('나무 옆에 있는 빈 공원 벤치','bench|by/beside/next to/near|tree',["There's a bench next to a tree.","A bench is beside a tree.","The bench is by the tree."]),
 bike:scene('울타리 바로 옆에 세워 놓은 빨간 자전거','bike/bicycle|red|fence',["A red bicycle is next to the fence.","There's a red bike by the fence.","The bicycle is red."]),
 umbrella:scene('빗속에서 펼쳐진 노란 우산','umbrella|yellow|open/opened',["The umbrella is yellow.","The yellow umbrella is open.","It's a yellow umbrella."]),
 cat:scene('의자 아래에 앉아 있는 고양이 한 마리','cat/kitten|under/beneath/underneath|chair',["A cat is under the chair.","There's a cat under a chair.","The kitten is under the chair."]),
 mug:scene('둥근 탁자 위에 놓인 초록색 컵','cup/mug|on|table',["A mug is on the table.","There's a cup on the table.","The green cup is on the table."]),
 ball:scene('열린 상자 안에 들어 있는 빨간 공','red|ball|in/inside|box',["The red ball is in the box.","There's a red ball in the box.","The ball is inside the box."]),
 fish:scene('물속에서 헤엄치는 물고기 세 마리','three/3|fish|swimming/swim',["I see three fish.","There are three fish.","Three fish are swimming in the water."]),
 boat:scene('파란 돛을 올리고 호수에 떠 있는 배','boat/sailboat|lake/water',["A sailboat is on the lake.","The boat is on the water.","There is a boat on the lake."]),
 castle:scene('모래사장에 쌓은 작은 모래성','sandcastle/sand castle|beach/sand',["There's a sandcastle on the beach.","I see a sandcastle.","The sandcastle is on the beach."]),
 clock:scene('짧은 바늘이 세 시, 긴 바늘이 열두 시를 가리키는 시계',"three/3/3:00|o'clock/clock/3:00",["It's three.","It is 3:00.","The clock shows three o'clock.","It's three o'clock."]),
 flowers:scene('꽃병에 꽂힌 분홍 튤립 세 송이','pink|flowers/tulips|vase',["There are pink flowers in the vase.","The flowers are pink.","Three tulips are in a vase."]),
 bus:scene('정류장 앞에 멈춰 있는 노란 버스','bus|at/by/stopped|stop',["A bus is at the bus stop.","The bus has stopped.","The yellow bus is at the bus stop."]),
 bridge:scene('강을 가로지르는 돌다리','bridge|over/across|river',["There's a bridge over the river.","The bridge crosses the river.","A bridge goes across the river."])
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
