import {Shadow,Studio} from './Backdrop'

export function BoilingSoup(){
 return <>
  <Studio color="cream" floor={132}/>
  <Shadow y={185} width={140}/>
  <ellipse cx={192} cy={173} rx={117} ry={20} fill="#55618a"/>
  <ellipse cx={192} cy={169} rx={115} ry={18} fill="#303a63"/>
  {[137,162,190,219,246].map((x,i)=><g key={x} transform={'translate('+x+' '+(176-Math.abs(i-2)*3)+')'}>
    <path d="M0 0C-11-3-10-15 1-25C-1-16 14-11 9-4Q5 1 0 0" fill="#ffa23c"/>
    <path d="M0 0q-5-4 2-13Q12-1 0 0" fill="#ffef99"/>
  </g>)}
  <path d="M116 109H77q-12-2-14-14H115M266 109h42q12-2 14-14h-57" fill="none" stroke="#a83b40" strokeWidth="10" strokeLinejoin="round"/>
  <path d="M96 85h192l-7 60q-3 23-89 24t-89-24Z" fill="#c54246"/>
  <path d="M98 88h173l-6 54q-1 18-73 20t-89-21Z" fill="#fa6653"/>
  <path d="M124 116l3 23q1 7 21 10" stroke="#ff9683" strokeWidth="9" fill="none" strokeLinecap="round"/>
  <ellipse cx="192" cy="86" rx="98" ry="26" fill="#fff5dc"/>
  <ellipse cx="192" cy="86" rx="91" ry="21" fill="#a84336"/>
  <ellipse cx="192" cy="90" rx="88" ry="16" fill="#ff9b24"/>
  <path d="M116 88q14-6 28-3m69 15q30 1 45-9" stroke="#ffda55" strokeWidth="4" fill="none" strokeLinecap="round"/>
  {[[132,90,6],[161,84,12],[183,97,5],[206,83,9],[241,90,6],[184,68,6],[221,58,5],[159,44,4]].map(([x,y,r])=><g key={x}>
   <circle cx={x} cy={y} r={r} fill="#ffcc52" stroke="#f99028" strokeWidth="1.7"/>
   <path d={'M'+(x-r*.55)+' '+y+'q0 '+(-r*.6)+' '+(r*.62)+' '+(-r*.6)} stroke="white" strokeWidth={r*.32} fill="none" strokeLinecap="round"/>
  </g>)}
  <path d="M140 95q-10-17 11-3q1 5-11 3m69 1q3-15 17-8q-7 8-17 8" fill="#579646"/>
  <path d="M179 84l10-7 7 9-10 6Zm43-2 8-7 10 5-8 6Z" fill="#fd563a"/>
  <path d="M129 65c16-18-21-21-2-42m67 23c-9-9-5-14 1-20q6-7 1-15m59 53c12-17-20-21-4-39" fill="none" stroke="white" opacity=".92" strokeWidth={10} strokeLinecap="round"/>
 </>
}

export function ChargingPhone(){
 return <>
  <Studio color="lilac" floor={151}/>
  <Shadow x={183} y={177} width={129}/>
  <path d="M160 167v15q0 14 18 14h102q26 0 26-26v-44" stroke="#9891db" strokeWidth={12} fill="none"/>
  <path d="M160 163v17q0 13 18 13h102q24 0 24-25v-44" stroke="#faf8ff" strokeWidth={8} fill="none"/>
  <g transform="translate(112 15)">
   <rect x="4" y="1" width="96" height="156" rx="17" fill="#313559"/>
   <rect width="96" height="155" rx="17" fill="#4e547f"/>
   <rect x="6" y="6" width="84" height="143" rx="12" fill="#3d415e"/>
   <rect x="31" y="6" width="34" height="5" rx="2.5" fill="#20243d"/>
   <rect x="100" y="38" width="3" height="25" rx="1.5" fill="#292e4e"/>
   <circle cx={48} cy={78} r={34} fill="none" stroke="#62658c" strokeWidth="4"/>
   <circle cx={48} cy={78} r={34} fill="none" stroke="#62e8a9" strokeDasharray="148 80" transform="rotate(-90 48 78)" strokeWidth="4" strokeLinecap="round"/>
   <path d="M35 95H30V61H66V95H35M43 56h10v4H43Z" fill="#60e5ad"/>
   <path d="M53 60 37 82h9l-4 15 18-23h-9Z" fill="white"/>
   <path d="M34 139h28" stroke="#b6b9d1" strokeWidth="3" strokeLinecap="round"/>
   <rect x="37" y="155" width="22" height="12" rx="3" fill="#eeeefa"/>
   <rect x="36" y="155" width="23" height="4" rx="1" fill="#b3b1d6"/>
   <path d="M10 22q0-9 8-9H37L10 43Z" fill="#fff" opacity=".08"/>
  </g>
  <rect x="267" y="62" width="78" height="73" rx="12" fill="#b6a8ec"/>
  <rect x="264" y="58" width="78" height="73" rx="12" fill="#f8f8ff"/>
  <circle cx={303} cy={95} r={28} fill="#d3d3f5"/>
  <rect x="283" y="80" width="42" height="50" rx="10" fill="#aaa5d5"/>
  <rect x="281" y="76" width="42" height="49" rx="10" fill="white"/>
  <rect x="295" y="120" width="14" height="15" rx="4" fill="#f9faff"/>
  <path d="m307 83-14 20h8l-3 14 15-23h-8Z" fill="#7f70ec"/>
  <path d="m83 73-15-9m11 31H55m26 17-18 10" stroke="#9686ea" strokeWidth="5" strokeLinecap="round"/>
 </>
}

