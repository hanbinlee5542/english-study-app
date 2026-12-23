import {Chair,Shadow,Studio} from './Backdrop'

function Saucer({x=192,y=155}:{x?:number,y?:number}){
 return <g transform={'translate('+x+' '+y+')'}>
  <Shadow x={5} y={10} width={117}/>
  <ellipse cy="5" rx="116" ry="24" fill="#c6d6e8"/>
  <ellipse rx="118" ry="23" fill="#f8feff"/>
  <ellipse rx="83" ry="14" fill="#d5e5ef"/>
  <ellipse cy="3" rx="74" ry="12" fill="#e5effb"/>
 </g>
}

export function Mug({x,y,scale,coffee=false}:{x:number,y:number,scale:number,coffee?:boolean}){
 const [light,shade,inner]=coffee?['#fffdf6','#d1dfef','#a7bfd8']:['#49c185','#20976c','#297c60']
 return <g transform={'translate('+x+' '+y+') scale('+scale+')'}>
  <ellipse cx="55" cy="8" rx="29" ry="27" fill="none" stroke={shade} strokeWidth="14"/>
  <path d="M53 -20c34-8 40 26 22 41" stroke={light} strokeWidth="10" fill="none" strokeLinecap="round"/>
  <path d="M-57 -27C-56 31-50 60 0 60S56 32 57-27Z" fill={shade}/>
  <path d="M-57-27C-54 23-46 52-3 52S44 11 46-26Z" fill={light}/>
  <ellipse cy="-27" rx="57" ry="16" fill={light}/>
  <ellipse cy="-27" rx="50" ry="12" fill={inner}/>
  {coffee&&<>
   <ellipse cy="-25" rx="48" ry="10" fill="#8b4735"/>
   <ellipse cy="-23" rx="46" ry="8" fill="#5f332c"/>
   <path d="M-37-24q12-4 24-3m6 0h6" stroke="#af6546" strokeWidth="3" fill="none" strokeLinecap="round"/>
   <path d="M-20 -51c-13-14 12-16 0-31M3 -52c-12-16 11-21 0-36M23 -49c-6-9 9-15 3-24" stroke="#fff" opacity=".94" strokeWidth="5" strokeLinecap="round" fill="none"/>
  </>}
  <path d="M-44-5q0 14 5 23" fill="none" stroke={coffee?'#e2ecf5':'#97e0a0'} strokeLinecap="round" strokeWidth="7"/>
 </g>
}
export function CoffeePicture(){
 return <>
  <Studio color="peach"/>
  <Saucer/>
  <Mug x={181} y={106} scale={.92} coffee/>
  {[[302,166,30],[318,164,-20],[307,180,60]].map(([x,y,a])=><g key={x} transform={'translate('+x+' '+y+') rotate('+a+')'}><ellipse rx="6.5" ry="9" fill="#894633"/><path d="M0 -8q5 4 0 8t0 8" fill="none" stroke="#632c28" strokeWidth="1.75"/></g>)}
 </>
}
export function CupOnTable(){
 return <>
  <Studio color="cream" floor={171}/>
  <path d="M96 202l12-83M288 202l-12-83" stroke="#9f6256" strokeWidth="17" strokeLinecap="round"/>
  <rect x="58" y="113" width="268" height="28" rx="12" fill="#bc7556"/>
  <ellipse cx="192" cy="131" rx="134" ry="22" fill="#bc7556"/>
  <ellipse cx="192" cy="116" rx="134" ry="22" fill="#ed9e69"/>
  <Shadow y={118} width={62}/>
  <Mug x={189} y={75} scale={.75}/>
 </>
}

