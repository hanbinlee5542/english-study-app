import {useId} from 'react'
import {Studio,Shadow} from './Backdrop'

function Drop({x,y,size=1}:{x:number,y:number,size?:number}){
 return <g transform={'translate('+x+' '+y+') scale('+size+')'}>
  <path d="M0-16C-3-9-12-1-12 6a12 12 0 0 0 24 0C12-2 4-8 0-16" fill="#299cdd"/>
  <path d="M0-16Q-3-9-10 2C-14 15 8 17 9 6Q10-1 0-16Z" fill="#61d1f7"/>
  <path d="M-3-4Q-10 4-6 8" fill="none" stroke="white" strokeWidth="3.5" strokeLinecap="round"/>
 </g>
}

export function LeakingFaucet(){
 const id=useId()
 const silver='url(#'+id+')'
 return <>
  <defs>
   <linearGradient id={id}>
    <stop stopColor="#7995bc"/><stop offset=".22" stopColor="#eff8ff"/><stop offset=".56" stopColor="#b2c7e0"/><stop offset="1" stopColor="#6e87ad"/>
   </linearGradient>
  </defs>
  <rect width="384" height="216" fill="#c0edeb"/>
  <path d="M0 32H384M0 95H384M33 0V160M127 0V160M221 0V160M315 0V160" fill="none" stroke="#e7fbf7" strokeWidth="4"/>
  <path d="M0 155H384V216H0Z" fill="#fdf4df"/>
  <ellipse cx="244" cy="205" rx="140" ry="36" fill="#d0dce4"/>
  <ellipse cx="249" cy="209" rx="134" ry="33" fill="#9bb9d1"/>
  <ellipse cx="249" cy="216" rx="135" ry="28" fill="#e5f6ff"/>
  <Shadow x={114} y={168} width={67}/>
  <rect x="65" y="153" width="81" height="16" rx="7" fill="#7387ab"/>
  <rect x="66" y="149" width="79" height="14" rx="7" fill={silver}/>
  <path d="M101 101H205Q250 101 250 122" stroke="#677e9d" strokeWidth="32" fill="none"/>
  <path d="M101 96H209Q250 96 250 120" stroke="#b3cbe0" strokeWidth="29" fill="none"/>
  <path d="M132 89H212Q240 89 250 102" stroke="#f4fdff" strokeWidth="6" fill="none" strokeLinecap="round"/>
  <rect x="78" y="58" width="55" height="97" rx="9" fill={silver}/>
  <rect x="79" y="69" width="53" height="8" fill="#627ca0" opacity=".7"/>
  <rect x="78" y="46" width="55" height="21" rx="6" fill={silver}/>
  <path d="M101 59H169Q178 58 181 51L188 33Q190 27 182 28L98 39Q85 40 84 48T101 59" fill="#6d86ab"/>
  <path d="M99 52H169L188 32Q190 25 181 26L96 36Q86 37 84 46T99 52" fill="#e5f4ff"/>
  <circle cx="105" cy="57" r="5" fill="#ef7470"/>
  <rect x="230" y="112" width="40" height="13" rx="4" fill={silver}/>
  <rect x="234" y="124" width="32" height="4" rx="2" fill="#5b7090"/>
  <ellipse cx="250" cy="194" rx="38" ry="6.5" fill="#7ac6ee"/>
  <ellipse cx="250" cy="193" rx="26" ry="4" stroke="white" strokeWidth="2.5" fill="none"/>
  <Drop x={250} y={155} size={.96}/>
  <path d="M221 177l-8-6m69 6 9-8" stroke="#36a5db" strokeWidth="5" strokeLinecap="round"/>
  <path d="M293 49v20m-10-10h20M271 37v9m-4-4h8" stroke="white" strokeWidth="4.5" strokeLinecap="round"/>
 </>
}

