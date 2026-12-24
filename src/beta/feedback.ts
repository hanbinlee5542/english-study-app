import {grades,taskLabel,taskTypes,type Item,type Task} from '../domain/model'
import {releaseShape,type Release} from './release'

export function feedbackText(version:Release,item:Item,type:Task){
 if(!releaseShape(version)||!taskTypes.includes(type)||!grades[item.grade]||item.grade>(version.scope==='intro'?2:6)||
    !/^(base-|phrase:|lesson:|drill:)[a-zA-Z0-9:_-]+$/.test(item.id))return
 // Only allow fields from the release, the grade table and the public item.
 return ['Dayling '+version.app+' · 자료 '+version.content,'등급 '+grades[item.grade],
   '유형 '+taskLabel(type),'문항 '+item.id].join('\n')
}