function Apple({x,y,flip=false}:{x:number,y:number,flip?:boolean}){
 return <g transform={'translate('+x+' '+y+') scale('+(flip?-1:1)+' 1)'}>
  <Shadow x={0} y={51} width={67}/>
  <path d="M0 -28C-62 -62-75 9-36 46c15 13 26 4 36 4 11 0 23 9 36-5C74 0 51-55 0 -28Z" fill="#d33843"/>
  <path d="M0-28C-62-62-75 9-36 46 11 55 56-17 22-35Q12-33 0-28Z" fill="#f8554d"/>
  <path d="M-13-24Q0-15 15-24" stroke="#cc313a" strokeWidth="5" fill="none" strokeLinecap="round"/>
  <path d="M0-24q2-18-9-35" stroke="#794933" strokeWidth="7" fill="none" strokeLinecap="round"/>
  <path d="M-2-40Q-3-72 40-63 31-32-2-40Z" fill="#48975e"/>
  <path d="M0-41l28-17" stroke="#79c577" strokeWidth="3"/>
  <path d="M-40 0q0-14 12-18" stroke="#ffaaa2" strokeWidth="8" strokeLinecap="round" fill="none"/>
 </g>
}
export function Apples(){
 return <><Studio color="green"/><Apple x={132} y={109}/><Apple x={254} y={114} flip/></>
}
export function Banana(){
 return <>
  <Studio color="lilac"/>
  <Saucer/>
  <g transform="rotate(-12 192 120)">
   <path d="M80 68q52 58 128 35 60-17 71-65l9 2q-8 32-2 48c-12 58-97 96-169 49Q82 110 80 68Z" fill="#f1a329"/>
   <path d="M80 68q62 55 128 35 60-17 71-65l9 2q-7 32-5 45-28 67-108 57Q100 136 80 68Z" fill="#ffdb42"/>
   <path d="M101 93q102 76 170-20" fill="none" stroke="#fff48e" strokeWidth="8" strokeLinecap="round"/>
   <path d="M80 67l4 10m195-41 10 3" stroke="#90612d" strokeWidth="10" strokeLinecap="round"/>
   <path d="M273 57l-8 13 16 5 4-15Z" fill="#c3c944"/>
  </g>
 </>
}
export function Toast(){
 return <>
  <Studio color="blue"/>
  <Saucer y={162}/>
  <g transform="rotate(-6 192 119)">
   <path d="M125 84C85 52 129 29 184 32c72-6 119 28 69 58v63q0 16-17 16H140q-15 0-15-16Z" fill="#a65938"/>
   <path d="M127 77C87 45 131 22 186 25c72-6 119 28 69 58v63q0 16-17 16H142q-15 0-15-16Z" fill="#dc8743"/>
   <path d="M138 70C102 50 139 34 186 36c58-2 93 21 58 40v65q0 10-11 10H147q-9 0-9-10Z" fill="#f6b858"/>
   <path d="M152 82l24-22m-23 42 54-50m29 12-82 75m75-44-46 43m42-19-18 17" stroke="#e8a149" strokeWidth="7" fill="none" strokeLinecap="round"/>
   <path d="M156 82l44-13 26 13v16l-49 15-21-15Z" fill="#f4cc3a"/>
   <path d="M156 82l47-14 23 14-49 16Z" fill="#fff69e"/>
   <path d="M156 82l21 16v15l-21-15Z" fill="#ffe962"/>
  </g>
 </>
}
export function BackPack(){
 return <>
  <Studio color="cream" floor={134}/>
  <Chair x={111} y={179} scale={.89}/>
  <g transform="translate(243 115)">
   <Shadow x={0} y={69} width={78}/>
   <rect x="-18" y="-83" width="36" height="25" rx="12" fill="none" stroke="#30538a" strokeWidth="9"/>
   <rect x="-58" y="-67" width="116" height="133" rx="36" fill="#26599c"/>
   <rect x="-50" y="-64" width="106" height="128" rx="33" fill="#418bea"/>
   <path d="M-38-10v-21q0-23 25-23h29q26 0 26 23v21" fill="none" stroke="#83bcff" strokeWidth="6" strokeLinecap="round"/>
   <rect x="-45" y="-2" width="96" height="57" rx="17" fill="#2a65ba"/>
   <rect x="-43" y="-7" width="94" height="53" rx="16" fill="#68abff"/>
   <path d="M-34 10h72" stroke="#306cc6" strokeWidth="4"/><path d="M28 12v9" stroke="#f7cc56" strokeWidth="5" strokeLinecap="round"/>
   <path d="M-9-33L4-44l14 11L4-21Z" fill="#ffcc74"/>
  </g>
 </>
}
