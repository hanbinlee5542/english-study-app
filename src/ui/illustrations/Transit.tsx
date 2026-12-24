import {Sky,Sun,Cloud,Studio,Shadow} from './Backdrop'

function Skyline({y}:{y:number}){
 return <g transform={'translate(0 '+y+')'}>
  {[31,19,45,21,35,16,41,20,23,49,34,27,39,20].map((h,i)=><g key={i} transform={'translate('+(i*29-9)+' '+(-h)+')'}>
   <rect width="28" height={h} rx="2" fill={i%2?'#81b1cd':'#9dcbe1'}/>
   <path d="M6 7h4m6 0h4m-14 6h4m6 0h4" fill="none" stroke="#ceeaf6" strokeWidth="3"/>
  </g>)}
 </g>
}

export function HoveringHelicopter(){
 return <Sky>
  <Cloud x={15} y={25} scale={.66}/><Cloud x={315} y={19} scale={.9}/>
  <Skyline y={185}/>
  <rect y={178} width="384" height="38" fill="#8a96b4"/>
  <ellipse cx="161" cy="195" rx="100" ry="13" stroke="#f6f7ff" strokeWidth="4" fill="#7c88af"/>
  <path d="M132 187l-5 16m64-16 5 16m-62-8h56" fill="none" stroke="#f6f7ff" strokeWidth="5"/>
  <Shadow y={189} width={135}/>
  <g stroke="#f4fdff" strokeLinecap="round" fill="none" strokeWidth="4" opacity=".95">
   <path d="M109 157q-16 14-62 11m18-13q14 2 24-5m139 8q17 16 72 12m-50-20q21 11 45 7"/>
   <path d="M41 31Q153 9 274 27M78 43q74 11 169-1"/>
  </g>
  <path d="M130 124l-13 20m85-24 7 24M76 136q7 11 21 11h137" fill="none" stroke="#283b61" strokeWidth="7" strokeLinecap="round"/>
  <path d="M163 31V56" stroke="#405278" strokeWidth="9"/>
  <rect x="49" y="29" width="228" height="7" rx="4" fill="#263858"/>
  <rect x="150" y="25" width="26" height="14" rx="7" fill="#4f5d7d"/>
  <rect x="135" y="48" width="59" height="23" rx="11" fill="#ee8832"/>
  <path d="M207 82 318 76 332 45H350L343 92 352 111H333L319 96 205 110Z" fill="#ea6e3e"/>
  <path d="M222 83 318 76 332 45H350L343 86 207 102Z" fill="#ffb637"/>
  <path d="M266 78l9 19m7-20 8 18" stroke="#fff3cb" strokeWidth="7"/>
  <circle cx="331" cy="78" r="22" stroke="#f2fcff" fill="#51607c" fillOpacity=".24" strokeWidth="3"/>
  <path d="m320 65 22 26m-24-2 26-22" stroke="#344765" strokeWidth="6" strokeLinecap="round"/>
  <circle cx="331" cy="78" r="6" fill="#fc5d53"/>
  <path d="M66 108Q78 62 130 57L188 57C252 57 261 115 208 129Q178 138 99 133Q61 132 66 108Z" fill="#e77a31"/>
  <path d="M67 106Q80 60 129 56H186C249 56 254 107 207 119Q160 131 77 121Q65 118 67 106Z" fill="#ffbe36"/>
  <path d="M72 99Q87 65 126 64H133V101Z" fill="#2d4771"/>
  <path d="M82 93Q94 69 126 68V94Z" fill="#4595b3"/>
  <path d="M93 89q10-11 24-15" fill="none" stroke="#bdeeff" strokeWidth="5" strokeLinecap="round"/>
  <rect x="144" y="64" width="43" height="36" rx="7" stroke="#2c4670" fill="#55a5bf" strokeWidth="5"/>
  <path d="M153 82l10-10m3 16 11-11" stroke="#a2ebef" strokeLinecap="round" strokeWidth="4"/>
  <path d="M199 76h15m-15 9h15m-15 9h15" stroke="#ac6537" strokeWidth="3.5" strokeLinecap="round"/>
  <path d="M147 110h11" stroke="#455372" strokeWidth="4.5" strokeLinecap="round"/>
  <ellipse cx="77" cy="111" rx="7" ry="5" fill="#fff6d2"/>
 </Sky>
}

