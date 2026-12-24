import {useId} from 'react'
import {Cloud,Sky,Sun,Tree} from './Backdrop'

export function EruptingVolcano(){
 return <Sky type="sunset">
  <Cloud x={16} y={70} scale={.73}/><Cloud x={293} y={79} scale={.98}/>
  <path d="M0 143 49 115 110 146 297 135 350 116 384 128V216H0Z" fill="#a86072"/>
  <path d="M0 158 44 135 109 169 174 150 290 158 333 135 384 162V216H0Z" fill="#72445f"/>
  <g fill="#65536d">
   <ellipse cx="202" cy="82" rx="18" ry="31"/>
   <circle cx="182" cy="55" r="21"/><circle cx="206" cy="51" r="21"/>
   <circle cx="219" cy="34" r="23"/><circle cx="250" cy="33" r="19"/>
   <circle cx="241" cy="20" r="18"/><circle cx="271" cy="26" r="14"/>
   <circle cx="164" cy="31" r="18"/><circle cx="188" cy="29" r="23"/>
   <circle cx="141" cy="41" r="15"/><circle cx="137" cy="20" r="7"/>
   <circle cx="298" cy="22" r="8"/><circle cx="264" cy="58" r="5"/>
  </g>
  <path d="M135 42Q143 29 152 35Q152 17 168 19Q180 4 198 14M207 34Q215 14 230 22Q243-7 263 23" fill="none" stroke="#a67883" strokeWidth="7" strokeLinecap="round"/>
  <path d="M-8 202Q93 178 151 98H229Q264 160 392 200V216H-8Z" fill="#523c53"/>
  <path d="M0 204Q82 194 171 97H196L125 201ZM260 208 209 100 303 191Z" fill="#7d4650"/>
  <path d="M161 101Q111 175 58 188L127 156 169 103M224 107 303 179 257 150Z" fill="#be5c4d"/>
  <path d="M165 99Q158 69 122 63Q151 59 169 77Q167 60 147 51Q181 53 187 80Q202 55 185 39Q210 45 211 73Q232 54 259 68Q221 69 214 99Z" fill="#fa4933"/>
  <path d="M176 104Q185 81 166 69L191 88 200 61 201 88 229 71 209 105Z" fill="#ffca3c"/>
  <ellipse cx="190" cy="100" rx="43" ry="9" fill="#f64b2a"/>
  <path d="M151 98Q156 104 191 104T229 99M198 102Q175 121 199 131T188 158Q168 173 212 194T235 223M167 104 150 129 133 134 115 161M219 106 226 124 258 143" fill="none" stroke="#ff8c2c" strokeWidth="10" strokeLinejoin="round" strokeLinecap="round"/>
  <path d="M164 99Q189 105 217 99M199 104Q177 123 202 133T190 160C163 177 232 196 237 214" stroke="#ffed70" strokeWidth="5" strokeLinecap="round" fill="none"/>
  <g fill="#ff5428">
   <path d="m105 51 9-3 6 8-8 5ZM242 49l4-10 8 8-3 7ZM272 83l7-9 6 6-4 9Z"/>
   <circle cx="147" cy="81" r="4"/><circle cx="114" cy="93" r="5"/><circle cx="202" cy="38" r="5"/>
  </g>
 </Sky>
}

export function CrashingWaves(){
 return <Sky>
  <Cloud x={17} y={10} scale={.82}/><Cloud x={269} y={29} scale={.87}/>
  <path d="M0 90Q58 82 122 103T222 101Q308 66 384 94V216H0Z" fill="#389cca"/>
  <path d="M0 134C110 129 99 20 201 45Q239 51 249 109Q210 73 193 105C175 144 255 160 300 128T384 139V216H0Z" fill="#175c9d"/>
  <path d="M0 132C108 133 106 30 188 49C95 89 155 193 283 150Q238 185 139 168T0 190Z" fill="#2ebfe0"/>
  <path d="M0 128C68 129 81 98 111 75C142 29 219 23 241 72Q258 87 247 117Q229 90 208 98Q231 79 203 74Q201 87 180 81Q175 92 157 89Q154 100 130 95C90 130 33 143 0 138Z" fill="#fff"/>
  <path d="M65 132Q110 107 128 78T181 55Q156 58 144 86Q139 101 129 101Q102 129 65 132M25 154Q95 146 121 116Q104 151 25 154M23 174Q109 155 182 180Q241 196 290 165Q261 213 152 192T23 174" fill="#77e5ee"/>
  <path d="M242 158 270 122 300 118 321 87 363 74 384 115V216H288Z" fill="#435377"/>
  <path d="M303 113 329 86 364 76 332 139 277 162 248 159 266 125Z" fill="#8595a7"/>
  <path d="M296 115 317 87 359 73 340 91ZM260 130 276 112 303 112 298 124Z" fill="#b6c4c6"/>
  <path d="M157 158q45 3 72-18q17-14 35-9l19-20-1 24q19-15 38-13q-30 10-35 28Q326 130 346 155Q324 171 294 161Q264 199 225 177Q195 191 166 173L99 161Z" fill="#f5ffff"/>
  <path d="M0 195Q39 164 118 182Q197 204 238 182T336 177Q363 176 384 197V216H0Z" fill="#1886be"/>
  <path d="M16 199Q73 175 131 195T233 196T323 188" fill="none" stroke="#72d8e5" strokeWidth="6" strokeLinecap="round"/>
  <g fill="#fff">
   <circle cx="224" cy="28" r="5"/><circle cx="251" cy="56" r="9"/><circle cx="267" cy="79" r="5"/><circle cx="124" cy="41" r="4"/><circle cx="143" cy="29" r="7"/>
   <circle cx="280" cy="96" r="6"/><circle cx="232" cy="115" r="5"/><circle cx="330" cy="128" r="5"/>
  </g>
 </Sky>
}

