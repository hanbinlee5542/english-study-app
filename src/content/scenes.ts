// Picture descriptions can differ in meaning from the model sentence.
// Only the open-ended picture task accepts these alternatives.
function scene(label:string,concepts:string,examples:string[]){
 return {label,concepts:concepts.split('|').map(v=>v.split('/')),examples}
}
export const scenes={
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
