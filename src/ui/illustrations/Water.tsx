import {Sky,Tree,Cloud,Sun} from './Backdrop'

function Lake(){
 return <>
  <Sky/><Cloud x={237} y={32}/><Cloud x={33} y={49} scale={.77}/>
  <path d="M-8 102Q55 55 121 95t135 5q99-47 136 4v51H-8Z" fill="#66b49b"/>
  <path d="M0 119q92-30 151 3t225-19l11 23v22H0Z" fill="#8acc8c"/>
  <path d="M0 132h384v90H0Z" fill="#54badf"/>
  <path d="M0 135h384M10 154h62m12 0h13m197-8h29m-9 16h53M31 188h12m10 0h59m32 9h19m88-16h68" stroke="#99dbe9" strokeWidth="5" strokeLinecap="round"/>
 </>
}

export function Duck(){
 return <><Lake/><Swimmer/></>
}
export function Ducklings(){
 return <>
  <Lake/>
  <g transform="translate(145 21) scale(.74)"><Swimmer/></g>
  <g transform="translate(-8 76) scale(.62)"><Swimmer/></g>
  <path d="M251 194h52m8 0h5" fill="none" stroke="#abebf7" strokeWidth="5" strokeLinecap="round"/>
 </>
}
function Swimmer(){
 return <>
  <ellipse cx="188" cy="162" rx="115" ry="14" fill="#37a3cf"/>
  <path d="M101 151l-59-9m59 23-81 5m90 6-36 8" stroke="#ecfbff" strokeWidth="4" strokeLinecap="round"/>
  <path d="M251 116q10 40-31 48H150q-42-2-60-55 25 13 87-2l24-4 20-40Z" fill="#ffce46"/>
  <path d="M200 127q-16 32-56 13l-18-19q36-24 74 6Z" fill="#f3a42c"/>
  <circle cx={231} cy={80} r={43} fill="#ffcf42"/>
  <path d="M267 80q13 7 35 7-1 16-38 14-9-7 3-21Z" fill="#e77934"/>
  <circle cx="244" cy="75" r={5.6} fill="#473139"/>
  <path d="M129 161h124" stroke="#d4f2f8" strokeWidth={5} strokeLinecap="round"/>
 </>
}
export function Boat(){
 return <>
  <Lake/>
  <path d="M182 152V30" stroke="#57416b" strokeWidth="6" strokeLinecap="round"/>
  <path d="M185 30l46 8-46 14Z" fill="#f34e52"/>
  <path d="M173 125H89l84-83Z" fill="#f9ffff"/>
  <path d="M192 126V52q69 30 89 74Z" fill="#276ac9"/>
  <path d="M192 96v14h82l-8-14Z" fill="#92c5ff"/>
  <path d="M70 138h226l-29 31H113Z" fill="#e46d55"/>
  <path d="M70 138h226" stroke="#834956" strokeWidth="6" strokeLinecap="round"/>
  <path d="M110 169h159" stroke="#c6edf8" strokeWidth="6" strokeLinecap="round"/>
  <g fill="#fff1d9">{[136,168,200,232].map(x=><circle cx={x} cy={153} r={5} key={x}/>)}</g>
 </>
}
export function Fish(){
 return <>
  <Sky type="water"/>
  <path d="M54-6h90L39 216H-9ZM154-6h30l-80 222H50ZM307-6h68L264 216h-38Z" fill="#fff" opacity=".13"/>
  <path d="M0 185q101 34 181 7t216 10v24H0Z" fill="#eac288"/>
  {[12,34,53,336,362].map((x,n)=><path key={x} d={'M'+x+' 200q-14-25 3-42t-6-'+(32+7*(n%3))} fill="none" stroke={n%2?'#22856d':'#46b888'} strokeWidth="12" strokeLinecap="round"/>)}
  {[[125,62,1],[259,90,-1],[153,145,1]].map(([x,y,f],i)=><g key={x} transform={'translate('+x+' '+y+') scale('+f+' 1)'}>
   <path d="M-25 0l-34-26q-7 28 0 50Z" fill="#ec5946"/>
   <path d="M-22-13l21-20 13 14M-20 13l19 20 12-14" fill="#c94d45"/>
   <ellipse rx={42} ry={23} fill={i===1?'#ffb747':'#ff8449'}/>
   <path d="M-6-22q-18 22 0 44M9-22q-13 22 0 44" fill="none" stroke="#fff4d6" strokeWidth={8}/>
   <circle cx="24" cy="-3" r="5" fill="#4d3346"/>
   <circle cx="54" cy="-18" r="6" stroke="#d3f9ff" strokeWidth="2.5" fill="none"/><circle cx="63" cy="-32" r="3" fill="#d3f9ff"/>
  </g>)}
 </>
}
export function Bridge(){
 return <>
  <Sky/><Cloud x={65} y={30}/><Cloud x={279} y={9} scale={.74}/>
  <path d="M0 84Q67 49 117 89t88 0q126-53 186 1v144H0Z" fill="#81cc98"/>
  <Tree x={335} y={120} scale={.84}/><Tree x={40} y={121} scale={.91}/>
  <path d="M150 94H230Q170 139 329 217H44Q234 129 150 94Z" fill="#4fbbe6"/>
  <path d="M100 208h45m13-19h22m19-14h24m-50-19h19m64 44h20" stroke="#a7eafa" strokeWidth="5" strokeLinecap="round"/>
  <path d="M54 152V99Q192 40 330 99v53h-60c-8-70-148-70-156 0Z" fill="#99736c"/>
  <path d="M54 142V99Q192 40 330 99v43h-60c-8-70-148-70-156 0Z" fill="#cea78a"/>
  <path d="M54 98Q192 39 330 98" stroke="#9e7b68" strokeWidth={12} strokeLinecap="round" fill="none"/>
  <path d="M54 93Q192 34 330 93" stroke="#f5ce9f" strokeWidth={7} strokeLinecap="round" fill="none"/>
  <path d="M76 120h22m21-29h15m146 30h26m-67-23h16M72 133h8" stroke="#bc8a72" strokeWidth="7" strokeLinecap="round"/>
 </>
}
export function Castle(){
 return <>
  <Sky/><Cloud x={283} y={30}/><Sun x={68} y={49} scale={.75}/>
  <path d="M0 89h384v70H0Z" fill="#60bada"/>
  <path d="M0 120q92-23 184 7t200-6v98H0Z" fill="#ffe3a5" stroke="#fff5d7" strokeWidth="5"/>
  <ellipse cx={191} cy={180} rx={124} ry={13} fill="#dfae72"/>
  <path d="M191 83V15" stroke="#885548" strokeWidth={4} strokeLinecap="round"/>
  <path d="M193 15l37 11-37 12Z" fill="#ed5f56"/>
  <path d="M135 174l14-121h18v14h15V53h18v14h14V53h18l17 121Z" fill="#edaf5c"/>
  <path d="M127 177v-69h26v13h15v-13h14v13h14v-13h14v13h16v-13h26v69Z" fill="#ce884e"/>
  {[93,235].map(x=><g key={x} transform={'translate('+x+' 87)'}>
   <path d="M-8 91L3 24H0V0h15v12h10V0h16v12h9V0h15v24h-3l11 67Z" fill="#f7bf6c"/>
   <path d="M3 25h59" stroke="#dd9955" strokeWidth={5}/><path d="M27 58V44a6 6 0 0 1 12 0v14Z" fill="#bd7143"/>
  </g>)}
  <path d="M171 179v-23a22 22 0 0 1 44 0v23Z" fill="#95593e"/>
  <path d="M49 173h14m250 5h16M18 134h23m235 65h22m-33 0h4" stroke="#ecbb73" strokeWidth={5} strokeLinecap="round"/>
 </>
}
