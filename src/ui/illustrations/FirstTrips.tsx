import {Cloud,Park,Shadow,Sky,Sun,Tree} from './Backdrop'

function Wheel({x,y,r=31,rail=false}:{x:number,y:number,r?:number,rail?:boolean}){
 return <g transform={'translate('+x+' '+y+')'}>
  <circle r={r} fill="#283953"/>
  <circle r={r*.69} fill={rail?'#da414c':'#a9bdd0'}/>
  <circle r={r*.53} fill={rail?'#b63344':'#dae9f6'}/>
  {rail&&Array.from({length:6},(_,i)=><path key={i} d={'M0 0V'+r*.61} transform={'rotate('+i*60+')'} stroke="#fa7370" strokeWidth="4"/>)}
  <circle r={r*.24} fill={rail?'#ffbb64':'#8196ac'}/>
 </g>
}

export function RedCar(){
 return <Sky>
  <Cloud x={30} y={21} scale={.87}/><Cloud x={233} y={38}/>
  <Park/><Tree x={337} y={132} scale={.72}/><Tree x={43} y={144} scale={.94}/>
  <path fill="#62778e" d="M0 148h384v80H0Z"/>
  <path d="M0 145h384" stroke="#d5dce5" strokeWidth="8"/>
  <path d="M-3 202h390" stroke="#ffedb4" strokeDasharray="63 44" strokeWidth="6"/>
  <Shadow width={157} y={176}/>
  <path d="M59 161q-14 0-14-14v-38q0-18 27-21l37-39q7-9 39-9h47q18 0 32 16l34 35q71 7 71 51q0 21-19 21Z" fill="#c93749"/>
  <path d="M45 136v-29q2-15 27-19l37-39q8-9 39-9h47q18 0 32 16l34 35q66 8 70 45Z" fill="#fc4f4e"/>
  <path d="M91 90l27-28q9-9 20-9h17v37Zm77 0V53h23q14 0 23 10l25 27Z" fill="#354766"/>
  <path d="M101 86l21-22q6-6 15-6h17v28Zm72 0V58h19q11 0 20 9l18 19Z" fill="#7bb7d2"/>
  <path d="M105 86l29-28h15l-28 28Zm70 0 25-27 8 4-24 23Z" fill="#a3dcef"/>
  <path d="M77 96h179m7 0 13 1" stroke="#ff9a81" strokeWidth="4.5" strokeLinecap="round"/>
  <rect x="284" y="113" width="33" height="14" rx="7" fill="#fff6cf"/>
  <rect x="45" y="110" width="16" height="19" rx="4" fill="#ffbb40"/>
  <rect x="37" y="140" width="34" height="14" rx="7" fill="#364964"/>
  <rect x="305" y="140" width="34" height="14" rx="7" fill="#364964"/>
  <path d="M138 105h14m25 0h14" stroke="#b22a44" strokeWidth="5" strokeLinecap="round"/>
  <Wheel x={104} y={151}/><Wheel x={265} y={151}/>
 </Sky>
}

export function SteamTrain(){
 return <Sky>
  <Cloud x={307} y={38}/><Park/><Tree x={372} y={145} scale={.78}/>
  <path d="M-5 191h394" stroke="#a8734f" strokeWidth="16" strokeDasharray="18 16"/>
  <path d="M0 182h384" stroke="#586581" strokeWidth="8"/>
  <path d="M0 203h384" stroke="#764e44" strokeWidth="6"/>
  <path d="M8 84h112v66H8Z" fill="#f4a02e"/>
  <path d="M8 91h112v44H8Z" fill="#ffd45f"/>
  {[18,55,92].map(x=><rect key={x} x={x} y="96" width="23" height="29" fill="#374660" rx="5"/>)}
  <path d="M6 86h116" stroke="#474662" strokeWidth="11" strokeLinecap="round"/>
  <path d="M10 151h332" stroke="#303a54" strokeWidth="12" strokeLinecap="round"/>
  {[31,95,302].map(x=><Wheel key={x} x={x} y={163} r={17} rail/>)}
  <path d="M142 60h74v85h-74Z" fill="#d9414c"/>
  <path d="M148 67h62v75h-62Z" fill="#ff6553"/>
  <rect x="155" y="75" width="45" height="44" fill="#344561" rx="7"/>
  <path d="M158 82q0-4 4-4h34v22h-38Z" fill="#7dcde4"/>
  <rect x="131" y="51" width="96" height="14" rx="7" fill="#324564"/>
  <path d="M274 107V80l-10-17h46l-10 17v27" fill="#333856"/>
  <path d="M268 61h39" stroke="#415677" strokeWidth="10" strokeLinecap="round"/>
  <path d="M212 95h82a25 25 0 0 1 0 50h-82Z" fill="#25718e"/>
  <path d="M212 96h82q22 0 24 25h-106Z" fill="#329fb6"/>
  <path d="M232 95v49m29-49v49" stroke="#fdd15b" strokeWidth="7"/>
  <path d="M308 96q23 26 0 49" fill="none" stroke="#374660" strokeWidth="10"/>
  <circle cx="322" cy="115" r="9" fill="#fff1ab"/>
  <path d="M320 149l32 23h-29" fill="#c33347"/>
  <Wheel x={178} y={149} r={32} rail/><Wheel x={251} y={153} r={26} rail/>
  <path d="M178 149l73 4" stroke="#ffdfae" strokeWidth="6" strokeLinecap="round"/>
  <g fill="#fff" opacity=".9">
   <circle cx="286" cy="41" r="11"/><circle cx="259" cy="28" r="16"/>
   <circle cx="223" cy="21" r="12"/><circle cx="203" cy="21" r="17"/>
   <ellipse cx="174" cy="25" rx="32" ry="12"/>
  </g>
 </Sky>
}

