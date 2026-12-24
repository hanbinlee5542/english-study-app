import {Cloud,Park,Shadow,Sky,Studio,Tree} from './Backdrop'

export function HatchingChick(){
 return <>
  <Studio color="cream" floor={148}/>
  <Shadow x={193} y={186} width={147}/>
  <path fill="#bc7a4e" d="M51 158Q31 145 91 151C156 139 238 130 329 153Q353 160 301 183Q223 216 99 187Q73 179 51 158"/>
  <path fill="none" stroke="#e6a957" strokeWidth="7" strokeLinecap="round" d="M62 172l21-5m10 18 34-9m119 5 31 8m31-20-39 8M63 151l52 12"/>
  <path fill="#be916b" d="M105 110l28 9 8-25 18 17 34-19 24 16 22-10 15 25 13-8-11 26-121 25Z"/>
  <path fill="#f4a428" d="M135 145Q119 88 177 82Q222 82 232 137L210 161Z"/>
  <path fill="#ffce35" d="M122 141Q116 86 193 81Q234 86 237 138L158 162Z"/>
  <path fill="#ffd233" d="M138 83Q130 41 172 31Q168 24 157 22Q160 13 182 23Q185 15 178 10Q197 8 205 28Q246 32 244 70Q245 109 198 113Q151 112 138 83"/>
  <path d="M164 46Q177 34 197 37" fill="none" stroke="#ffe989" strokeWidth="6" strokeLinecap="round"/>
  <circle cx="212" cy="63" r="7" fill="#46364a"/><circle cx="214" cy="61" r="2.4" fill="white"/>
  <path d="M235 68Q248 60 265 72Q251 87 233 82Z" fill="#e36b23"/>
  <path d="M231 73Q235 54 265 72L236 78Z" fill="#ff9635"/>
  <path d="M191 85q8 3 16 0" stroke="#ff9943" strokeWidth="6" strokeLinecap="round"/>
  <path d="M181 120Q165 89 136 109L108 123Q133 149 181 120" fill="#f4a227"/>
  <path d="M175 115Q160 94 134 105L109 119Q143 135 175 115" fill="#ffe371"/>
  <path d="M105 112 134 135 153 121 176 143 207 125 234 138 268 112Q263 182 192 188Q113 188 105 112Z" fill="#dfc8af"/>
  <path d="M105 111 134 134 153 119 176 141 207 123 234 136 259 118Q251 168 188 178Q119 178 105 111Z" fill="#fffdf6"/>
  <path d="M54 125 75 101 98 124 83 120 70 130Z" fill="#fff" stroke="#f4ddc6" strokeWidth="2"/>
  <path d="M274 153 298 118 311 133 331 127Q328 163 274 153Z" fill="#fff" stroke="#edd4b5" strokeWidth="3"/>
  <path d="M73 61l17 13m14-33 8 19m172 38 22-6m-30-46 13-13" stroke="#e29b3d" strokeWidth="5" strokeLinecap="round"/>
 </>
}

export function LeapingDeer(){
 return <Sky>
  <Cloud x={12} y={19} scale={.8}/><Cloud x={306} y={34} scale={.8}/>
  <Park/><Tree x={17} y={150} scale={1.07}/><Tree x={354} y={143} scale={.9}/>
  <path d="M0 164 384 178M0 194 384 202" fill="none" stroke="#8a5543" strokeWidth="17"/>
  <path d="M0 160 384 174M0 190 384 198" fill="none" stroke="#de9156" strokeWidth="10"/>
  {[41,144,246,334].map((x,i)=><g key={x} transform={'translate('+x+' '+(134+i*3)+')'}>
    <path d="M-10 85V8L0 0 10 8V85Z" fill="#99583d"/>
    <path d="M-11 85V6L-3-2 5 6V85Z" fill="#f1b06d"/>
    <circle cx="-3" cy="28" r="2.5" fill="#8f634b"/>
  </g>)}
  <path d="M134 87Q105 104 93 108L69 101 41 117M214 76 237 108 256 103 283 113" fill="none" stroke="#995532" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round"/>
  <path d="M108 76q-24 4-26-16q14 6 35-3" fill="#fff3de" stroke="#915138" strokeWidth="4"/>
  <path d="M100 73Q116 46 150 53L190 59Q216 62 243 44L260 60Q236 89 223 99Q202 112 183 102Q159 90 137 95Q107 107 100 73" fill="#be6936"/>
  <path d="M112 78 78 85 46 73 28 80M212 94 251 92 285 77 316 80" stroke="#c6753f" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
  <path d="M110 70Q126 51 155 58L201 64 239 49 253 60Q237 88 215 94Q181 85 156 85L134 99L96 91Z" fill="#d88847"/>
  <path d="M238 42Q230 30 214 32Q215 51 238 52M240 38Q234 20 249 14Q260 32 246 43" fill="#9f5739"/>
  <path d="M235 47 221 37Q233 37 235 47M245 36Q241 28 248 22Z" fill="#fed098"/>
  <path d="M229 53Q238 26 264 39L281 50 302 53Q308 70 279 70H259L248 80 221 96Z" fill="#d48245"/>
  <path d="M214 100Q236 93 249 62Q277 68 302 58Q300 73 265 72Q256 87 214 100" fill="#ffebc3"/>
  <ellipse cx="298" cy="55" rx="7" ry="5" fill="#422f35"/>
  <circle cx="259" cy="49" r="4.8" fill="#322832"/><circle cx="260" cy="48" r="1.7" fill="white"/>
  <path d="M132 94Q111 98 100 86Q98 76 107 70Q116 62 129 66Q157 72 132 94" fill="#db8c4b"/>
  <path d="M28 80l-6 2m20 35-6 3m245-7 7 3m26-36h8" stroke="#48343e" strokeWidth="9" strokeLinecap="round"/>
  {[[127,66],[155,64],[185,74],[171,67],[144,77],[116,78]].map(([x,y])=><ellipse key={x} cx={x} cy={y} rx="4.5" ry="3" fill="#fff0cc"/>)}
  <path d="M62 61H88M37 51H60M49 39H88" stroke="#f6ffff" fill="none" strokeWidth="4" strokeLinecap="round"/>
 </Sky>
}

