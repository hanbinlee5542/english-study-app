import {ChevronLeft,ChevronRight,ChevronsLeft,ChevronsRight} from 'lucide-react'
export const pageSize=25
export function Pager({count,page,onChange}:{count:number,page:number,onChange:(page:number)=>void}){
 const last=Math.ceil(count/pageSize)-1
 if(last<1)return null
 return <div className="pager" aria-label="미리보기 페이지" role="group">
   <button type="button" className="icon" disabled={page===0} onClick={()=>onChange(0)} aria-label="첫 페이지"><ChevronsLeft size={17}/></button>
   <button type="button" className="icon" disabled={page===0} onClick={()=>onChange(page-1)} aria-label="이전 페이지"><ChevronLeft size={17}/></button>
   <span aria-live="polite">{page+1} / {last+1}</span>
   <button type="button" className="icon" disabled={page===last} onClick={()=>onChange(page+1)} aria-label="다음 페이지"><ChevronRight size={17}/></button>
   <button type="button" className="icon" disabled={page===last} onClick={()=>onChange(last)} aria-label="마지막 페이지"><ChevronsRight size={17}/></button>
 </div>
}
