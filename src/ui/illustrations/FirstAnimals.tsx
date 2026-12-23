import {Cloud,Park,Shadow,Sky,Sun,Tree} from './Backdrop'

function Grass({x,y}:{x:number,y:number}){
 return <g transform={'translate('+x+' '+y+')'}>
   <path fill="#4da774" d="M0 0Q-7 -20-17-24Q-2-23 4-10Q6-28 19-34Q11-21 11-9Q24-19 30-15Q17-7 15 0Z"/>
   <path fill="#287e62" d="M6 0Q6-9 14-18Q14-12 10 0Z"/>
 </g>
}

export function Rabbit(){
 return <Sky>
  <Cloud x={33} y={26}/><Cloud x={259} y={64} scale={1.24}/>
  <Park/><Tree x={332} y={147} scale={.69}/>
  <Grass x={63} y={160}/><Grass x={303} y={182}/>
  <Shadow x={194} y={180} width={94}/>
  <circle cx="120" cy="142" r="22" fill="#fffafa"/>
  <path d="M119 148Q115 96 173 92Q234 86 234 148Q227 179 186 178H148Q118 177 119 148Z" fill="#e5e9fa"/>
  <ellipse cx="165" cy="132" rx="44" ry="36" fill="#fff"/>
  <path d="M142 130q30-23 38 9q5 15-14 28h30q12 0 12 12h-61q-21-29-5-49" fill="#f6f7ff"/>
  <ellipse cx="203" cy="158" rx="12" ry="24" fill="#e4e9f9"/>
  <path d="M202 144v25q0 12 13 12h16q10-6-5-13l-4-23" fill="#fff"/>
  <g transform="rotate(-18 194 84)">
   <ellipse cx="193" cy="55" rx="17" ry="47" fill="#f9fbff"/>
   <ellipse cx="193" cy="54" rx="8" ry="33" fill="#ffc4ca"/>
  </g>
  <g transform="rotate(10 221 84)">
   <ellipse cx="221" cy="56" rx="17" ry="47" fill="#fff"/>
   <ellipse cx="221" cy="54" rx="8" ry="33" fill="#ffb7c2"/>
  </g>
  <path d="M171 107C171 54 250 54 253 99C270 131 244 149 208 146C167 146 153 127 171 107" fill="white"/>
  <ellipse cx="191" cy="126" rx="11" ry="6" fill="#ffd7d8"/>
  <ellipse cx="247" cy="124" rx="8" ry="5" fill="#ffd7d8"/>
  {[198,238].map(x=><g key={x}>
   <ellipse cx={x} cy="108" rx="5" ry="6.5" fill="#503d51"/>
   <circle cx={x+1} cy="106" r="1.8" fill="white"/>
  </g>)}
  <path d="M213 117q7-4 14 0q-3 6-7 6q-4 0-7-6" fill="#ed8f93"/>
  <path d="M210 126q4 6 10-2q5 8 10 2" stroke="#986171" strokeWidth="2.5" strokeLinecap="round" fill="none"/>
 </Sky>
}

function Bird({x,y,scale=1,coral=false}:{x:number,y:number,scale?:number,coral?:boolean}){
 const [body,wing,tail,belly]=coral?['#ff816b','#e7564b','#b94152','#ffdfb8']:['#468be9','#345fc3','#364b9d','#cff6ff']
 return <g transform={'translate('+x+' '+y+') scale('+scale+')'}>
   <path d="M-6 -27v24l-8 3M13-26v23L5 0" stroke="#91533c" strokeWidth="5" strokeLinecap="round" fill="none"/>
   <path d="M-35-38l-36-18q-9 12 11 21l-12 4q0 11 37 8" fill={tail}/>
   <path d="M-48-52q12 2 21-22q11-41 48-34q33 8 29 45q4 45-38 48q-50 4-60-37Z" fill={body}/>
   <path d="M11-15Q16-60 50-64Q58-16 11-15Z" fill={belly}/>
   <path d="M-9-69q19 17-13 31q-21 5-39-14q19-1 28-13q12-12 24-4Z" fill={wing}/>
   <path d="M-34-54l12-7" stroke="white" opacity=".45" strokeWidth="5" strokeLinecap="round"/>
   <path d="M46-80l21 9-21 9Z" fill="#f7a126"/>
   <circle cx="29" cy="-81" r="6.4" fill="#302b4d"/>
   <circle cx="31" cy="-83" r="2.1" fill="#fff"/>
   <ellipse cx="24" cy="-67" rx="8" ry="4" fill="#ffbaa6"/>
 </g>
}

function Leaves({x,y,angle=0}:{x:number,y:number,angle?:number}){
 return <g transform={'translate('+x+' '+y+') rotate('+angle+')'}>
  <path d="M0 0Q-5-29-45-29Q-41 6 0 0" fill="#2e9c70"/>
  <path d="M0 0Q-4-30 27-44Q40-9 0 0Z" fill="#81cc6b"/>
  <path d="M1 0l-29-17m28 17 16-24" stroke="#1e835a" strokeWidth="3" fill="none" strokeLinecap="round"/>
 </g>
}

export function Birds(){
 return <Sky>
  <Cloud x={-5} y={7} scale={1.25}/><Cloud x={275} y={29}/>
  <path d="M-15 172Q100 129 222 146T403 136" stroke="#815347" strokeWidth="18" strokeLinecap="round" fill="none"/>
  <path d="M-15 165Q100 122 222 139T403 129" stroke="#b47954" strokeWidth="9" fill="none"/>
  <path d="M37 149L9 120M318 149l37 23" stroke="#815347" strokeWidth="10" strokeLinecap="round"/>
  <Leaves x={24} y={129} angle={-6}/><Leaves x={352} y={172} angle={158}/>
  <Bird x={117} y={144} scale={.96}/>
  <g transform="translate(384 0) scale(-1 1)"><Bird x={122} y={146} scale={.89} coral/></g>
 </Sky>
}

export function Branch(){
 return <Sky>
  <Sun x={311} y={60} scale={.77}/><Cloud x={238} y={91} scale={1.4}/>
  <path d="M0 0h231c-6 23-37 31-62 24c-4 35-43 49-78 32q-16 31-38 29q-12 45-53 40Z" fill="#42a974"/>
  <path d="M0 0h165Q122 41 79 27Q53 71 0 63" fill="#7ace79"/>
  <path d="M29 216Q68 118 19-5h42q15 55 15 106l52-74-37 91q48 33 139 28Q100 207 68 123l9 93" fill="#784936"/>
  <path d="M44 219Q86 113 38-3" fill="none" stroke="#b8794e" strokeWidth="18"/>
  <path d="M65 101Q144 166 244 150l87-18M250 149l54 26" stroke="#79422f" fill="none" strokeWidth="12" strokeLinecap="round"/>
  <path d="M68 96Q141 162 244 145l87-18" stroke="#ac724d" fill="none" strokeWidth="7" strokeLinecap="round"/>
  <Bird x={185} y={151} scale={1.05}/>
  <Leaves x={321} y={129} angle={31}/><Leaves x={292} y={168} angle={115}/>
  <Leaves x={97} y={155} angle={-110}/>
 </Sky>
}