export function PenguinOnIce(){
 return <Sky type="winter">
  <Cloud x={23} y={24} scale={1.07}/><Cloud x={263} y={50} scale={.75}/>
  <path d="M0 135 45 87 83 126 100 117 154 144 265 147 308 123 361 80 384 101V159H0Z" fill="#7aa7d8"/>
  <path d="M0 131 45 87 60 128 45 111 33 118 30 109ZM305 126 360 79 384 102V120L367 105 355 116 352 99Z" fill="#f4fdff"/>
  <rect y="141" width="384" height="75" fill="#3590c8"/>
  <path d="M0 172Q47 161 98 179T223 182T390 179V216H0Z" fill="#3179b6"/>
  <path d="M74 135 300 142 279 184 225 199 102 185Z" fill="#89dbfe"/>
  <path d="M77 147 151 154 178 177 190 193 103 186ZM227 152 300 142 279 184 241 187Z" fill="#53b5ea"/>
  <path d="M69 141 80 126 116 124 139 112 225 123 282 116 302 142 274 151 241 147 195 161 123 155Z" fill="#f4feff"/>
  <path d="M109 160 141 165 125 169 120 180ZM199 166 221 158 213 180Z" fill="#d6f5ff"/>
  <path d="M149 174 180 194 212 204 128 209 79 185 37 179 1 190V216H384V185L303 198 262 193 208 207Z" fill="#2669ae" opacity=".6"/>
  <path d="M18 155h31m-3 33h71m194-25h52m-63 26h34M201 204h28" stroke="#cef4ff" strokeWidth="4" fill="none" strokeLinecap="round"/>
  <Shadow x={189} y={138} width={64}/>
  <path d="M170 124Q151 127 151 137H182L186 125M203 126Q212 120 232 136Q224 141 197 139Z" fill="#ff923c"/>
  <path d="M160 50C160 9 223 12 223 53Q224 67 234 93C252 150 131 148 148 93Z" fill="#202c50"/>
  <ellipse cx="192" cy="98" rx="34" ry="35" fill="#e6f0ff"/>
  <path d="M190 126Q211 114 201 81Q194 70 194 55Q207 37 219 56Q219 66 228 85Q243 125 190 126" fill="#fffef0"/>
  <path d="M173 75Q148 97 133 108Q129 87 160 62M221 69Q234 73 251 99Q238 104 226 93" fill="#2d4567"/>
  <path d="M217 48 239 56 217 62Z" fill="#ffab37"/>
  <circle cx="206" cy="43" r="5.5" fill="#fff"/><circle cx="207" cy="43" r="3.2" fill="#25374a"/>
  <path d="M174 61Q189 75 213 63" stroke="#ffc74d" strokeWidth="6" fill="none" strokeLinecap="round"/>
 </Sky>
}

