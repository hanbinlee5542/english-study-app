import {createRoot} from 'react-dom/client'
import {Picture,artwork} from '../src/ui/Picture'
import {pictureData} from '../src/content/scenes'
const filter=location.hash.split('/').slice(1)
const visible=Object.keys(artwork).filter(key=>!filter.length||filter.includes(key))
document.body.replaceChildren()
const root=document.createElement('main')
document.body.appendChild(root)
createRoot(root).render(<div style={{padding:24}}>
 <div style={{display:'flex',gap:12,alignItems:'center',marginBottom:24}}>
  <img src="/mark.svg" width={36} height={36} alt=""/>
  <h1>Dayling · 그림 묘사</h1>
  <small>{visible.length}가지 장면</small>
 </div>
 <div style={{display:'grid',gap:18,gridTemplateColumns:'repeat(auto-fit, minmax(280px, 1fr))'}}>
 {visible.map(key=><figure style={{margin:0}} key={key}>
   <Picture name={key}/>
   <figcaption style={{fontSize:14,marginTop:6,textAlign:'center'}}>{pictureData(key)?.label}</figcaption>
  </figure>)}
 </div></div>)
