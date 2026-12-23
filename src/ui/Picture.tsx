import { Apple, Coffee, CloudRain, Sun, Backpack, CircleDot } from 'lucide-react'
export function Picture({name}:{name?:string}){
 const images:Record<string,React.ReactNode>={
   apples:<><Apple size={62} fill="#fb7568" color="#943a38"/><Apple size={62} fill="#ee6254" color="#943a38"/></>,
   coffee:<Coffee size={84} fill="#deb089" color="#77462a"/>,
   sun:<Sun size={88} color="#f49a31" fill="#ffd75b"/>,
   rain:<CloudRain size={88} fill="white" color="#5895dc"/>,
   bag:<Backpack size={88} color="#2a61b3" fill="#5a99ff"/>,
   tennis:<><svg viewBox="0 0 100 100" height={94} width={94} aria-hidden><g transform="rotate(38 50 50)" stroke="#226c68" strokeWidth="6" strokeLinecap="round"><path d="M50 57V99"/><ellipse cx="50" cy="32" rx="22" ry="30" fill="#b6f7df"/><path d="M33 20h34M30 33h40M33 45h34M42 6v53M56 6v53" strokeWidth="1.4"/></g></svg><CircleDot size={26} fill="#e6fa65" color="#689b24"/></>
 }
 return <div className="scene" role="img" aria-label="영어로 표현할 그림">{images[name??'']}</div>
}