export function DockingShip(){
 return <Sky>
  <Sun x={308} y={45} scale={.72}/><Cloud x={17} y={17} scale={.74}/><Cloud x={217} y={45} scale={.63}/>
  <Skyline y={145}/>
  <path d="M0 134h384v82H0Z" fill="#39adcc"/>
  <path d="M0 182Q40 169 95 183T200 182T343 182T392 182V216H0Z" fill="#3395be"/>
  <path d="M-5 158Q34 132 86 158L50 173L-5 163Z" fill="#cff9fc"/>
  <path d="M70 124V80H194L224 118Z" fill="#d6e8f0"/>
  <path d="M91 83V51H180V83Z" fill="#fffbea"/>
  <path d="M90 54h97" stroke="#33466c" strokeWidth="7" strokeLinecap="round"/>
  <path d="M135 50V17" stroke="#495278" strokeWidth="4"/>
  <path d="M135 16H104L113 23L104 30H135Z" fill="#f0514d"/>
  <path fill="#458fb5" d="M97 60h18v14H97ZM120 60h23v14h-23ZM148 60h23v14h-23Z"/>
  <rect x="59" y="79" width="148" height="37" rx="5" fill="#fffbee"/>
  {[74,100,126,152,178].map(x=><rect key={x} x={x} y={88} width={17} height={13} rx="3" fill="#385885"/>)}
  <path d="M44 121V103H32V120M210 118V95H244V119" stroke="#496684" strokeWidth="4" fill="none"/>
  <path d="M29 110L155 111L256 103Q245 134 209 155H54Z" fill="#303d69"/>
  <path d="M43 135H236L214 154H52Z" fill="#e9534e"/>
  <path d="M31 111H155L254 103" fill="none" stroke="#fffbeb" strokeWidth="5"/>
  {[86,118,150,182,214].map(x=><circle key={x} cx={x} cy="123" r="5" fill="#c2f0ff" stroke="#879abb" strokeWidth="2"/>)}
  <path d="M0 159Q24 149 49 157T102 157T163 157T221 157T288 157V176H0Z" fill="#39adcc"/>
  <path d="M12 150l24-5m2-11-14 1m153 25c34 5 68-11 69-23M70 181h41m-20 12h16m37-20h13m52 20h34" fill="none" stroke="#efffff" strokeWidth="4" strokeLinecap="round"/>
  <path d="M285 101V182m72-78v68" stroke="#734b43" strokeWidth="16"/>
  <path d="M275 93h21v12h-21zM347 93h21v12h-21Z" fill="#bb7549"/>
  <path d="M265 132H392V152H265Z" fill="#905641"/>
  <rect x="262" y="121" width="129" height="15" rx="3" fill="#f1a35e"/>
  <circle cx="307" cy="146" r="17" fill="none" stroke="#303a50" strokeWidth="9"/>
  <path d="M271 121V83" stroke="#253656" strokeWidth="6"/>
  <path d="M270 82H293L286 90 293 97H270Z" fill="#ff6948"/>
  <path d="M240 110Q255 147 285 113" stroke="#a96a3d" strokeWidth="3.5" fill="none"/>
 </Sky>
}

