import {Shadow,Studio} from './Backdrop'
import {Mug} from './Food'
import {Book} from './Inside'

export function BallUnderTable(){
 return <><Studio color="lilac" floor={150}/>
  <Shadow y={187} width={133}/>
  <path d="M104 66l-15 99m191-99 17 99" stroke="#8b5047" strokeWidth="16" strokeLinecap="round"/>
  <path d="M75 184l12-109m221 109L299 75" stroke="#a75441" strokeWidth="19" strokeLinecap="round"/>
  <rect x="44" y="50" width="296" height="39" rx="18" fill="#b76843"/>
  <ellipse cx="192" cy="75" rx="148" ry="27" fill="#b76843"/>
  <ellipse cx="192" cy="54" rx="148" ry="27" fill="#f0a15f"/>
  <path d="M78 47q44-12 93-11m15 0h22" stroke="#ffcb85" strokeWidth="5" strokeLinecap="round" fill="none"/>
  <g transform="translate(192 149)">
   <Shadow x={0} y={45} width={49}/>
   <circle r="42" fill="#f3595d"/>
   <path d="M-37-20Q-4-23 24 17Q35 10 36-21C-1-21-14 17 6 41Q-36 35-37-20Z" fill="#ffe489"/>
   <path d="M-40 12C-15 34 16 16 26 33Q37 25 41 9C17-5 5-9-5 1C-14 11-26 18-40 12" fill="#4088eb"/>
   <path d="M-32-5q3-14 17-22" fill="none" stroke="white" opacity=".72" strokeLinecap="round" strokeWidth="6"/>
  </g>
 </>
}

export function GreenBook(){
 return <><Studio color="peach" floor={171}/>
  <path d="M67 112h19v92H67Zm226 0h19v92h-19Z" fill="#a55b42"/>
  <rect x="44" y="102" width="296" height="32" rx="6" fill="#c17b50"/>
  <path d="M38 101l29-31h249l30 31Z" fill="#ffcb89"/>
  <rect x="38" y="99" width="308" height="15" rx="6" fill="#df9256"/>
  <rect x="233" y="123" width="84" height="43" rx="4" fill="#b96e45"/>
  <rect x="236" y="122" width="78" height="38" rx="3" fill="#eb9e5e"/>
  <rect x="261" y="135" width="28" height="7" rx="3" fill="#8c5845"/>
  <g transform="translate(41 -1) scale(.81)">
   <Shadow x={175} y={102} width={107}/>
   <path d="M98 61 125 30h153l-19 31Z" fill="#39c585"/>
   <Book x={175} y={60} color="#32b878" spine="#267e66"/>
   <path d="M218 78h15v39l-8-6-7 6" fill="#ffba3b"/>
   <path d="M142 42h71" stroke="#c6faac" strokeWidth="5" strokeLinecap="round"/>
  </g>
 </>
}

export function CupInBox(){
 return <><Studio color="blue" floor={148}/>
  <Shadow y={184} width={139}/>
  <path d="M101 87h184l24-39H77Z" fill="#dd8a51"/>
  <path d="M101 87h184v96H101Z" fill="#a45536"/>
  <path d="M101 87L41 95l-3 53 62 33Zm184 0 59 8 4 53-63 33" fill="#c57845"/>
  <Mug x={175} y={75} scale={1.04}/>
  <rect x="101" y="123" width="184" height="61" fill="#e99a54"/>
  <path d="M175 125h33v59h-33Z" fill="#fac688"/>
  <path d="M101 123h184l22 31H79Z" fill="#ffc482"/>
  <path d="M80 154h226" stroke="#be6d3b" strokeWidth="3" strokeLinecap="round"/>
 </>
}

export function Eggs(){
 return <><Studio color="green" floor={144}/>
  <Shadow width={147} y={166}/>
  <ellipse cx="192" cy="151" rx="148" ry="34" fill="#296dc2"/>
  <ellipse cx="192" cy="142" rx="148" ry="34" fill="#639ffc"/>
  <ellipse cx="192" cy="142" rx="115" ry="22" fill="#3886d9"/>
  {[[138,144,-12],[245,142,17]].map(([x,y,r])=>
    <g key={x} transform={'translate('+x+' '+y+')'}>
     <Shadow x={3} y={4} width={54}/>
     <g transform={'rotate('+r+' 0 -53)'}>
      <path d="M-45-43C-45-76-19-118 0-118C24-118 45-70 45-43C45 18-45 18-45-43Z" fill="#dce4ed"/>
      <path d="M-45-43C-45-76-19-118 0-118C19-114 33-71 33-50Q33-5-20-9Q-45-17-45-43Z" fill="#fffdf8"/>
      <path d="M-32-53q2-16 14-34" stroke="white" strokeWidth="11" strokeLinecap="round" fill="none"/>
     </g>
    </g>)}
 </>
}

export function CatOnBed(){
 return <><Studio color="cream" floor={162}/>
  <Shadow y={186} width={159}/>
  <path d="M48 188V59q0-15 15-15t15 15v95" stroke="#af6251" strokeWidth="18" strokeLinecap="round" fill="none"/>
  <path d="M54 147v43m276-45v45" stroke="#a25f45" strokeWidth="20" strokeLinecap="round"/>
  <rect x="54" y="113" width="277" height="44" rx="14" fill="#f9fbff"/>
  <rect x="39" y="148" width="308" height="19" rx="6" fill="#d88d60"/>
  <path d="M61 116Q52 74 67 74Q107 72 130 101L121 119Z" fill="#baacf6"/>
  <path d="M66 110q-7-29 3-30q36 0 58 21q-7 8-61 9" fill="#e3ddff"/>
  <path d="M125 108h201q15 0 14 17v29H125Z" fill="#7662d2"/>
  <rect x="123" y="111" width="216" height="28" rx="13" fill="#8c84e8"/>
  <path d="M149 109v45m14-45v45m121-45v45" stroke="#bfb4fa" strokeWidth="6"/>
  <Shadow x={210} y={117} width={109}/>
  <path d="M147 111Q171 48 235 55Q281 58 284 103L223 112Z" fill="#ed9045"/>
  <path d="M213 55l6 17 6-17m15 1-1 19 11-16m10 4-1 16 12-7" fill="#bc622e"/>
  <path d="M267 92Q294 132 299 81" stroke="#cb6b3b" fill="none" strokeLinecap="round" strokeWidth="15"/>
  <path fill="#fff3d5" d="M114 105q12-9 59-3h75q13 0 13 12H111Z"/>
  <path d="M111 78l3-39 23 16q16-4 34 0l22-17 3 40q13 36-44 36q-55 0-41-36Z" fill="#f8a04d"/>
  <path d="M116 68l2-20 14 12m43 0 14-13 1 21" fill="#f57b69"/>
  <path d="M131 81q5 9 12 0m20 0q6 9 12 0" stroke="#603d42" strokeWidth="4" fill="none" strokeLinecap="round"/>
  <path d="M147 94h12l-6 6Z" fill="#613e45"/>
  <path d="M115 91l-22-5m22 13-20 2m95-10 23-5m-21 13 19 3" fill="none" stroke="#7d4238" strokeWidth="2" strokeLinecap="round"/>
  <path d="M140 56l4 9m9-10v10m13-9-3 9" stroke="#bf6636" strokeWidth="5" strokeLinecap="round"/>
 </>
}