export function LadderAtWall(){
 return <>
  <rect width={384} height={216} fill="#f8dbc0"/>
  {[0,1,2,3,4,5].map(i=><path key={i} transform={'translate('+(i%2?-37:0)+' '+(i*27)+')'} stroke="#ffeddd" strokeWidth={3} fill="none" d="M0 0H430M18 0v27m76 0V0m76 0v27m76 0V0m76 0v27m76 0V0"/>)}
  <path fill="#d99172" d="M0 157h384v12H0Z"/>
  <path fill="#9dda88" d="M0 166h384v51H0Z"/>
  <path d="M-14 182v-53q16-28 40 1 12-30 38-10t22 60M304 183q-5-37 22-34 8-43 39-22 8-22 25-14v70" fill="#5eb882"/>
  <path d="M292 0h92v165h-20Z" opacity=".08" fill="#9b5040"/>
  <g transform="translate(251 27)">
   <rect width="76" height="92" rx="2" fill="#bc7758"/>
   <rect x="4" y="3" width="68" height="84" fill="#9dd3f3"/>
   <path d="M6 45 44 3h16L6 65Zm19 41 48-56v25L46 86" fill="#fff" opacity=".54"/>
   <path d="M38 0v92M0 43h76M-8 92h92" stroke="#fff6de" strokeWidth="7"/>
  </g>
  <Shadow x={155} y={192} width={73}/>
  <path d="M209 24 180 165 130 194M265 24 236 165 186 194" stroke="#8e4c32" opacity=".15" strokeWidth="11" strokeLinecap="round" fill="none"/>
  <g transform="translate(173 21) skewX(-21)">
    {[21,46,71,96,121,146].map(y=><g key={y}>
      <rect x="3" y={y} width="65" height="11" rx="2" fill="#99502d"/>
      <rect x="3" y={y} width="63" height="6" rx="1" fill="#ed9951"/>
    </g>)}
    {[0,60].map(x=><g key={x} transform={'translate('+x+' 0)'}>
      <rect width="14" height="173" rx="3" fill="#93462b"/>
      <rect width="10" height="170" rx="2" fill="#ce6c35"/>
      <path d="M1 3v157" stroke="#f9ae55" strokeWidth="3"/>
      <rect x="-1" y="165" width="16" height="8" rx="2" fill="#685069"/>
      {[24,49,74,99,124,149].map(y=><circle key={y} cx={6} cy={y} r={1.6} fill="#844327"/>)}
    </g>)}
  </g>
 </>
}

function Berry({x,y,angle=0}:{x:number,y:number,angle?:number}){
 return <g transform={'translate('+x+' '+y+') rotate('+angle+')'}>
  <path d="M0 27C-17 25-33 0-17-14Q-8-21 0-16Q9-21 17-15C35 0 13 26 0 27" fill="#c63753"/>
  <path d="M-2 24C-17 23-31-1-17-14Q-8-21 0-16Q9-21 16-14C29-2 11 22-2 24" fill="#f75359"/>
  <path d="M-17-5q0-7 7-7" stroke="#ff9892" strokeWidth="5" strokeLinecap="round" fill="none"/>
  {[[-11,2],[-6,10],[0,17],[3,4],[10,9],[14,-2],[6,-7],[-3,-6]].map(([x,y])=><ellipse key={x} cx={x} cy={y} rx="1.7" ry="2.5" fill="#ffe59c"/>)}
  <path d="M0-16q-11-11-20-6l11 7-7 6L0-13l9 7-2-8 14-4q-6-9-16-4l2-8-4-1Z" fill="#2c9965"/>
 </g>
}

export function StrawberryBasket(){
 return <>
  <Studio color="green" floor={138}/>
  <Shadow x={187} y={182} width={140}/>
  <path d="M91 115C101-20 262-23 274 115" stroke="#ad592e" strokeWidth={16} fill="none"/>
  <path d="M89 112C101-24 260-22 271 112" stroke="#f2a857" strokeWidth={10} fill="none"/>
  <ellipse cx={181} cy={111} rx={108} ry={28} fill="#994c2b"/>
  {[[107,92,-23],[151,79,18],[190,67,-19],[229,77,-10],[257,96,22],[143,101,-20],[219,99,10],[179,97,18]].map(([x,y,a])=><Berry key={x} x={x} y={y} angle={a}/>)}
  <path d="M77 109q108 30 211-1l-20 57q-86 41-174 1Z" fill="#ad5d2e"/>
  <path d="M80 107q90 26 207 0l-27 58q-100 33-165-1Z" fill="#f0a448"/>
  {[108,138,168,199,230,261].map((x,i)=><path key={x} d={'M'+x+' 124l'+(2.5-i)*4+' '+(i<1||i>4?'46':'53')} stroke="#c07330" strokeWidth={9}/>)}
  <path d="M88 137q92 27 190-2M94 154q85 27 178-1" fill="none" stroke="#ffd57a" strokeWidth="7"/>
  <path d="M80 111q94 25 206-2" fill="none" stroke="#b9602b" strokeWidth="17" strokeLinecap="round"/>
  <path d="M79 108q94 25 207-2" fill="none" stroke="#ffcd66" strokeWidth="13" strokeLinecap="round"/>
  <Berry x={297} y={170} angle={47}/>
 </>
}