export function PassportAndPass(){
 return <>
  <Studio color="cream" floor={230}/>
  <g transform="translate(151 71) rotate(9 93 45)">
   <rect x="2" y="5" width="196" height="93" rx="9" fill="#d09b62" opacity=".5"/>
   <rect width="196" height="92" rx="9" fill="#fff"/>
   <path d="M0 24V9Q0 0 9 0H187Q196 0 196 9V24Z" fill="#279aa6"/>
   <path d="M132 0V92" stroke="#83a9bd" strokeWidth="2" strokeDasharray="4 4"/>
   <g transform="translate(67 43) rotate(88) scale(.48)">
    <path d="M0 -37Q-6 -34-6-20V-5L-37 17V23L-6 13L-4 37L-15 45V50L0 46L15 50V45L4 37L6 13L37 23V17L6-5V-20Q6-34 0-37" fill="#228797"/>
   </g>
   <path d="M12 45H38M91 45H119" fill="none" stroke="#a1b7cd" strokeWidth="3" strokeDasharray="4 4"/>
   <path d="M13 67H48M13 78H73M80 67H111M92 78H119" stroke="#9daec4" strokeWidth="5" strokeLinecap="round"/>
   <path d="M143 36v43m6-43v43m10-43v43m7-43v43m10-43v43m6-43v43" stroke="#374263" strokeWidth="3"/>
   <path d="M153 36V79M171 36V79" stroke="#374263" strokeWidth="1.5"/>
   <path d="M13 12H67M76 12H92M145 12H178" stroke="#ccfbef" strokeWidth="5" strokeLinecap="round"/>
  </g>
  <g transform="rotate(-12 97 108)">
   <rect x="41" y="32" height="158" width="116" rx="10" fill="#c58b59" opacity=".48"/>
   <rect x="38" y="26" width="115" height="162" rx="9" fill="#293055"/>
   <rect x="44" y="28" width="106" height="156" rx="6" fill="#f8e7be"/>
   <rect x="36" y="23" width="113" height="157" rx="8" fill="#394b80"/>
   <path d="M46 24V179" stroke="#2c3664" strokeWidth="4"/>
   <path d="M57 43H132M70 50H119" stroke="#ffcd75" strokeWidth="4" strokeLinecap="round"/>
   <g fill="none" stroke="#ffd77b" strokeWidth="2.7">
    <circle cx="97" cy="99" r="31"/><ellipse cx="97" cy="99" rx="15" ry="31"/>
    <path d="M66 99h62m-31-30v60M72 81Q95 92 122 81M72 117Q97 106 122 117"/>
    <rect x="82" y="148" width="29" height="13" rx="2"/><circle cx="96.5" cy="154.5" r="4"/>
   </g>
   <path d="M50 31h85q6 0 6 7" fill="none" stroke="#516ba0" strokeWidth="3" strokeLinecap="round"/>
  </g>
 </>
}

export function HangingHelmet(){
 return <Sky>
  <Cloud x={137} y={6} scale={.87}/>
  <path d="M0 127Q32 101 76 117T150 132Q251 94 320 116T391 114V216H0Z" fill="#87c889"/>
  <path d="M0 150Q102 123 172 151T391 134V216H0Z" fill="#b7dc84"/>
  <path d="M0 190Q125 146 235 186T394 167V216H0Z" fill="#f8dbac"/>
  <g strokeLinecap="round" strokeLinejoin="round" fill="none">
   <circle cx="121" cy="253" r="75" stroke="#29405a" strokeWidth="15"/>
   <circle cx="121" cy="253" r="64" stroke="#fffdf1" strokeWidth="5"/>
   <path d="M82 199 121 253 137 190M71 212 121 253" stroke="#aeb6c3" strokeWidth="3"/>
   <path d="M112 79 99 161 119 235M100 140L-5 129M100 155L-21 219" stroke="#18698e" strokeWidth="22"/>
   <path d="M109 80 97 159 116 229M95 136-5 125M96 151-14 208" stroke="#29aabe" strokeWidth="13"/>
   <path d="M105 101 115 65" stroke="#3e4e66" strokeWidth="14"/>
   <path d="M39 47 88 68H187L227 45H304" stroke="#2f3f57" strokeWidth="15"/>
   <path d="M39 44 88 65H187L227 42H304" stroke="#bac7d1" strokeWidth="8"/>
   <path d="M18 40 57 57M242 44H316" stroke="#30334f" strokeWidth="23"/>
   <path d="M19 35 57 52M244 39H314" stroke="#555e7e" strokeWidth="6"/>
   <path d="M252 42Q234 53 239 83L248 119M251 52Q253 79 286 112" stroke="#343650" strokeWidth="7"/>
   <path d="M118 61H143Q174 62 173 103T120 194" stroke="#56688a" strokeWidth="4"/>
  </g>
  <rect x="104" y="53" width="25" height="24" rx="6" fill="#303e5a"/>
  <circle cx="117" cy="65" r="6" fill="#8c9fb7"/>
  <g transform="translate(260 142) rotate(9)">
   <path d="M-71 9Q-65-62 4-58Q55-56 63-23L70 13Q69 40 22 43L-13 31Q-47 27-71 19Z" fill="#273856"/>
   <path d="M-76 8Q-63-67 8-60Q69-55 67 8Q54 25 25 24Q6 23-2 11L-68 17Q-81 16-76 8" fill="#e95445"/>
   <path d="M-76 7Q-54-69 11-59Q63-52 67-5Q22-19-2-4L-7 4Z" fill="#ff8355"/>
   <path d="M-54-8Q-49-20-19-29Q-18-13-54-8M-10-35Q16-55 41-31Q17-25-10-35M7-13Q24-26 54-14Q41-2 7-13" fill="#7f3542"/>
   <path d="M-48-30Q-30-50-2-51" stroke="#ffd09a" strokeWidth="6" fill="none" strokeLinecap="round"/>
   <circle cx="17" cy="9" r="6" fill="#ffbf73"/>
  </g>
 </Sky>
}

