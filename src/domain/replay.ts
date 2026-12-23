import type {Profile,Attempt,Item,Question} from './model'

const questions=new WeakMap<Question[],Map<string,Question>>()
export function sourceQuestion(p:Profile,a:Attempt){
  const queue=p.sessions[a.session]?.queue
  if(!queue)return
  let index=questions.get(queue)
  if(!index){
    index=new Map(queue.map(q=>[q.id,q]))
    questions.set(queue,index)
  }
  return index.get(a.qid)
}
/** Replay the actual blank unless the learner has since rewritten the sentence. */
export function reviewQuestion(p:Profile,item:Item,selected:Attempt){
 const prior=selected.type==='blank'?sourceQuestion(p,selected):undefined
 const keep=prior?.type==='blank'&&(!prior.personal||prior.personal.en===item.en)
 return {item,type:selected.type,...(keep?{gap:prior.gap,gapLength:prior.gapLength}:{})}
}
