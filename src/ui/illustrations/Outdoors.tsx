import {useId} from 'react'
import {Sky,Cloud,Park,Tree,Shadow,Sun} from './Backdrop'

export function Tennis(){
 const id=useId()
 return <>
  <rect width="384" height="216" fill="#6cc7b6"/>
  <path d="M0 76h384M298 0v216" stroke="#edfdec" strokeWidth={6}/>
  <path d="M298 0h86v216h-86Z" fill="#3285b3" opacity=".36"/>
  <g transform="translate(211 79) rotate(48)">
   <ellipse cy={4} rx={48} ry={64} fill="#197e77" opacity=".27"/>
   <path d="M-33 48L0 102l34-54M0 100v53" stroke="#184d6e" fill="none" strokeWidth={8} strokeLinejoin="round"/>
   <rect x={-10} y={101} width="20" height="60" rx="4" fill="#203e59"/>
   <path d="M-9 107l18 6m-18 4 18 6m-18 4 18 6m-18 4 18 6m-18 4 18 6" stroke="#486785" strokeWidth="4"/>
   <defs><pattern id={id} width="10" height="10" patternUnits="userSpaceOnUse">
    <path d="M0 0H10M0 0V10" fill="none" stroke="#fffeea" strokeWidth="2.7"/>
   </pattern></defs>
   <ellipse rx={48} ry={64} fill={'url(#'+id+')'} stroke="#164f66" strokeWidth={10}/>
   <path d="M-45 22Q-59-31-22-57M31 48q17-19 17-48" stroke="#ef7254" fill="none" strokeWidth={8} strokeLinecap="round"/>
  </g>
  <ellipse cx={247} cy={183} rx={36} ry={9} fill="#317f80" opacity=".4"/>
  <circle cx={248} cy={157} r={27} fill="#d9ed4c"/>
  <path d="M224 148Q248 154 242 183m11-52q-2 23 22 24" fill="none" stroke="#ffffe8" strokeWidth="4"/>
 </>
}
export function Butterfly(){
 return <>
  <Sky/><Cloud x={8} y={36} scale={1.15}/><Cloud x={283} y={14} scale={.76}/><Park/>
  <path d="M0 121Q84 179 80 130t68-50" fill="none" stroke="#5478a6" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="4 9"/>
  <g transform="translate(199 77) rotate(14)">
   {[-1,1].map(side=><g key={side} transform={'scale('+side+' 1)'}>
    <path d="M4-6C45-87 102-49 48-1 86 29 29 74 3 13Z" fill="#594582"/>
    <path d="M8-10C39-63 85-47 44-9L12 2ZM10 8l33-6C71 26 22 51 10 8Z" fill="#f89b4a"/>
    <path d="M18-6l30-24M21 12l19 9" stroke="#c76f57" strokeWidth={3} strokeLinecap="round"/>
    <path d="M2-12q3-18 15-18" stroke="#443861" strokeWidth={3} fill="none"/>
    <circle cx="17" cy="-30" r="3" fill="#443861"/>
    <circle cx="45" cy="-41" r="4" fill="#fff1bf"/>
   </g>)}
   <rect x="-5" y="-18" width="10" height="45" rx="5" fill="#443861"/>
  </g>
  {[[49,170],[123,148],[213,180],[306,126],[350,160]].map(([x,y],i)=><g key={x} transform={'translate('+x+' '+y+')'}>
    <path d="M0 0v66" stroke="#459466" strokeWidth="4"/>
    <path d="M0 33q-17 0-22-19 23 0 22 19M0 44q7-22 26-17-3 17-26 17" fill="#479e6d"/>
    {[0,72,144,216,288].map(a=><ellipse key={a} cy="-11" rx="8" ry="12" fill={i%2===0?'#fff7ed':'#ff9baa'} transform={'rotate('+a+')'}/>)}
    <circle r="7" fill="#ffbf4a"/>
  </g>)}
 </>
}
export function Bench(){
 return <>
  <Sky/><Cloud x={152} y={18} scale={1.24}/><Park/>
  <Tree x={104} y={173} scale={1.48}/>
  <Shadow x={244} y={175} width={109}/>
  <path d="M188 172V92M302 172V92m-96 40v30m79-30v30" stroke="#52536a" strokeWidth="9" strokeLinecap="round"/>
  {[86,103,120,137].map(y=><rect key={y} x={162} y={y} width="166" height="14" fill={y===137?'#ae5c39':'#e99454'} rx="4"/>)}
  <path d="M162 140h166" stroke="#ffc57f" strokeWidth="6" strokeLinecap="round"/>
  <path d="M171 137v-15h19m128 15v-15h-19" stroke="#55566c" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
 </>
}
export function Bike(){
 return <>
  <Sky/><Park/><Tree x={23} y={127}/><Tree x={345} y={122} scale={.92}/>
  <path d="M0 75h384M0 106h384" stroke="#d37854" strokeWidth="15"/>
  {Array.from({length:11},(_,i)=><path key={i} d={'M'+(i*36+4)+' 125V59l9-10 9 10v66Z'} fill="#e9a271"/>)}
  <path d="M0 160h384v60H0Z" fill="#f2d59e"/>
  <Shadow x={194} y={184} width={137}/>
  {[120,264].map(x=><g key={x} transform={'translate('+x+' 139)'}>
     <circle r="44" stroke="#2e4056" strokeWidth="9" fill="#f8fcfc" fillOpacity=".68"/>
     {[0,30,60,90,120,150].map(a=><path key={a} d="M0-40V40" transform={'rotate('+a+')'} stroke="#a7b1c1" strokeWidth={1.4}/>)}
     <circle r={7} fill="#40556b"/>
  </g>)}
  <path d="M150 61l30 78H120l42-57 77-3-59 60m84 0-39-89" fill="none" stroke="#ed3e4b" strokeWidth="8" strokeLinejoin="round" strokeLinecap="round"/>
  <path d="M135 60h35m57-5-7-14h31l6-6" stroke="#374153" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
  <circle cx="180" cy="139" r="14" fill="#475167"/>
  <path d="M180 139l12 15h11" fill="none" stroke="#b3c3d2" strokeLinecap="round" strokeWidth="5"/>
 </>
}
export function Bus(){
 return <>
  <Sky/><Sun x={91} y={47} scale={.69}/><Cloud x={182} y={19} scale={1.07}/>
  <path d="M0 146V82h22V46h53V96h63V76h44v55h50V69h22v31h47V59h32v18h60v94H0Z" fill="#92b1cf" opacity=".76"/>
  <path d="M0 136h384v23H0Z" fill="#d2e0e3"/>
  <path d="M0 158h384v66H0Z" fill="#687d96"/>
  <path d="M-8 197h400" stroke="#ffe5a7" strokeWidth={6} strokeDasharray="46 26"/>
  <g transform="translate(321 45)">
   <path d="M0 12v99" stroke="#32485d" strokeWidth="6"/>
   <circle r="27" fill="#3266b4"/>
   <rect x="-15" y="-12" width="30" height="24" rx="5" fill="#fff"/>
   <rect x="-12" y="-8" width="24" height="10" rx="2" fill="#3266b4"/>
   <path d="M-9 10v4m18-4v4" stroke="#fff" strokeWidth="5" strokeLinecap="round"/>
   <path d="M-10 7h3M7 7h3" stroke="#3266b4" strokeWidth="3"/>
  </g>
  <Shadow x={145} y={172} width={140}/>
  <path d="M45 57h188q27 0 30 24l9 55v15q0 8-8 8H40q-13 0-13-13V78q1-21 18-21Z" fill="#ffcf46"/>
  <path d="M27 135h245v16q0 8-8 8H40q-13 0-13-13Z" fill="#ed942c"/>
  {[39,81,123,165].map(x=><rect key={x} x={x} y={70} width="36" height="41" rx="6" fill="#345573"/>)}
  <path d="M215 70h30q9 0 11 12l5 30h-46Z" fill="#345573"/>
  <path d="M61 74L46 92m60-17L89 96m145-22-11 13" stroke="#6291aa" strokeLinecap="round" strokeWidth="5"/>
  <path d="M28 124h182M23 146h26m202 1h26" stroke="#4a4e61" strokeWidth={7} strokeLinecap="round"/>
  <rect x="250" y="121" width="19" height="12" rx="4" fill="white"/>
  {[78,216].map(x=><g key={x}><circle cx={x} cy={155} r={22} fill="#383e4c"/><circle cx={x} cy={155} r={11} fill="#b9cadc"/></g>)}
 </>
}
