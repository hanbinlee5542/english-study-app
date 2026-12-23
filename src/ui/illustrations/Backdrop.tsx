import {useId,type ReactNode} from 'react'

type Props={x:number,y:number,scale?:number}

export function Shadow({x=192,y=174,width=103}:{x?:number,y?:number,width?:number}){
 return <ellipse cx={x} cy={y} rx={width} ry={width*.1} fill="#513f68" opacity=".13"/>
}

export function Studio({color='peach',floor=143}:{color?:'peach'|'cream'|'blue'|'lilac'|'green',floor?:number}){
 const palette={
  peach:['#ffded4','#ffeadd','#fac8b3','#f2ad89'],
  cream:['#fff1d6','#fff9e6','#f6d396','#ecc17b'],
  blue:['#cfe5fa','#eff6ff','#b6d5f3','#96c0ed'],
  lilac:['#dedbff','#f2eaff','#c1bbf5','#aea5ea'],
  green:['#c5efeb','#e5faf4','#a6e1d5','#8fcbbf']
 }[color]
 const id=useId()
 return <>
  <defs><linearGradient id={id} x2="1" y2=".8"><stop stopColor={palette[0]}/><stop offset="1" stopColor={palette[1]}/></linearGradient></defs>
  <rect fill={'url(#'+id+')'} width="384" height="216"/>
  <path fill="#fff" opacity=".37" d="M40 0h84L-5 143h-84zM142 0h25L38 143H13z"/>
  <path fill={palette[2]} d={'M0 '+floor+'h384v216H0Z'}/>
  <path d={'M0 '+(floor+3)+'h384'} stroke={palette[3]} strokeWidth="5" opacity=".45"/>
 </>
}

export function Cloud({x,y,scale=1}:Props){
 return <g transform={'translate('+x+' '+y+') scale('+scale+')'}>
  <path d="M1 26C0 19 6 14 14 14c3-18 32-20 38-2 10-5 21 2 20 10 9-2 16 2 16 9H9Q1 31 1 26Z" fill="white" opacity=".88"/>
 </g>
}

export function Sun({x,y,scale=1}:Props){
 return <g transform={'translate('+x+' '+y+') scale('+scale+')'} fill="#ffcd55" stroke="#ffb643" strokeWidth="5" strokeLinecap="round">
   <circle r="43" opacity=".15" stroke="none"/>
   {Array.from({length:12},(_,i)=><path key={i} d="M0 -34v-9" transform={'rotate('+30*i+')'}/>)}
   <circle r="25" strokeWidth="2"/><path d="M-15 -7q5-10 15-10" stroke="#fff4b5" fill="none"/>
 </g>
}

type SkyType='clear'|'rain'|'sunset'|'night'|'winter'|'water'
export function Sky({type='clear',children}:{type?:SkyType,children?:ReactNode}){
 const [top,base]={
  clear:['#82d1ff','#d5f2ff'],rain:['#99aade','#e2e9ff'],sunset:['#fea0a2','#ffde82'],night:['#3f457f','#8888c5'],winter:['#a2c7ed','#f6fbff'],water:['#73deda','#238abb']
 }[type]
 const id=useId()
 return <>
  <defs><linearGradient id={id} x2="0" y2="1"><stop stopColor={top}/><stop offset="1" stopColor={base}/></linearGradient></defs>
  <rect width="384" height="216" fill={'url(#'+id+')'}/>
  {children}
 </>
}

export function Tree({x,y,scale=1}:Props){
 return <g transform={'translate('+x+' '+y+') scale('+scale+')'}>
  <path d="M0 -19c-27 0-36-20-26-43 4-11 8-42 26-42s22 28 27 43c11 32-10 42-27 42Z" fill="#36977b"/>
  <path d="M-10 -26c-18 0-24-20-16-36 4-11 8-42 26-42 17 6 19 71-10 78Z" fill="#55bd87"/>
  <path d="M-10 -82l-4 16M4 -65l-2 6" fill="none" stroke="#94d885" strokeLinecap="round" strokeWidth="5"/>
  <path d="M0 -58V0M-12 -42l12 14 13-16" stroke="#846052" strokeWidth="5" fill="none" strokeLinecap="round"/>
 </g>
}

export function Park({winter=false}:{winter?:boolean}){
 return <>
  <path d="M-5 125Q65 81 144 127q69 23 144-11t104 1v111H-5Z" fill={winter?'#d3edff':'#83cf9f'}/>
  <path d="M-5 145Q87 116 213 139t182-9v91H-5Z" fill={winter?'#eef8ff':'#aede87'}/>
  <path d="M-5 194Q72 166 164 185T390 165v55H-5Z" fill={winter?'#fff':'#9dd77e'}/>
  {!winter&&<path d="M13 171h18m9 0h5m250-10h22m8 0h4M95 200h32m8 0h7m170-9h19" stroke="#d4ee98" strokeWidth={4} strokeLinecap="round"/>}
 </>
}

export function Chair({x,y,scale=1}:Props){
 return <g transform={'translate('+x+' '+y+') scale('+scale+')'}>
   <Shadow x={0} y={-2} width={89}/>
   <path d="M-57 -2l8-74v-90M57 -2l-8-74v-90" stroke="#a96855" strokeWidth="12" strokeLinecap="round" fill="none"/>
   <path d="M-42 -5l5-69M42 -5l-5-69" stroke="#895149" strokeWidth="10" strokeLinecap="round"/>
   <rect x="-63" y="-170" width="126" height="66" rx="15" fill="#da885e"/>
   <rect x="-63" y="-170" width="126" height="57" rx="15" fill="#efac70"/>
   <path d="M-41 -150h64M32 -150h9" stroke="#ffd49b" strokeWidth="6" strokeLinecap="round"/>
   <rect x="-69" y="-88" width="138" height="20" rx="9" fill="#c78059"/>
   <rect x="-69" y="-90" width="138" height="13" rx="7" fill="#ffbf7d"/>
 </g>
}