export function LightningTower(){
 const id=useId()
 const bolt="M212 23 163 65H196L157 100 221 57H188L238 23Z"
 return <Sky type="night">
  <defs><radialGradient id={id}><stop stopColor="#ffea81" stopOpacity=".92"/><stop offset="1" stopColor="#e0abf6" stopOpacity="0"/></radialGradient></defs>
  <path d="M-2 153 39 118 92 154 129 124 223 128 272 97 301 118 335 113 386 145V216H0Z" fill="#534d91"/>
  <path d="M0 168Q84 151 151 164Q189 168 250 141T389 160V216H0Z" fill="#313961"/>
  <g fill="#2e355c">
   <circle cx="18" cy="5" r="41"/><circle cx="68" cy="15" r="42"/><circle cx="104" cy="12" r="37"/><circle cx="154" cy="4" r="43"/>
   <circle cx="211" cy="7" r="38"/><circle cx="263" cy="7" r="51"/><circle cx="328" cy="4" r="43"/><circle cx="375" cy="6" r="49"/>
  </g>
  {[16,48,85,120,254,291,324,368].map((x,i)=><path key={x} stroke="#9facf5" strokeWidth="3" strokeLinecap="round" d={'M'+x+' '+(56+i%3*16)+'l-7 12m-7 16-6 12'}/>)}
  <circle cx="171" cy="92" r="94" fill={'url(#'+id+')'}/>
  <path d="M143 125H179L185 196H137Z" fill="#e6c3aa"/>
  <path d="M165 125H179L185 196H165Z" fill="#b58586"/>
  <path d="M131 126L160 101 191 126Z" fill="#923747"/>
  <path d="M160 112V97" stroke="#343659" strokeWidth="5"/>
  <path d="M152 196V174Q160 161 168 174V196Z" fill="#5a475e"/>
  <rect x="153" y="135" width="14" height="17" rx="3" fill="#ffe063"/>
  <path d={bolt} fill="none" stroke="#ffe748" strokeWidth="8" opacity=".5" strokeLinejoin="round"/>
  <path d={bolt} fill="#fffcd5"/>
  <path d="M132 108l-12 6m10-22-12-5m67 13 15 6m-24-17 10-4" stroke="#ffe96e" strokeWidth="4" strokeLinecap="round"/>
  <path d="M0 216Q88 187 167 193T384 181V216Z" fill="#252945"/>
 </Sky>
}

export function RooftopSolar(){
 return <Sky>
  <Cloud x={16} y={13} scale={.83}/><Cloud x={189} y={13} scale={.6}/>
  <Sun x={324} y={39} scale={.66}/>
  <path d="M0 176Q97 137 170 149T384 170V216H0Z" fill="#88cea3"/>
  <Tree x={16} y={207} scale={1.2}/><Tree x={357} y={200} scale={.9}/>
  <path d="M51 118H327V216H51Z" fill="#fdf1d4"/>
  <path d="M53 133H327V160H53Z" fill="#f4d09c"/>
  <path d="M34 141H343L316 54H64Z" fill="#b4463c"/>
  <path d="M47 132H330L311 61H68Z" fill="#ec7655"/>
  <path d="M50 121H329M52 98H322M59 76H315" fill="none" stroke="#ce543a" strokeWidth="4"/>
  <path d="M35 141H344" stroke="#813e43" strokeWidth="9" strokeLinecap="round"/>
  <g transform="translate(89 59) skewX(-11)">
   {[0,75,150].map((x,i)=><g key={x} transform={'translate('+x+' '+(-3+i*1.5)+')'}>
    <rect x="1" y="6" width="79" height="76" rx="2" fill="#283964" opacity=".62"/>
    <rect width="76" height="77" rx="2" fill="#285096" stroke="#f4fcff" strokeWidth="4"/>
    {[0,1,2,3].map(n=><g key={n}>
     {[0,1,2].map(m=><rect key={m} x={5+m*23} y={5+n*17.3} width="20" height="14" rx="2" fill={i===1?'#3467b7':'#3872bf'}/>)}
    </g>)}
    <path d="M26 2V75M49 2V75M2 20H74M2 37H74M2 54H74" fill="none" stroke="#a9d9fe" strokeWidth="1.5"/>
    <path d="M4 3H50L6 72H4ZM5 75 50 4H64L20 75Z" fill="#90e1fd" opacity=".31"/>
   </g>)}
  </g>
  <g stroke="#fff" strokeWidth="6">
   <path d="M85 173h51v43H85ZM239 173h51v43H239Z" fill="#7cb8d8"/>
   <path d="M110 173v43m-25-22h51m129-21v43m-26-22h51"/>
  </g>
  <path d="M165 216V166H212V216" fill="#279591" stroke="#267978" strokeWidth="6"/>
  <path d="M205 195h-5" stroke="#ffdf69" strokeWidth="6" strokeLinecap="round"/>
  <path d="M82 202Q60 185 48 206Q15 184 7 216H106ZM286 216Q287 193 313 198Q341 182 351 216Z" fill="#32866c"/>
 </Sky>
}

