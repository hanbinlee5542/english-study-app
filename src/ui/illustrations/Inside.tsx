import {Chair,Studio,Shadow} from './Backdrop'

export function Book({x,y,color,spine,reverse=false}:{x:number,y:number,color:string,spine:string,reverse?:boolean}){
 return <g transform={'translate('+x+' '+y+') scale('+(reverse?-1:1)+' 1)'}>
  <path d="M85 1H-75q-23 0-23 21t23 21H85" fill={spine} stroke={spine} strokeLinejoin="round" strokeWidth={6}/>
  <path d="M-71 6H80v31H-71Z" fill="#fffbe7"/>
  <path d="M-55 16h123M-49 26h94" stroke="#f2dfbd" strokeWidth={3} strokeLinecap="round"/>
  <path d="M85 0H-77q-20 0-20 22" stroke={color} strokeWidth={6} fill="none" strokeLinecap="round"/>
  <path d="M-85 8q-6 4-6 14" stroke="#fff" opacity=".36" strokeWidth={5} fill="none" strokeLinecap="round"/>
 </g>
}
export function Books(){
 return <>
  <Studio color="green"/>
  <Shadow y={177} width={117}/>
  <Book x={197} y={130} color="#8f85ec" spine="#6358bb"/>
  <Book x={178} y={83} color="#ff8066" spine="#c95452" reverse/>
  <Book x={208} y={36} color="#56afe5" spine="#2583bc"/>
  <path d="M234 53h15v36l-7.5-6-7.5 6Z" fill="#ffc14b"/>
 </>
}

export function Clock(){
 return <>
  <Studio floor={221} color="lilac"/>
  <g transform="translate(192 107)">
   <circle cx="5" cy="6" r="90" fill="#1b2864" opacity=".13"/>
   <circle r="90" fill="#495e9e"/>
   <circle cy="-2" r="86" fill="#6985c4"/>
   <circle r="77" fill="#fffdf2"/>
   {Array.from({length:12},(_,i)=>
    <g key={i} transform={'rotate('+30*i+')'} stroke="#465c89" strokeLinecap="round" strokeWidth={i%3===0?5:3}>
      <path d={i%3===0?'M0-68v9':'M0-68v6'}/>
    </g>)}
   <path d="M0-61V0H42" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" stroke="#304169"/>
   <circle r="8" fill="#f5765d"/><circle r="3" fill="#ffd78d"/>
  </g>
 </>
}
export function Ball(){
 return <>
  <Studio color="green" floor={149}/>
  <Shadow y={180} width={118}/>
  <path d="M108 123V79H269v44Z" fill="#ad693c"/>
  <path d="M108 79L91 58h191l-13 21Z" fill="#f6af60"/>
  <path d="M108 79l-35 33v51l35-20Zm161 0 38 35v47l-38-19Z" fill="#cc8044"/>
  <circle cx="190" cy="89" r="61" fill="#d82e45"/>
  <circle cx="183" cy="84" r="55" fill="#fa4d50"/>
  <path d="M151 72q4-15 19-21" stroke="#ffa7a0" fill="none" strokeWidth="10" strokeLinecap="round"/>
  <path d="M108 106h161v76H108Z" fill="#e49452"/>
  <rect x="175" y="117" width="28" height="65" fill="#f8bf79"/>
  <path d="M108 107l-26 34h219l-32-34Z" fill="#ffc677"/>
  <path d="M108 107h161" strokeWidth="4" stroke="#ffe2a0"/>
 </>
}

