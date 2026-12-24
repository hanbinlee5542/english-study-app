import {useId,useState} from 'react'
import {Check,ChevronRight,FolderOpen,Search} from 'lucide-react'
import {type FolderCount,type folderCounts} from '../domain/library'
import {Dialog} from './primitives'

const format=(n:number)=>n.toLocaleString('ko-KR')
const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().trim()
function Meter({count}:{count:FolderCount}){
 return <span aria-hidden="true" className="folder-meter"><span style={{width:count.complete/(count.total||1)*100+'%'}}/></span>
}
type Props=ReturnType<typeof folderCounts>&{folder:string,select:(name:string)=>void}
export function Folders({folders,total,folder,select}:Props){
 const [open,setOpen]=useState(false)
 const [query,setQuery]=useState('')
 const [limit,setLimit]=useState(25)
 const id=useId()
 const active=folders.get(folder)??total
 const close=()=>{setOpen(false);setQuery('');setLimit(25)}
 function row(name:string,count:FolderCount){
  return <button className="folder-row" key={name} aria-pressed={folder===name} onClick={()=>{select(name);close()}}>
   <span className="spread"><strong>{name||'모든 폴더'}</strong>{folder===name?<Check size={17}/>:<ChevronRight size={17}/>}</span>
   <Meter count={count}/>
   <small>암기 완료 {format(count.complete)} / {format(count.total)}개 · 미학습 {format(count.unseen)}개</small>
  </button>
 }
 const search=normalize(query)
 const list=open?[...folders].filter(([name])=>!search||normalize(name).includes(search)):[]
 return <>
  <button className="folder-link" aria-haspopup="dialog" aria-label="폴더별 진도 보기" aria-describedby={id} onClick={()=>setOpen(true)}>
   <FolderOpen size={19}/>
   <span id={id}>
    <span><strong>{folder||'폴더 '+format(folders.size)+'개'}</strong><small>암기 완료 {format(active.complete)} / {format(active.total)}개</small></span>
    <Meter count={active}/>
   </span>
   <ChevronRight size={17}/>
  </button>
  {open&&<Dialog title="폴더별 진도" close={close} pinned>
   <div className="stack tight">
    <p className="sub">‘암기 완료’와 ‘장기 기억’을 합산해요. 폴더를 바꿔도 검색어와 필터는 유지돼요.</p>
    {(folders.size>7||query)&&<div className="search"><Search size={18}/>
     <input aria-label="폴더 검색" type="search" placeholder="폴더 이름 검색" value={query} onChange={e=>{setQuery(e.target.value);setLimit(25)}}/>
    </div>}
    {!search&&row('',total)}
    {list.slice(0,limit).map(([name,count])=>row(name,count))}
    {!list.length&&<p role="status">일치하는 폴더가 없어요.</p>}
    {list.length>limit&&<button className="minor" onClick={()=>setLimit(n=>n+25)}>폴더 더 보기 · {format(list.length-limit)}개 남음</button>}
   </div>
  </Dialog>}
 </>
}