export function OrbitingSatellite(){
 const earth=useId(),clip=useId()
 return <Sky type="night">
  <defs>
   <radialGradient id={earth} cx=".3" cy=".26" r=".8"><stop stopColor="#6ee0f7"/><stop offset=".83" stopColor="#2582d5"/><stop offset="1" stopColor="#17519d"/></radialGradient>
   <clipPath id={clip}><circle cx="154" cy="128" r="70"/></clipPath>
  </defs>
  <rect width="384" height="216" fill="#151c49" opacity=".52"/>
  {[[36,27],[101,18],[298,175],[323,113],[53,117],[365,57],[206,33],[221,179],[249,161],[352,194],[83,75],[159,33],[112,198],[291,19]].map(([x,y],i)=><circle key={x} cx={x} cy={y} r={1.1+i%3*.6} fill="#fffde1"/>)}
  <path d="M52 47v16m-8-8h16M326 140v12m-6-6h12M252 201v-14m-7 7h14" stroke="#ffe590" strokeWidth="3" strokeLinecap="round"/>
  <path d="M33 180A137 43-22 0 1 287 78" fill="none" stroke="#9fb9fb" strokeDasharray="8 6" strokeWidth="2.5"/>
  <circle cx="154" cy="128" r="78" fill="#78c8ff" opacity=".16"/>
  <circle cx="154" cy="128" r="70" fill={'url(#'+earth+')'} stroke="#71d1ff" strokeWidth="3"/>
  <g clipPath={'url(#'+clip+')'}>
   <path d="M93 73 128 76 141 87 123 96 128 101 116 107 109 120 102 118 98 132 108 145 124 147 140 161 125 182 121 192 113 164 99 152 78 136 68 99ZM158 75 182 76 205 84 226 111 211 119 198 112 201 126 196 131 185 112 175 115 181 124 194 139 182 148 169 172 158 166 160 145 139 137 139 121 153 110 169 116 170 106 153 104 148 94 161 91ZM202 160 212 156 222 173 199 174ZM108 59Q154 50 175 62L144 77 131 69Z" fill="#65c993"/>
   <path d="M74 115Q111 128 151 107M170 93Q195 101 228 89M122 181Q161 166 205 173" fill="none" stroke="white" strokeWidth="5" strokeLinecap="round" opacity=".65"/>
   <path d="M78 136Q135 228 224 104L212 180 157 220 107 200Z" fill="#28246f" opacity=".24"/>
  </g>
  <path d="M33 180A137 43-22 0 0 287 78" fill="none" stroke="#ecf6ff" strokeWidth="3" strokeDasharray="9 5" strokeLinecap="round"/>
  <path d="M251 121 267 115 260 131Z" fill="#ecf6ff"/>
  <g transform="translate(278 64) rotate(23)">
   <path d="M-63 0H63" stroke="#94a3ba" strokeWidth="8"/>
   {[-77,28].map(x=><g key={x} transform={'translate('+x+' -18)'}>
    <rect width="49" height="36" rx="2" fill="#346cdd" stroke="#d3edff" strokeWidth="3"/>
    <path d="M16 0V36M33 0V36M0 18H49" stroke="#92dbff" strokeWidth="2"/>
   </g>)}
   <rect x="-18" y="-24" width="36" height="47" rx="5" fill="#e69336"/>
   <rect x="-17" y="-23" width="29" height="40" rx="4" fill="#ffca56"/>
   <circle r="10" fill="#445b8e"/><circle cx="-3" cy="-2" r="4" fill="#7cdcff"/>
   <path d="M-23 34Q-15 11 10 23Z" fill="#fbfaf3"/>
   <path d="M-7 28V42" stroke="#fff" strokeWidth="3"/>
   <circle cx="-7" cy="42" r="4" fill="#ffb749"/>
  </g>
 </Sky>
}
