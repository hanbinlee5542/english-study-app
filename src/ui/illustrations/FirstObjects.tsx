import {Cloud, Park, Shadow, Sky, Studio} from './Backdrop'

function Balloon({x,y,angle=0,shade,base}:{x:number,y:number,angle?:number,shade:string,base:string}){
 return <g transform={'translate('+x+' '+y+') rotate('+angle+')'}>
  <path d="M-8 56l8-13 8 13q-7 5-16 0" fill={shade}/>
  <path d="M0 48C-18 48-47 16-47-13C-47-74 47-74 47-13C47 19 18 48 0 48" fill={shade}/>
  <path d="M-11 42C-31 29-47 9-47-13C-47-51-5-73 27-50C45-12 22 29-11 42" fill={base}/>
  <path d="M-32-18q2-12 15-19" stroke="#ffe3f1" strokeWidth="8" strokeLinecap="round" fill="none"/>
  <circle cx="-7" cy="-42" r="3.5" fill="#ffe7f2"/>
 </g>
}

export function Balloons(){
 return <Sky>
  <Cloud x={9} y={93} scale={1.2}/><Cloud x={283} y={27} scale={1.3}/>
  <path d="M153 137Q162 176 199 193L190 216M192 99Q172 150 199 193Q216 179 240 136M199 193l12 19" stroke="#64669c" strokeWidth="2.5" fill="none"/>
  <Balloon x={129} y={94} angle={-25} shade="#d74a82" base="#ff77ac"/>
  <Balloon x={255} y={92} angle={23} shade="#ea6e98" base="#ffa0c2"/>
  <Balloon x={192} y={72} shade="#de508e" base="#ff6ea5"/>
  <path fill="#845bde" d="M199 193q-26-21-26-5q1 14 26 5q28 7 25-7q-2-11-25 7"/>
  <circle cx="198" cy="193" r="5" fill="#ba94fa"/>
 </Sky>
}

function PencilShape(){
 return <g transform="translate(193 106) rotate(-24)">
  <path d="M-159 0l52-21v42Z" fill="#f1b774"/>
  <path d="M-159 0l52-21v21Z" fill="#ffe2ad"/>
  <path d="M-159 0l20-8q7 8 0 16Z" fill="#423954"/>
  <path d="M-107-21H96v42h-203q-9-7 0-14q-9-7 0-14q-9-7 0-14" fill="#ee9b20"/>
  <path d="M-107-21H96V7h-203q-9-7 0-14q-9-7 0-14" fill="#ffcb35"/>
  <path d="M-107-21H96v14h-203q-9-7 0-14" fill="#ffe187"/>
  <path d="M108-21h25q20 0 20 20v3q0 19-20 19h-25Z" fill="#e56076"/>
  <path d="M108-21h25q20 0 20 19q0 9-8 9h-37Z" fill="#ff96a2"/>
  <path d="M124-13h11" stroke="#ffd7da" strokeLinecap="round" strokeWidth="5"/>
  <rect x="88" y="-23" width="33" height="46" rx="3" fill="#849bbb"/>
  <path d="M88-18h33v24H88Z" fill="#ceddea"/>
  <path d="M94-16v34m20-34v34" stroke="#90afd0" strokeWidth="3"/>
 </g>
}

export function Pencil(){
 return <><Studio color="lilac" floor={164}/><Shadow y={179} width={144}/><PencilShape/></>
}

function Stick({angle,base,shade,band}:{angle:number,base:string,shade:string,band:string}){
 return <g transform={'translate(192 225) rotate('+angle+') translate(0 -130)'}>
  <path d="M-16-52l9-20q7-6 14 0l9 20v119h-32Z" fill={base}/>
  <rect x="-21" y="-52" width="42" height="126" rx="7" fill={shade}/>
  <rect x="-21" y="-52" width="34" height="124" rx="7" fill={base}/>
  <path d="M-21-37h42v91h-42Z" fill={band}/>
  <path d="M-21-30h42m-42 77h42" stroke={shade} strokeWidth="4"/>
  <ellipse cy="9" rx="10" ry="22" fill={base}/>
  <path d="M-12-45h18M-12 64h18" stroke="white" opacity=".45" strokeLinecap="round" strokeWidth="4"/>
 </g>
}

export function Crayons(){
 return <><Studio color="green" floor={156}/><Shadow y={187} width={92}/>
  <Stick angle={-43} base="#ff625c" shade="#c94047" band="#ffb9ad"/>
  <Stick angle={0} base="#ffc530" shade="#dd8918" band="#ffe797"/>
  <Stick angle={43} base="#5299fc" shade="#315eae" band="#afdffe"/>
 </>
}

export function YellowFlower(){
 return <Sky>
  <Cloud x={25} y={25}/><Cloud x={273} y={70} scale={1.3}/><Park/>
  <path d="M192 107Q200 143 189 202" stroke="#358865" strokeWidth="10" fill="none" strokeLinecap="round"/>
  <path d="M192 185Q136 184 122 134Q186 132 192 185" fill="#4aa866"/>
  <path d="M196 167Q204 124 267 123Q249 171 196 167" fill="#218568"/>
  <path d="M193 184l-49-35m50 19 51-31" stroke="#84c966" strokeWidth="5" fill="none" strokeLinecap="round"/>
  <g transform="translate(192 78)">
   {Array.from({length:16},(_,i)=><path key={i} transform={'rotate('+i*22.5+')'} d="M-12-24Q-19-58 0-68Q19-58 12-24Z" fill={i%2?'#ffcf37':'#ffb121'}/>)}
   <circle r="39" fill="#ec8f1b"/><circle r="34" fill="#9b582c"/><circle r="29" fill="#b66a2f"/>
   {Array.from({length:16},(_,i)=><circle key={i} r="2.5" cy="-23" transform={'rotate('+i*22.5+')'} fill="#804123"/>)}
   {Array.from({length:10},(_,i)=><circle key={i} r="2.5" cy="-14" transform={'rotate('+i*36+')'} fill="#8c4b2b"/>)}
   <circle r="5" fill="#8c4b2b"/>
  </g>
 </Sky>
}

export function Cap(){
 return <><Studio color="cream" floor={143}/><Shadow width={144} y={171}/>
  <path d="M66 139C60-2 273-4 266 135L178 165Q102 165 66 139" fill="#3262c7"/>
  <path d="M68 130C63 56 139 7 209 48Q119 34 127 152Z" fill="#447ce6"/>
  <path d="M188 39C243 43 266 83 266 135L165 151Q148 86 188 39Z" fill="#599ffe"/>
  <path d="M182 38Q117 57 109 139M179 39Q161 76 165 143" stroke="#294fae" opacity=".5" strokeWidth="3" strokeDasharray="5 4" fill="none"/>
  <ellipse cx="174" cy="38" rx="12" ry="7" fill="#2654ac"/>
  <path d="M156 155L262 125Q333 144 330 158Q332 184 156 155Z" fill="#27489a"/>
  <path d="M155 150L263 122Q329 134 331 152Q320 169 155 150Z" fill="#4386ec"/>
  <path d="M222 70l8 15 17 2-12 12 3 17-16-8-15 8 3-17-13-12 17-2Z" fill="#fff4de"/>
  <path d="M274 130q35 8 40 17" stroke="#8cc1ff" strokeWidth="4" strokeLinecap="round" fill="none"/>
  <circle cx="143" cy="82" r="5" fill="#315bb1"/>
 </>
}
