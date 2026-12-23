import {Cloud,Shadow,Sky,Sun,Tree} from './Backdrop'

function Seaweed({x,y,scale}:{x:number,y:number,scale:number}){
 return <g transform={'translate('+x+' '+y+') scale('+scale+')'}>
  <path d="M0 0q-29-9-22-35t-5-57q22 5 20 37C-13-30 9-19 6 0" fill="#159785"/>
  <path d="M-4 0q17-22 6-49t10-68Q32-98 19-68T7 0" fill="#52c977"/>
  <path d="M4-2Q5-37 37-67Q22-39 25-30T9 2Z" fill="#81db91"/>
 </g>
}

export function SeaTurtle(){
 return <Sky type="water">
  <path d="M75 0H181L42 216H0V124ZM205 0h40L91 216H67Z" fill="#d8fff7" opacity=".23"/>
  <path d="M0 176q87-13 161 12t223-15v43H0Z" fill="#78c6be"/>
  <Seaweed x={27} y={193} scale={.84}/><Seaweed x={350} y={183} scale={.7}/>
  <path d="M0 200q41-23 129 1t255-24v39H0Z" fill="#ffdd98"/>
  <path d="M8 212q8-18 27-14t21 14m258 3q15-23 34-12t18 12" fill="#dfab7e"/>
  {[[75,52,7],[91,35,4],[75,22,3],[318,81,6],[328,59,9],[309,45,4],[300,23,7]].map(([x,y,r])=><g key={y}>
    <circle cx={x} cy={y} r={r} fill="#fff" opacity=".25" stroke="white" strokeWidth="2"/>
    <circle cx={x-r*.22} cy={y-r*.4} r={r*.25} fill="white"/>
  </g>)}
  <g transform="rotate(-10 185 104)">
   <path d="M199 97q9-38 36-54t14 16l-23 58Z" fill="#239171"/>
   <path d="M120 98q-16-15-36-10l31 24" fill="#418c54"/>
   <path d="M130 110q-39 14-54 44 41-1 69-26" fill="#56b561"/>
   <path d="M204 105q28 3 37-12-1-28 32-28t35 29q0 31-44 26l-44 17Z" fill="#9fda62"/>
   <path d="M262 110q19 7 44-8-3 21-45 18l-32 13-6-10Z" fill="#f4e69d"/>
   <path d="M103 114C130 132 209 134 251 106Q241 143 178 143Q124 143 103 114Z" fill="#f9dd80"/>
   <path d="M105 115q10-67 73-67 58 0 72 61-61 34-145 6" fill="#176968"/>
   <path d="M112 110q14-56 66-56t65 52q-60 24-131 4" fill="#43b978"/>
   <path d="M147 63l16 22h27l17-23-29-8Zm27 29-7 25-38-6 15-24 13 6ZM197 89l13-19 22 21-8 18-27 4-6-15Z" fill="#218866"/>
   <path d="M109 111q62 25 139-4" fill="none" stroke="#8eda59" strokeWidth="8" strokeLinecap="round"/>
   <path d="M202 115q23-8 37 16 19 34 3 47-17-22-40-29t0-34" fill="#80c84d"/>
   <path d="M209 126q12 3 17 14m-11-12 1 7" fill="none" stroke="#469d64" strokeWidth="6" strokeLinecap="round"/>
   <circle cx="281" cy="88" r="7" fill="#1f4851"/><circle cx={283} cy={86} r="2.5" fill="white"/>
   <path d="M289 101q6 5 14 0" fill="none" stroke="#387552" strokeWidth="2.6" strokeLinecap="round"/>
   <circle cx="267" cy="95" r="4.7" fill="#67b455"/><circle cx="259" cy="85" r="3.5" fill="#67b455"/>
  </g>
 </Sky>
}

function Shell({x,angle}:{x:number,angle:number}){
 return <g transform={'translate('+x+' 160) rotate('+angle+')'}>
  <path d="M-11 12Q-45-8-31-22q-1-12 10-11 7-9 14-3 10-11 16 0 12-3 14 6 10 1 9 10 15 15-20 32Z" fill="#c99bdd"/>
  <path d="M-11 9Q-46-11-29-23q5-13 14-6 6-12 16-5 14-10 20 6 14-3 13 12 8 9-23 23Z" fill="#f1d6fa"/>
  <path d="M-20-20-6 4m0-29L0 3m12-27L5 5m20-22L10 5" stroke="#d5a6df" strokeWidth="4" strokeLinecap="round"/>
  <rect x={-13} y={7} width={26} height={9} rx={3} fill="#ad79c2"/>
 </g>
}