function Tulip({x,y,rot}:{x:number,y:number,rot:number}){
 return <g transform={'translate('+x+' '+y+') rotate('+rot+')'}>
  <path d="M0 2v102" stroke="#4f966d" strokeWidth="5"/>
  <path d="M0 68q-31-4-29-31 24 4 29 31M0 51q22-1 24-25Q2 28 0 51" fill="#52bb82"/>
  <path d="M0 21Q-28 18-23-16l10 10L-2-26l15 19 11-9Q28 18 0 21Z" fill="#d94c89"/>
  <path d="M-24-18Q-30 22 5 21c7 0 14-6 16-10Q-4 6-24-18Z" fill="#ff7fac"/>
  <path d="M-15 17Q22 35 25-19 13-5-15 17Z" fill="#f669a5"/>
 </g>
}
export function Flowers(){
 return <>
  <Studio color="cream" floor={155}/>
  <Shadow y={187} width={65}/>
  <Tulip x={192} y={37} rot={0}/>
  <Tulip x={135} y={62} rot={-34}/>
  <Tulip x={249} y={62} rot={34}/>
  <path d="M159 106h66c-9 20 21 36 11 58q-6 21-23 24h-42q-25-8-25-36c0-14 19-30 13-46Z" fill="#577bc9"/>
  <path d="M159 106h47c-6 22 20 38 10 60q-5 11-15 18h-35q-22-12-20-32c0-14 19-30 13-46Z" fill="#779df1"/>
  <rect x="155" y="100" width="74" height="12" rx="6" fill="#99beff"/>
  <path d="M150 151q49 14 87 0m-86 9q43 14 84-1" stroke="#c1daff" strokeWidth="4" fill="none"/>
 </>
}

export function Cat(){
 return <>
  <Studio color="green" floor={153}/>
  <Chair x={184} y={197} scale={1.06}/>
  <path d="M208 189c43 17 80-5 75-24-4-12-21-6-19 8" fill="none" stroke="#d78343" strokeWidth="12" strokeLinecap="round"/>
  <path d="M158 192q-2-46 25-46t29 46Z" fill="#d6833d"/>
  <ellipse cx="184" cy="177" rx="14" ry="17" fill="#fff4cf"/>
  <path d="M158 137l1-25 16 10q9-3 19 0l17-10-1 25c14 39-67 39-52 0Z" fill="#f69b46"/>
  <path d="M174 125l2 6m8-8v7m9-5-1 6" stroke="#bf6636" strokeWidth="4" strokeLinecap="round"/>
  <g fill="#503747"><ellipse cx={172} cy={141} rx="2.6" ry="4"/><ellipse cx={197} cy={141} rx="2.6" ry="4"/></g>
  <path d="M160 148l-15-3m15 8-14 2m62-7 14-3m-14 8 15 2" fill="none" stroke="#854747" strokeWidth="1.7" strokeLinecap="round"/>
  <path d="M180 148h8l-4 4Z" fill="#774042"/>
  <path d="M164 190h9m20 0h9" stroke="#fff6d9" strokeWidth="10" strokeLinecap="round"/>
 </>
}
export function Puppy(){
 return <>
  <Studio color="blue" floor={137}/>
  <Shadow y={182} width={142}/>
  <rect x="65" y="129" width="254" height="52" rx="25" fill="#7265bb"/>
  <rect x="68" y="124" width="248" height="40" rx="20" fill="#9b8deb"/>
  <path d="M269 107q34 1 38-28" fill="none" stroke="#cd8046" strokeWidth="18" strokeLinecap="round"/>
  <path d="M145 134Q152 61 216 62c65 0 90 81 50 81h-86Z" fill="#cc7d46"/>
  <path d="M180 77c21-26 72-19 87 7q-8 28-35 25-32-17-52-32Z" fill="#9f5c39"/>
  <path d="M224 118q38-22 46 14 4 16-12 16h-52q-12-9 0-15l23-3" fill="#eda45d"/>
  <rect x="113" y="125" width="100" height="24" rx="12" fill="#fff5d9"/>
  <path d="M112 71Q76 62 78 119q8 23 32 1Z" fill="#7b4938"/>
  <path d="M94 103q5-59 62-48 38 7 35 47 0 44-61 40c-38-1-51-24-36-39Z" fill="#f2aa60"/>
  <path d="M171 67q32-4 36 38c7 46-31 40-36 18q-5-24 0-56Z" fill="#915239"/>
  <path d="M108 117q5-28 29-6c15 19 5 31-15 31-25 0-38-9-30-22q5-7 16-3Z" fill="#fff4d9"/>
  <path d="M98 100q6 8 14 0m25 0q7 9 16 0" stroke="#553542" strokeWidth="4" fill="none" strokeLinecap="round"/>
  <ellipse cx="115" cy="117" rx="10" ry="7" fill="#52363a"/>
  <path d="M104 36q5-6 10 0m-33 8q5-6 10 0" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none"/>
 </>
}
