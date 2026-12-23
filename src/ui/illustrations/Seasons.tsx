import {Cloud,Park,Sky,Sun,Tree} from './Backdrop'

function Leaf({x,y,angle,size=1,red=false}:{x:number,y:number,angle:number,size?:number,red?:boolean}){
 const colors=red?['#ec5d35','#cd4435','#ffac60']:['#ffbd35','#eb852d','#ffea83']
 return <g transform={'translate('+x+' '+y+') rotate('+angle+') scale('+size+')'}>
  <path d="M0 14Q-6 9-22 3l5-3-7-12 12 4 2-6 5 4 5-15L6-9l6-5 1 7 11-4-6 12 4 3Q8 9 0 14" fill={colors[0]}/>
  <path d="M0-25 6-9l6-5 1 7 11-4-6 12 4 3Q8 9 0 14" fill={colors[1]}/>
  <path d="M0-14v37M-13-4 0 7 13-3" stroke={colors[2]} strokeWidth="2.4" fill="none" strokeLinecap="round"/>
 </g>
}

export function FallingLeaves(){
 return <Sky>
  <Cloud x={265} y={20}/><Cloud x={98} y={75} scale={.83}/>
  <path d="M0 142Q85 104 205 144T390 123V217H0Z" fill="#f6ce75"/>
  <path d="M0 178q102-34 185-10t204-10v59H0Z" fill="#f4b657"/>
  <path d="M0 156Q66 116 109 0H58Q56 38 0 72" fill="#9b4e3a"/>
  <path d="M47 83Q91 43 173 53M109 56Q112 42 138 17" stroke="#9b4e3a" strokeWidth="13" strokeLinecap="round" fill="none"/>
  <path d="M0 126Q49 109 75 44" stroke="#bf6e3f" strokeWidth="10" fill="none"/>
  {[[1,28,45],[46,23,49],[90,0,43],[133,13,42],[199,0,45],[173,30,35]].map(([x,y,r],i)=><circle key={x} cx={x} cy={y} r={r} fill={['#df682c','#ee9136','#fff28d','#ffaa31'][i%4]}/>)}
  <path stroke="#ffe48f" strokeLinecap="round" strokeWidth={7} d="m36 39 9 5m97-19 11 5M176 45l8-3"/>
  <path d="M255 14q-51 52 12 68M109 107c45-42 96 6 54 11q-30-5 9-36M335 88q39 30-6 62" stroke="#fff" strokeLinecap="round" strokeDasharray="6 8" strokeWidth="3" fill="none" opacity=".85"/>
  <Leaf x={278} y={86} angle={115} size={1.1} red/>
  <Leaf x={208} y={135} angle={164} size={1.06}/>
  <Leaf x={96} y={114} angle={-88} red/>
  <Leaf x={310} y={162} angle={-118} size={.79}/>
  <Leaf x={149} y={176} angle={42} size={.62} red/>
  <path d="M0 191q85-14 175 2t215-11v45H0Z" fill="#f8d077"/>
  {[[8,189],[66,183],[92,201],[182,212],[240,193],[277,210],[331,184],[377,174]].map(([x,y],i)=><g key={x} transform={'translate('+x+' '+y+') scale(1 .45)'}>
   <Leaf x={0} y={0} angle={35*i+25} size={.9} red={i%3!==0}/>
  </g>)}
 </Sky>
}

export function MeltingSnowman(){
 return <Sky type="winter">
  <Sun x={297} y={52} scale={1.12}/>
  <Cloud x={27} y={22} scale={.85}/>
  <Park winter/>
  <Tree x={39} y={144} scale={.8}/><Tree x={67} y={140} scale={.55}/>
  <Tree x={367} y={151} scale={.81}/>
  <path d="M89 176C30 166 100 153 149 150q62-11 102 4 46-4 49 9c55-1 34 19-8 18q-11 23-79 11-54 21-89-2-79 6-35-14Z" fill="#70c7ee"/>
  <path d="M94 171q-23-9 35-12m77 25q42-8 74-4m20-12h14" stroke="#d5f8ff" strokeWidth={4} strokeLinecap="round" fill="none"/>
  <path d="M148 134 104 115l-14-15m14 15-24 1M241 125l33 13 18 17m-18-17 26-1" stroke="#884f40" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
  <path d="M119 153q0-52 56-62 76-9 78 49 7 13 23 15 16 19-51 16-24 20-58 4-76 3-67-11 5-6 19-11" fill="#c6e0ff"/>
  <path d="M125 152q6-51 53-56 60-6 60 43c0 10 0 14 11 15q16 15-44 11-27 15-48 3-61 1-32-16" fill="#fff"/>
  <path d="M149 103q54 12 73 0l9 14q-59 17-90 1Z" fill="#b94356"/>
  <path d="M207 108q8 19 31 20l-1 24q-33-3-46-38" fill="#ef5f53"/>
  <path d="m224 124-4 22m8-19-4 21" stroke="#ffbe62" strokeWidth="3"/>
  <g transform="rotate(13 179 77)">
    <ellipse cx={178} cy={79} rx={47} ry={38} fill="#d7ebff"/>
    <ellipse cx={174} cy={76} rx={43} ry={36} fill="#fff"/>
    <path d="M145 70q4-64 65-44 16 9 24-2q6 13-10 20l-5 22Z" fill="#6655c4"/>
    <circle cx={234} cy={24} r={11} fill="#f7ae42"/>
    <path d="M140 66q41-18 80-10" fill="none" stroke="#9880f4" strokeWidth={15} strokeLinecap="round"/>
    <path d="m153 58 2 9m11-13 2 9m12-11 1 9m13-11v9m13-9v9" stroke="#7666c9" strokeWidth="3" strokeLinecap="round"/>
    <path d="M151 84q6-7 12-1m22-4q5-8 11-2M169 101q6-6 12-1" stroke="#424463" strokeWidth="4" strokeLinecap="round" fill="none"/>
    <path d="M175 81q-7 3-4 12l30-5Z" fill="#ff8d37"/>
  </g>
  <circle cx={172} cy={132} r={5} fill="#4c5473"/><circle cx={176} cy={153} r={5} fill="#4c5473"/>
  {[[132,88],[220,79],[240,127],[158,153]].map(([x,y])=><path key={x} transform={'translate('+x+' '+y+')'} d="M0-8C-2-1-11 10 0 10S2-1 0-8" fill="#65c8f9"/>)}
  <ellipse cx={99} cy={202} rx={23} ry={3.5} fill="#7bceef"/>
  <ellipse cx={332} cy={193} rx={15} ry={3} fill="#7bceef"/>
 </Sky>
}