export function Cottage(){
 return <Sky>
  <Sun x={311} y={46} scale={.74}/><Cloud x={20} y={20}/><Park/>
  <Tree x={57} y={170} scale={1.24}/><Tree x={321} y={169} scale={.83}/>
  <path d="M168 152Q222 175 132 217h121q3-31-46-65Z" fill="#ffe1a2"/>
  <Shadow y={168} width={127}/>
  <path fill="#bd604b" d="M239 94V35h27v59Z"/>
  <rect x="235" y="33" width="35" height="10" rx="3" fill="#9a4851"/>
  <path d="M103 167V86l89-57 89 57v81Z" fill="#ffde9f"/>
  <path d="M103 106l89-57 89 57V86l-89-57-89 57Z" fill="#fab273"/>
  <path d="M94 96l98-67 98 67" fill="none" stroke="#b53f4b" strokeWidth="20" strokeLinecap="round" strokeLinejoin="round"/>
  <path d="M94 90l98-67 98 67" fill="none" stroke="#fa554d" strokeWidth="15" strokeLinecap="round" strokeLinejoin="round"/>
  <circle cx="192" cy="76" r="14" fill="#528fa9" stroke="#fffbeb" strokeWidth="6"/>
  <path d="M171 168v-46a21 21 0 0 1 42 0v46Z" fill="#956043"/>
  <circle cx="202" cy="140" r="4" fill="#ffcb47"/>
  {[118,230].map(x=><g key={x} transform={'translate('+x+' 105)'}>
   <rect width="35" height="35" rx="2" fill="#71b6d1" stroke="#fffff7" strokeWidth="5"/>
   <path d="M17 0v35m-17-17h35" stroke="white" strokeWidth="3"/>
   <rect x="-6" y="34" width="47" height="8" rx="3" fill="#af6646"/>
  </g>)}
  <path d="M75 173q-5-18 10-18q2-23 23-8q24-4 21 26Zm180 0q-4-17 11-19q15-28 32 0q17 2 13 19Z" fill="#36a56c"/>
  <path d="M166 168h52" stroke="#d08754" strokeWidth="7" strokeLinecap="round"/>
 </Sky>
}

export function Airplane(){
 return <Sky>
  <Cloud x={6} y={30} scale={1.2}/><Cloud x={287} y={149} scale={1.35}/><Cloud x={-24} y={145} scale={1.63}/>
  <Sun x={326} y={37} scale={.66}/>
  <g transform="translate(190 109) rotate(-12)">
   <path d="M-127 12h-83m90 9h-54" stroke="#fcfcff" strokeWidth="4" strokeLinecap="round"/>
   <path d="M-13-11l-73-75h33l106 72Z" fill="#3563c3"/>
   <path d="M-119 4l-33-77h23l67 68Z" fill="#df4a51"/>
   <path d="M-151 6q-6-13 11-15L60-30q33-2 56 18l16 8q37 27-25 29l-174 4Z" fill="#e1e5fb"/>
   <path d="M-151 6q-6-13 11-15L60-30q33-2 56 18l16 8q19 13 6 18L-92 16Z" fill="white"/>
   <path d="M80-22q16 2 30 13H80q-6-4 0-13Z" fill="#395578"/>
   {Array.from({length:9},(_,i)=><rect x={-80+i*16} y={-1-i*.9} key={i} width="9" height="10" rx="4.5" fill="#5a8db5"/>)}
   <path d="M-145 5l42-3-23 15-28 1Z" fill="#ea5557"/>
   <rect x="-14" y="30" width="41" height="22" rx="10" fill="#315597"/>
   <ellipse cx="20" cy="41" rx="7" ry="11" fill="#43566b" stroke="#e6efff" strokeWidth="4"/>
   <path d="M-15 13h59l-104 66-40-1Z" fill="#497ade"/>
   <path d="M-9 13h42l-97 59h-25Z" fill="#669fff"/>
   <path d="M-74 58l25 1-24 14h-22Z" fill="#ed605d"/>
  </g>
 </Sky>
}