export function CaterpillarLeaf(){
 return <>
  <rect width="384" height="216" fill="#c7efd8"/>
  <circle cx="40" cy="36" r="59" fill="#e3f6c9"/>
  <circle cx="327" cy="89" r="87" fill="#e3f7bf"/>
  <circle cx="272" cy="24" r="27" fill="#eaffec"/>
  <path d="M32 191C81 113 212 90 366 112Q282 236 32 191Z" fill="#418961"/>
  <path d="M31 191C68 73 244 87 366 112L154 174Z" fill="#65bb56"/>
  <path d="M-6 207Q142 156 348 118M80 180l36-34m22 16 38-41m12 31 34-37m-112 56 70 20m-4-40 71 25m-13-37 58 15" fill="none" stroke="#b3e879" strokeWidth="6" strokeLinecap="round"/>
  <ellipse cx="184" cy="128" rx="112" ry="10" transform="rotate(-13 184 128)" fill="#126f54" opacity=".33"/>
  <g transform="rotate(-13 180 100)">
   {[87,123,160,197,233].map((x,i)=><g key={x}>
    <path d={'M'+x+' 125l2 12h8'} fill="none" stroke="#494748" strokeWidth="6" strokeLinecap="round"/>
    <circle cx={x} cy={111-7*Math.sin(i*.9)} r={22+i*1.45} fill="#11785f"/>
    <circle cx={x} cy={107-7*Math.sin(i*.9)} r={21+i*1.45} fill={i%2?'#adcf35':'#84c83e'}/>
    <ellipse cx={x-7} cy="96" rx="6" ry="5" fill="#f9ed87"/>
    <circle cx={x-2} cy={119-i*.8} r="4.5" fill="#ffffba"/>
   </g>)}
   <path d="M253 77 248 50M273 78 289 53" stroke="#425344" strokeWidth="4" strokeLinecap="round"/>
   <circle cx="248" cy="50" r="5" fill="#405349"/><circle cx="289" cy="53" r="5" fill="#405349"/>
   <circle cx="262" cy="102" r="34" fill="#4d9c41"/>
   <circle cx="266" cy="98" r="33" fill="#bfdb4e"/>
   <path d="M290 110q13 3 9 9" fill="none" stroke="#52453b" strokeWidth="3" strokeLinecap="round"/>
   <circle cx="280" cy="95" r="6" fill="#2b4542"/><circle cx="282" cy="93" r="2.2" fill="white"/>
   <path d="M250 80q6-6 16-6" stroke="#f6efa0" strokeWidth="5" strokeLinecap="round" fill="none"/>
  </g>
 </>
}

export function FloatingOtter(){
 return <>
  <rect width="384" height="216" fill="#80dfea"/>
  <path d="M0 23q38-22 105-2t118-6T384 17V0H0ZM0 105q24-12 78 2t125-11T384 98v71H0Z" fill="#54c8db"/>
  <path d="M0 163q57-32 134 2t127 1q56-25 123-21v71H0Z" fill="#39adca"/>
  <g fill="none" stroke="#d1fbf8" strokeWidth="5" strokeLinecap="round">
   <path d="M19 46h60m16 0h9m95 11h37m60-17h61M20 185h52m159-10h31m8 0h10m26 17h40"/>
   <ellipse cx="189" cy="132" rx="167" ry="32" strokeWidth="3" opacity=".86"/>
  </g>
  <path d="M79 108Q153 78 231 108L301 128Q314 101 334 86Q352 93 341 121Q334 137 278 143Q221 160 166 147Q110 146 70 133Z" fill="#72473a"/>
  <path d="M253 130Q293 91 317 77Q335 80 309 115L280 137Z" fill="#6b453e"/>
  <path d="M294 89q11-13 14-14q18-8 11 8l-19 22" fill="#573943"/>
  <path d="M108 101C156 76 252 113 283 128Q256 149 192 142L106 130Z" fill="#ba7a50"/>
  <path d="M118 104Q183 79 241 126Q169 141 109 117Z" fill="#ebba87"/>
  <path d="M159 99Q139 76 165 71Q186 59 199 77Q210 98 184 115Z" fill="#fff4d7"/>
  <path d="M180 107 156 81M182 102 173 70M184 105 188 75M188 109 197 86" stroke="#f1b9a0" strokeWidth="3.5" fill="none"/>
  <path d="M213 118Q200 81 185 91Q173 98 190 114M136 121Q148 88 166 89Q184 97 156 119" fill="#714233"/>
  <path d="M85 90Q46 91 38 70Q39 47 63 57L103 41Q107 20 125 31Q145 40 128 60Z" fill="#74453d"/>
  <g transform="translate(90 83) rotate(-17)">
   <ellipse rx="54" ry="45" fill="#99613e"/>
   <ellipse cx="2" cy="13" rx="47" ry="32" fill="#e7b17d"/>
   <ellipse cx="-10" cy="6" rx="17" ry="14" fill="#ffe1a8"/>
   <ellipse cx="15" cy="6" rx="17" ry="14" fill="#ffe1a8"/>
   <ellipse cx="2" cy="-2" rx="10" ry="7" fill="#332c3b"/>
   <path d="M2 2V9m-7 3 7-3 7 3M-17 4l-30-6m28 14-31 4m68-12 30-6M20 12l29 4" fill="none" stroke="#624236" strokeWidth="2" strokeLinecap="round"/>
   <circle cx="-21" cy="-12" r="5" fill="#2d2931"/><circle cx="25" cy="-12" r="5" fill="#2d2931"/>
   <path d="M-20-13v1m46-1v1" stroke="#fff" strokeWidth="2" strokeLinecap="round"/>
  </g>
  <path d="M44 131Q63 116 95 128T183 138T252 139Q307 126 344 135L326 150 249 159 87 150Z" fill="#4ec2d7"/>
  <path d="M35 131Q59 118 95 128T177 136M208 139Q246 143 280 134T357 133" fill="none" stroke="#c5fff6" strokeWidth="5" strokeLinecap="round"/>
 </>
}