export function AirportBelt(){
 return <>
  <rect width="384" height="216" fill="#e1e6fa"/>
  <SkyWindow/>
  <rect y="128" width="384" height="88" fill="#a7bbd6"/>
  <path d="M0 123H384V192L0 192Z" fill="#667aa0"/>
  <path d="M0 123H384V176H0Z" fill="#394562"/>
  {Array.from({length:15},(_,i)=><path key={i} d={'M'+(i*30-6)+' 125l-19 49'} stroke="#6c7e99" strokeWidth="4"/>)}
  <path d="M0 122H384M0 178H384" fill="none" stroke="#ebf4ff" strokeWidth="6"/>
  {[33,59,301,327].map(x=><path key={x} d={'M'+x+' 142l13 9-19 9'} fill="none" stroke="#fff5bc" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>)}
  <Shadow x={186} y={153} width={100}/>
  <g transform="translate(110 53)">
   <path d="M55 4V-6Q55-13 62-13H93Q100-13 100-6V4" stroke="#364162" strokeWidth="8" fill="none"/>
   <rect x="18" y="88" width="18" height="14" rx="5" fill="#28324c"/>
   <rect x="127" y="88" width="18" height="14" rx="5" fill="#28324c"/>
   <rect x="0" y="1" width="163" height="93" rx="19" fill="#bd4b3d"/>
   <rect width="148" height="90" rx="17" fill="#ff7e54"/>
   <rect x="6" y="6" width="135" height="76" rx="14" stroke="#ff9c70" strokeWidth="4" fill="none"/>
   <path d="M35 0V91M116 0V91" stroke="#8e4848" strokeWidth="13"/>
   <path d="M33 0V89M114 0V89" stroke="#aa5752" strokeWidth="7"/>
   <path d="M35 33V47M116 33V47" stroke="#ffda82" strokeWidth="17"/>
   <circle cx="76" cy="50" r="21" fill="#fcf8e1"/>
   <path d="M61 56Q76 32 92 56Z" fill="#239da4"/>
   <path d="M70 48 76 39 82 48 78 46 75 49Z" fill="#a7ecfc"/>
   <path d="M102-4 111-10 128 9 115 20 101 4Z" fill="#f9efcd"/>
   <circle cx="107" cy="-2" r="2" fill="#c96544"/>
  </g>
 </>
}

function SkyWindow(){
 return <>
  <path d="M0 0H384V103H0Z" fill="#afe2fa"/>
  <Cloud x={16} y={16} scale={.72}/><Cloud x={191} y={11} scale={.65}/>
  <path d="M0 84h384v19H0Z" fill="#87a3c5"/>
  <path d="M261 61H322Q336 60 340 69H265L251 43H260ZM303 64 278 38H289L322 65M305 66 281 81H297L326 66" fill="white"/>
  <path d="M85 0V103M233 0V103M359 0V103" stroke="#e9f1ff" strokeWidth="8"/>
  <path d="M0 99H384" stroke="#93b1cf" strokeWidth="5"/>
 </>
}
