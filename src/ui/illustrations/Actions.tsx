import {Cloud,Shadow,Sky,Studio} from './Backdrop'

export function RingingBell(){
 return <>
  <Studio color="green" floor={175}/>
  <Shadow y={192} width={120}/>
  <path d="M106 0h177v17H106Z" fill="#845337"/>
  <path d="M106 0h174v10H106Z" fill="#b7784c"/>
  <rect x="184" y="4" width="16" height="32" rx="8" fill="#614661"/>
  <circle cx={192} cy={12} r={4} fill="#bc9bb3"/>
  <g transform="rotate(13 192 29)">
    <circle cx={192} cy={42} r={14} fill="none" stroke="#de8a29" strokeWidth="11"/>
    <path d="M127 140c0-20 16-11 16-58q1-41 48-41 48 0 49 42 0 38 18 50l2 11Z" fill="#c97325"/>
    <path d="M127 140c0-20 16-11 16-58q1-41 48-41 36 6 37 40 2 34 12 56Z" fill="#ffba3f"/>
    <path d="M153 107q5-12 5-29 2-16 16-21" stroke="#ffe884" strokeWidth={10} strokeLinecap="round" fill="none"/>
    <path d="M139 112q49-10 105 0" fill="none" stroke="#f39121" strokeWidth="5"/>
    <ellipse cx="192" cy="144" rx="74" ry="15" fill="#8e4528"/>
    <path d="M193 130l11 28" stroke="#783a26" strokeWidth={8}/>
    <circle cx={204} cy={156} r={16} fill="#c6682f"/>
    <path d="M118 144q76-18 148-1" stroke="#ef9632" strokeWidth={17} fill="none" strokeLinecap="round"/>
    <path d="M119 141q76-18 146-1" stroke="#ffd358" strokeWidth={11} fill="none" strokeLinecap="round"/>
  </g>
  <g stroke="#5285bd" strokeLinecap="round" strokeWidth={6} fill="none">
    <path d="M92 80q-17 15-16 40m-6-58q-27 19-24 57M282 100q17 20 9 43m17-51q22 25 11 60"/>
  </g>
  <path d="m276 34 4 14 13 3-13 5-4 14-4-14-14-5 14-3Z" fill="#fff"/>
 </>
}

export function Launch(){
 return <Sky type="clear">
  <Cloud x={12} y={50} scale={.84}/><Cloud x={270} y={83} scale={.95}/>
  <Cloud x={293} y={18} scale={.45}/><Cloud x={54} y={137} scale={.66}/>
  <g strokeLinecap="round" stroke="#f5fbff" strokeWidth={3} opacity=".85">
   <path d="M112 72v54m15-41v19m123 5v33m15-13v41M94 111v6"/>
  </g>
  <path d="M86 216q-12-28 23-30 5-22 39-15 21-53 44-55 29 25 42 57 36-9 47 27 17-1 23 16Z" fill="#c2defa"/>
  <path d="M179 125q0 21-14 50-19-3-29 15-25-8-39 7-35-11-46 19h274q5-27-48-23-13-21-45-7-3-16-14-21l-15-42" fill="#f7fcff"/>
  <path d="M174 115q-14 21 17 70 32-46 18-70" fill="#ff812e"/>
  <path d="M182 116q-11 23 10 51 18-33 10-52" fill="#ffdd54"/>
  <path d="M189 117q-7 11 3 30 8-21 3-30" fill="#fffde0"/>
  <path d="M179 100h26l8 23h-42Z" fill="#4b5790"/>
  <path d="M162 77q-31 11-24 55l21-21 12-2Zm60 0q31 11 24 55l-21-21-12-2Z" fill="#e64a53"/>
  <path d="M192 9q-53 38-23 103h46q30-65-23-103" fill="#d5e1ff"/>
  <path d="M192 9q-53 38-23 103h28q26-65-5-103" fill="#fff"/>
  <path d="M192 9q-20 14-26 33h52q-5-18-26-33" fill="#ff605d"/>
  <circle cx={192} cy={68} r={18} fill="#47528b"/>
  <circle cx={192} cy={68} r={13} fill="#5cc4ef"/>
  <path d="m182 70 12-12m-5 18 12-12" stroke="#bdf4ff" strokeWidth={4} strokeLinecap="round"/>
  <rect x={168} y={104} width={48} height={9} rx={4.5} fill="#ff645e"/>
  <path d="M0 207q22-17 47 1 12-21 36-3 26-16 38 9h124q15-26 34-11 24-20 47-3 16-31 58-7v23H0Z" fill="#e2eeff"/>
 </Sky>
}

export function LaughingBaby(){
 return <>
  <Studio color="peach" floor={178}/>
  <ellipse cx="192" cy="192" rx="118" ry="15" fill="#ce886d" opacity=".25"/>
  <path d="M121 185q-13-40 15-60l37-12h41q59 7 53 73-77 23-146-1" fill="#4e95d3"/>
  <path d="M120 186q-12-41 15-60l24-9q21 31 61 4l12 3q28 16 22 65-79 17-134-3Z" fill="#69bceb"/>
  <path d="m161 140-5 53m66-53 8 53" stroke="#3783c9" strokeWidth={4} fill="none"/>
  <path d="M152 131h82q-1 51-43 50-33-1-39-50" fill="#fffcf4"/>
  <path d="M181 160q3-10 10-4 8-6 11 3 1 6-11 13-11-7-10-12" fill="#ff8463"/>
  <g transform="rotate(-5 192 85)">
   {[123,261].map(x=><g key={x}>
     <circle cx={x} cy={95} r={16} fill="#eeaa7f"/>
     <circle cx={x} cy={95} r={8} fill="#db835d"/>
   </g>)}
   <path d="M124 85q1-65 65-65 66 0 70 59 14 46-33 63-33 16-73-1-41-17-29-56" fill="#f6b487"/>
   <path d="M124 85q1-65 65-65 55 0 61 59 6 44-33 58-43 14-71-5-33-18-22-47" fill="#ffca9d"/>
   <path d="M165 31c25-28 60-10 44 11q-11 9-16-2" stroke="#83513c" strokeWidth={8} fill="none" strokeLinecap="round"/>
   {[160,222].map((x,i)=><g key={x}>
     <ellipse cx={x+(i===0?-10:10)} cy={100} rx={13} ry={8} fill="#f89078" opacity=".88"/>
     <path d={'M'+(x-10)+' 84q10-16 20 0'} stroke="#663b37" strokeWidth={6} strokeLinecap="round" fill="none"/>
     <path d={'M'+(x-7)+' 63q6-5 14-3'} stroke="#aa6d54" strokeWidth={4} strokeLinecap="round" fill="none"/>
   </g>)}
   <path d="M185 91q6 5 13 0" stroke="#da8564" strokeWidth="3" strokeLinecap="round" fill="none"/>
   <path d="M164 100q25 6 54 0c1 39-51 39-54 0" fill="#803844"/>
   <path d="M175 123q16-17 34-1-16 15-34 1" fill="#f16f77"/>
   <rect x="180" y="102" width="10" height="8" rx={2} fill="#fff"/>
   <rect x="191" y="102" width="10" height="8" rx={2} fill="#fff"/>
  </g>
  <g stroke="#ef8657" strokeWidth={6} strokeLinecap="round">
   <path d="m74 64 13 11m-30 13 22 2m219-32 11-16m-4 32 23-6"/>
  </g>
 </>
}