export function CrackedScreen(){
 const id=useId()
 return <>
  <Studio color="lilac" floor={154}/><Shadow y={186} width={104}/>
  <defs><linearGradient id={id} x1=".15" y1=".15" x2=".75" y2=".85"><stop stopColor="#74b7fa"/><stop offset=".48" stopColor="#5264bb"/><stop offset="1" stopColor="#27345e"/></linearGradient></defs>
  <g transform="translate(192 108) rotate(14)">
   <rect x="-53" y="-92" width="113" height="188" rx="19" fill="#7772a1"/>
   <rect x="-55" y="-94" width="110" height="187" rx="18" fill="#222b4f"/>
   <rect x="-48" y="-87" width="96" height="171" rx="12" fill={'url(#'+id+')'}/>
   <rect x="-57" y="-55" width="3" height="34" rx="1.5" fill="#414b76"/>
   <rect x="-18" y="-90" width="36" height="10" rx="5" fill="#222b4f"/>
   <rect x="-8" y="-86" width="16" height="2.5" rx="1.25" fill="#525481"/>
   <path fill="white" d="M-40-68h32L-40-31Z" opacity=".17"/>
   <path d="m13-14-27-19-9-25-22-24M13-14l7-30-5-16 13-26M13-14l21-12 13-5M13-14l24 11 10 17M13-14l-9 34 22 23-7 41M13-14l-28 17-18 38-15 6M13-14l-22 1-19-10-20 8M-15 3l-23-2-10 12M4 20l-12 2-13 21 3 23-11 17m55-40 21-8M-14-33l7-18-6-21" stroke="#e4f8ff" strokeWidth="2.5" fill="none" strokeLinejoin="round"/>
   <path d="M-14-33 4-39 20-44 34-26 37-3 26 7 4 20-15 3-9-13Zm15 11 7-6 11 4 5 8-6 9-12 2-7-7Z" stroke="#badbfa" strokeWidth="1.25" fill="none"/>
   <path d="m14-33 2 13 15-5-11 11 12 6-16-2-6 17-2-15-13 3 12-10-11-10 15 6Z" fill="white"/>
   <rect x="-15" y="74" width="30" height="3" rx="1.5" fill="white" opacity=".8"/>
  </g>
  <path d="M285 76l18-13m-11 36 20 2m-35-47 5-16" stroke="#ef7059" strokeWidth="6" strokeLinecap="round"/>
 </>
}
export function OverflowingGlass(){
 return <>
  <Studio color="peach" floor={138}/><Shadow y={179} width={140}/>
  <path fill="#8ad7f9" d="M138 163Q88 164 90 175C45 186 109 198 175 192S280 199 282 189C324 186 322 166 257 171Q237 148 138 163"/>
  <path stroke="#e1fbff" strokeLinecap="round" fill="none" strokeWidth="4" d="M101 184q25 6 67 3m89-10q13-2 25 2"/>
  <path d="M121 61L133 165C136 190 244 191 252 166L263 61" fill="#96c8da" stroke="#e6f8fe" strokeWidth="6" strokeLinejoin="round"/>
  <path fill="#3fb7ec" d="M124 61L135 154C138 178 245 179 249 154L260 61Z"/>
  <path fill="#7bd9f2" d="M125 66Q185 101 240 70L231 157Q187 176 135 154Z"/>
  <ellipse cx="192" cy="61" rx="71" ry="19" fill="#bbf6fc" stroke="#f2fdff" strokeWidth="6"/>
  <path d="M125 60Q137 49 161 53Q198 43 219 53C269 42 282 74 269 106C264 119 273 131 262 138C251 143 247 129 251 117Q258 78 234 82Q194 95 143 79C125 74 127 102 120 122Q113 134 108 123C104 115 118 85 113 78Q111 67 125 60" fill="#39b6e9"/>
  <path d="M113 102C125 72 124 73 144 74Q207 90 248 73Q265 73 262 96C275 53 251 61 227 52Q208 40 220 18Q197 27 195 47Q182 45 173 29Q156 47 149 43Q133 41 124 31Q117 46 126 55Q107 56 113 102" fill="#7fe3ff"/>
  <path d="M119 95q-1-37 23-34m7 1 15 3m42 7q19-1 26-5m21-1q13 2 12 19m-5 24-1 7M150 97l4 38" stroke="#fff" opacity=".87" strokeWidth="6" strokeLinecap="round" fill="none"/>
  <Drop x={105} y={151} size={.55}/><Drop x={267} y={156} size={.46}/>
  <Drop x={91} y={48} size={.48}/><Drop x={253} y={25} size={.45}/>
  <circle cx="188" cy="122" r="6" stroke="#e7fcff" fill="none" strokeWidth="3"/>
  <circle cx="213" cy="103" r="3" fill="#e7fcff"/>
 </>
}