function CrabSide(){
 return <>
  <path d="M-31 3q-17 2-20-14m23 16-19-1-19 8m38-7-19 12-8 16m33-17-12 12-1 12m21-20-5 16 3 9" strokeWidth="7" stroke="#cc4739" fill="none" strokeLinejoin="round" strokeLinecap="round"/>
  <path d="M-47-6Q-79-10-64-42l11 17 10-19q18 26-4 38" fill="#ed5243"/>
  <path d="M-48-11q-21-4-16-31l11 17 10-19q9 15-5 33" fill="#ff7554"/>
  <path d="M-19-15v-11" stroke="#e44f3e" strokeWidth="10"/>
  <circle cx={-19} cy={-29} r={10} fill="white"/>
  <circle cx={-18} cy={-29} r={6} fill="#393647"/><circle cx={-16} cy={-31} r={2} fill="white"/>
 </>
}

export function CrabAndShells(){
 return <Sky>
  <Cloud x={46} y={29} scale={.8}/><Cloud x={272} y={6} scale={1.2}/>
  <path d="M0 66H384V147H0Z" fill="#1faac8"/>
  <path d="M0 85q124 18 221 3t163-6v51H0Z" fill="#5fd9d9"/>
  <path d="M23 77h55m-36 16h24m13 0h18m184-15h34m10 0h16" stroke="#baeffb" strokeWidth={4} strokeLinecap="round"/>
  <path d="M0 107q36 3 78 0 84-3 150 12t156-22v120H0Z" fill="#f9cf8c" stroke="#f6fcef" strokeWidth={6}/>
  <path d="M0 152q43-46 127-15t257-12v92H0Z" fill="#ffdf9f"/>
  <Shadow x={58} y={175} width={44}/><Shadow x={324} y={175} width={43}/>
  <Shell x={57} angle={-18}/><Shell x={322} angle={20}/>
  <g transform="translate(191 139) scale(1.12)">
   <Shadow x={0} y={39} width={73}/>
   <CrabSide/><g transform="scale(-1 1)"><CrabSide/></g>
   <ellipse rx="42" ry="28" fill="#dc5146"/>
   <ellipse cy="-3" rx="41" ry="24" fill="#ff6956"/>
   <path d="M-11 3q12 14 22 0" stroke="#722e3d" strokeWidth={3} strokeLinecap="round" fill="none"/>
   <ellipse cx="-23" cy="-1" rx="7" ry="4" fill="#ffab83"/><ellipse cx="23" cy="-1" rx="7" ry="4" fill="#ffab83"/>
  </g>
  <path d="M21 196h16m9-2h3m239 7h8m12-4h9m20 0h4" strokeWidth="4" stroke="#ebbb70" strokeLinecap="round"/>
 </Sky>
}

export function RiverTent(){
 return <Sky>
  <Sun x={280} y={36} scale={.72}/>
  <Cloud x={163} y={25} scale={.78}/><Cloud x={21} y={18} scale={.9}/>
  <path d="M-4 120 75 48q9-6 14 0l73 53 68-53q6-4 11 3l71 69" fill="#7a9fc4"/>
  <path d="m48 73 27-25q9-6 14 0l30 22-23-3-12 11-11-14Zm148 3 34-28q6-4 11 3l17 19-18-4-12 11-9-11Z" fill="#f3ffff"/>
  <path d="M0 90q52-21 142 3t242-28v152H0Z" fill="#59b88b"/>
  <path d="M0 116q94-30 180 1t204-18v118H0Z" fill="#96d583"/>
  <path d="M211 108C378 119 189 158 218 216H384v-22c-187-19 81-87-173-86" fill="#57c7ef" stroke="#cdf8fd" strokeWidth={3}/>
  <path d="M267 131h18m-35 40h20m4 25h49m-59-46h18" stroke="#b7f1fe" strokeWidth="4" strokeLinecap="round"/>
  <Tree x={345} y={141} scale={.95}/><Tree x={373} y={132} scale={.72}/><Tree x={25} y={142} scale={1.18}/><Tree x={64} y={135} scale={.77}/>
  <g transform="translate(2 14) scale(.82 .92)">
   <Shadow x={139} y={177} width={119}/>
  <path d="m80 75 99 8 58 89-106 11L80 75" fill="#dc622d"/>
  <path d="m84 78 86 8 53 79-90 9Z" fill="#fc9f37"/>
  <path d="M32 178 80 75l73 108Z" fill="#f6bd49"/>
  <path d="m50 179 35-83 47 85Z" fill="#794858"/>
  <path d="m57 179 29-70 35 72Z" fill="#493757"/>
  <path d="M84 98q0 52 48 83l-15-73Z" fill="#fbd86a"/>
  <path d="M14 187 81 74l75 118m23-109 69 94" fill="none" stroke="#986243" strokeWidth="3" strokeLinecap="round"/>
  <path d="m9 178 5 12m144-5-3 9m92-25v12" stroke="#554961" strokeWidth="5" strokeLinecap="round"/>
  </g>
  <path d="M26 202h21m9 2h4m119-9h11m146-35h28" stroke="#d5ec89" strokeWidth="5" strokeLinecap="round"/>
 </Sky>
}
