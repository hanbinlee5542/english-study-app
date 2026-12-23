import {Sky,Sun,Cloud,Park,Tree,Shadow} from './Backdrop'

function Rainfall(){
 return <g stroke="#588bc4" strokeLinecap="round" strokeWidth={4} opacity=".85">
  {Array.from({length:34},(_,i)=><path key={i} d={'M'+(9+i*61%380)+' '+(25+i*83%154)+'l-4 10'}/>)}
 </g>
}

export function Rain(){
 return <>
  <Sky type="rain"/>
  <path d="M0 156Q84 132 201 147T384 139V220H0Z" fill="#9ec7ed"/>
  <ellipse cx="170" cy="177" rx="123" ry="16" fill="#77acd4"/>
  <g fill="none" stroke="#bbddf4" strokeWidth="3">
   <ellipse cx="180" cy="180" rx="23" ry="6"/><ellipse cx="91" cy="172" rx="13" ry="3"/><ellipse cx="231" cy="169" rx="16" ry="4"/>
  </g>
  <Rainfall/>
  <Cloud x={90} y={13} scale={2.28}/>
  <path d="M130 105l-8 24m64-20-8 23m70-27-8 23m-82-30-7 20m61-18-7 20m-7 15-7 21" stroke="#4a80d4" strokeWidth={7} strokeLinecap="round"/>
 </>
}
export function Sunny(){
 return <>
  <Sky/><Sun x={193} y={73} scale={1.36}/><Cloud x={11} y={50} scale={.94}/><Cloud x={276} y={32} scale={.8}/>
  <Park/><Tree x={310} y={157} scale={.89}/><Tree x={351} y={158} scale={.61}/>
  <Tree x={72} y={177} scale={.68}/><Tree x={25} y={181} scale={1.02}/>
  <path d="M112 218q86-49 61-56-36-12 39-24-56 14-17 19 59 7 22 61Z" fill="#f8e2a1"/>
 </>
}
export function Snow(){
 return <>
  <Sky type="winter"/><Park winter/>
  <path d="M234 25h25v40h-25Z" fill="#995f59"/><rect x="228" y="19" width="37" height="12" rx="5" fill="white"/>
  <path d="M111 89l79-62 77 57v74H111Z" fill="#df7c66"/>
  <path d="M95 95l95-69 92 67" stroke="#b3665d" strokeWidth="24" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
  <path d="M95 86l95-69 92 67" stroke="#fff" strokeWidth="21" fill="none" strokeLinecap="round" strokeLinejoin="round"/>
  <path d="M192 158v-47q0-16 17-16h10q16 0 16 16v47" fill="#855765"/>
  <circle cx="225" cy="128" r="3" fill="#ffda6b"/>
  <rect x="133" y="90" width="36" height="39" rx="3" fill="#ffdf83" stroke="#754954" strokeWidth="5"/>
  <path d="M151 90v39m-18-20h36" stroke="#754954" strokeWidth={4}/>
  <path d="M0 125q68-8 112 16c61 30 92-3 148 7 29 6 88-38 124-11V221H0Z" fill="#e3f3ff"/>
  <path d="M0 204q145-41 214-16t170-13v48H0Z" fill="white"/>
  {Array.from({length:48},(_,i)=><circle key={i} cx={6+62*(i%6)+((i*31+i*i*13)%58)} cy={Math.floor(i/6)*23+((i*17+i*i*3)%22)} r={2+i%4} fill="white" opacity={i%4===0?.7:.96}/>)}
 </>
}
export function Wind(){
 return <>
  <Sky/><Cloud x={274} y={15} scale={.69}/><Park/>
  <Shadow x={116} y={181} width={36}/>
  <path d="M115 181V34" stroke="#495984" strokeWidth={7} strokeLinecap="round"/>
  <circle cx={115} cy={30} r={7} fill="#414d77"/>
  <path d="M118 37c40 18 71-16 112-5l-7 23 23 23c-48-9-85 25-128 5Z" fill="#ff6b52"/>
  <path d="M162 40q19-4 40-9t11 48l-42 9Z" fill="#df5149"/>
  <path d="M19 62h63m-40 14h29M219 110h68q33 0 26-19-5-12-17-4M65 118h91q28 0 24 20-2 10-11 7M9 105h49" fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round"/>
  {[[50,87,15],[239,147,-24],[334,64,32],[275,119,15],[154,171,23],[85,26,-13]].map(([x,y,r])=><g key={x} transform={'translate('+x+' '+y+') rotate('+r+')'}>
    <path d="M0 0Q8-13 27-4 18 11 0 0Z" fill="#39a478"/><path d="M-3 2l19-4" stroke="#217963" strokeWidth={2}/>
  </g>)}
 </>
}
export function Sunset(){
 return <>
  <Sky type="sunset"/>
  <circle cx={195} cy={118} r={75} fill="#ffdf8e" opacity=".33"/>
  <circle cx={195} cy={119} r={50} fill="#fff6ad"/>
  <path d="M0 59h75m-46 10h22m196 13h101m-85 10h36" stroke="#ffdda0" strokeWidth="6" strokeLinecap="round"/>
  <path d="M0 104q24-22 73 10l54 15 146-4q50-44 117-40v88H0Z" fill="#c27f9c"/>
  <path d="M0 127h384v90H0Z" fill="#b08cc1"/>
  <path d="M0 126h384" stroke="#ffd9a1" strokeWidth="4"/>
  <path d="M145 133h100m-84 9h56m-84 11h112m-88 11h68m-81 11h110m-77 14h40m-54 14h29" stroke="#fdbb93" strokeWidth="6" strokeLinecap="round"/>
  <path d="M0 162q64 5 123 56H0Zm384-20q-52 15-128 76h128Z" fill="#695682"/>
  <path d="M100 54q10-4 16 6 10-11 19-7m-69-9q7-3 11 4 5-8 11-6" fill="none" stroke="#9d5c69" strokeWidth="3" strokeLinecap="round"/>
 </>
}
export function Moon(){
 return <>
  <Sky type="night"/>
  <circle cx={202} cy={82} r={73} fill="#fff5cb" opacity=".08"/>
  <circle cx={202} cy={82} r={57} fill="#fff5cb" opacity=".16"/>
  <circle cx={202} cy={82} r={45} fill="#fff7c6"/>
  <g fill="#fae8a7">
   <circle cx={188} cy={62} r={10}/><circle cx={181} cy={91} r={6}/><circle cx={218} cy={100} r={13}/>
  </g>
  {[[44,37],[111,79],[291,119],[344,60],[73,123],[263,31]].map(([x,y])=><path key={x} d={'M'+x+' '+y+'l3 8 7 3-7 3-3 8-3-8-7-3 7-3Z'} fill="#ffefba"/>)}
  {Array.from({length:12},(_,i)=><circle key={i} cx={i*73%378} cy={i*39%118+21} r="2" fill="#fbf2ff"/>)}
  <path d="M0 183Q98 121 186 157T384 132v91H0Z" fill="#515a9d"/>
  <path d="M0 139Q94 135 165 175t220-8v58H0Z" fill="#32366b"/>
 </>
}
export function Kite(){
 return <>
  <Sky/><Cloud x={247} y={52} scale={1.28}/><Cloud x={23} y={20} scale={.82}/>
  <Park/>
  <path d="M158 70C73 91 202 133 34 209" stroke="#736882" strokeWidth={2} fill="none"/>
  <g transform="translate(164 73) rotate(18)">
   <path d="M0-60L-56-5 0 62 55-5Z" fill="#ee434e"/>
   <path d="M0-60L-56-5H0Zm0 55V62L55-5Z" fill="#ff7163"/>
   <path d="M-56-5H55M0-60V62" stroke="#ffe6c9" strokeWidth="3"/>
   <path d="M0 62Q51 114 110 65" stroke="#564968" strokeWidth="2.5" fill="none"/>
   {[[20,77,30],[50,89,8],[82,83,-17],[112,63,-35]].map(([x,y,r])=><path key={x} d="M-10-7L10 7V-7L-10 7Z" fill={x%4?'#ef5364':'#ffc344'} transform={'translate('+x+' '+y+') rotate('+r+')'}/>)}
  </g>
 </>
}
export function Umbrella(){
 return <>
  <Sky type="rain"/>
  <path fill="#9db6e0" d="M0 169H384V216H0Z"/>
  <Rainfall/>
  <ellipse cx="171" cy="184" rx="109" ry="13" fill="#7b9fd1"/>
  <path d="M194 22v138a18 18 0 1 1-36 0" fill="none" stroke="#575172" strokeWidth="8" strokeLinecap="round"/>
  <path d="M78 113C84 0 304 0 310 113q-25-23-64 0-53-23-105 0-31-23-63 0Z" fill="#ffb623"/>
  <path d="M141 113Q150 31 194 28q44 2 52 85-53-23-105 0Z" fill="#ffdc49"/>
  <path d="M108 78q10-23 34-31" fill="none" stroke="#ffe699" strokeWidth="7" strokeLinecap="round"/>
  <path d="M294 135l-6 15m27-22-4 11M87 138l-5 12m18 6-4 8" stroke="#608dc4" strokeWidth={5} strokeLinecap="round"/>
 </>
}
export function FiveStars(){
 return <Sky type="night">
  <path d="M-10 167Q66 130 165 164T396 150v78H-10Z" fill="#4c589c"/>
  <path d="M0 172Q79 202 191 170T385 165v60H0Z" fill="#394681"/>
  <path d="M0 178Q95 152 190 187T384 183v37H0Z" fill="#29366a"/>
  {[[43,91,.75],[113,48,.87],[187,106,1.1],[264,58,.97],[339,102,.76]].map(([x,y,s])=>
    <g transform={'translate('+x+' '+y+') scale('+s+')'} key={x}>
     <circle r="46" fill="#ffe38b" opacity=".1"/>
     <path fill="#ffc23d" d="M0-34l10 22 25 3-17 17 4 25L0 21l-22 12 4-25-17-17 25-3Z"/>
     <path fill="#ffed89" d="M0-34l10 22 25 3-22 13 1 16L0 12l-22 21 4-25-17-17 25-3Z"/>
     <path d="M0-18l-5 11-11 2" stroke="#fffec6" strokeWidth="5" strokeLinecap="round" fill="none"/>
    </g>)}
 </Sky>
}