export function CandleFlame(){
 const id=useId()
 return <>
  <defs><radialGradient id={id} cx=".5" cy=".32" r=".62">
   <stop stopColor="#fff38a"/><stop offset=".28" stopColor="#de8c68"/><stop offset=".73" stopColor="#714984"/><stop offset="1" stopColor="#343768"/>
  </radialGradient></defs>
  <rect width="384" height="216" fill={'url(#'+id+')'}/>
  <path d="M0 162h384v54H0Z" fill="#302753" opacity=".6"/>
  <ellipse cx="192" cy="182" rx="125" ry="18" fill="#ffb363" opacity=".22"/>
  <ellipse cx="192" cy="181" rx="89" ry="14" fill="#241c4f" opacity=".37"/>
  <path d="M112 168Q119 191 192 191T272 168Z" fill="#a55245"/>
  <ellipse cx="192" cy="168" rx="80" ry="16" fill="#f9a850"/>
  <ellipse cx="192" cy="167" rx="66" ry="10" fill="#cb7341"/>
  <path d="M150 98V161C150 178 234 178 234 161V98Z" fill="#ffad63"/>
  <path d="M150 99V160Q151 171 205 169V100Z" fill="#ffdf8f"/>
  <path d="M164 101v36m12-33v9m38-12v25" stroke="#fff2b1" strokeLinecap="round" strokeWidth="9"/>
  <ellipse cx="192" cy="97" rx="42" ry="11" fill="#fffabe"/>
  <ellipse cx="192" cy="98" rx="20" ry="6" fill="#ffce53"/>
  <path d="M192 98Q196 81 186 72" stroke="#733b36" strokeWidth="5" fill="none" strokeLinecap="round"/>
  <path d="M188 84C164 82 160 58 175 48Q175 53 183 53C174 25 207 35 214 10C225 28 197 36 212 54Q215 50 215 43C228 64 214 87 188 84" fill="#ff832a"/>
  <path d="M189 83C172 76 181 60 191 52Q195 33 209 26C198 46 225 80 189 83Z" fill="#ffda32"/>
  <path d="M189 84Q176 79 193 69Q196 66 196 58C209 76 201 86 189 84" fill="#fffad1"/>
  <path d="M145 69q-8-12-2-25m99 33 12-21m-10-21 10-8m-106 0-6-8m123 72 10-4" fill="none" stroke="#ffda90" strokeWidth="5" strokeLinecap="round"/>
  <g fill="#fff4ae"><circle cx="121" cy="85" r="3"/><circle cx="272" cy="52" r="3"/><circle cx="114" cy="36" r="2"/></g>
 </>
}

export function ParcelScale(){
 return <>
  <Studio color="green" floor={151}/><Shadow y={187} width={117}/>
  <path d="M110 135L96 175Q94 189 107 189H277Q290 189 288 175L274 135Z" fill="#303d62"/>
  <path d="M110 131 96 172Q93 182 107 182H277Q291 182 288 172L274 131Z" fill="#526895"/>
  <rect x="155" y="150" width="78" height="27" rx="6" fill="#243455"/>
  <rect x="159" y="153" width="70" height="20" rx="3" fill="#9cf1d3"/>
  <path d="M176 157h8v6h-8v6h8m7 0h1m16-12h-8v6h8v6h-8" fill="none" stroke="#21746f" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>
  <circle cx="127" cy="163" r="7" fill="#f9a071"/><circle cx="258" cy="163" r="7" fill="#a3c7ff"/>
  <rect x="77" y="119" width="230" height="23" rx="7" fill="#8b9cb7"/>
  <rect x="76" y="114" width="232" height="19" rx="7" fill="#e6eef9"/>
  <path d="M103 123h178" stroke="#c5d4e8" strokeWidth="5" strokeLinecap="round"/>
  <path d="M111 42 149 23H270L243 42Z" fill="#ffd58d"/>
  <path d="M242 42 270 23V107L242 124Z" fill="#ac6938"/>
  <path d="M111 42H243V124H111Z" fill="#e6a456"/>
  <path d="M111 42H236V117H111Z" fill="#f4b866"/>
  <path d="M157 42 193 23H222L186 42V82L181 79 176 82 170 79 164 82 157 79Z" fill="#ffebb1"/>
  <path d="M157 42h30" stroke="#f7d996" strokeWidth="3"/>
  <rect x="122" y="87" width="53" height="23" rx="3" fill="#fff8eb"/>
  <path d="M129 93v11m4-11v11m8-11v11m8-11v11m5-11v11m7-11v11m6-11v11" stroke="#71564d" strokeWidth="2.5"/>
  <path d="M198 107h29m-23-7V87l-4 5m4-5 4 5m12 8V87l-4 5m4-5 4 5" fill="none" stroke="#ae6c39" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
 </>
}
