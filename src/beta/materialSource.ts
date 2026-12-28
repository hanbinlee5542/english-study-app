import type {StudyMaterial} from './material'
import {courseLines,withSpellingReadings} from '../media/lines'
import {registerClips} from '../media/clips'

declare global {
 var daylingMaterial:StudyMaterial|undefined
}

function read(){
 const data=globalThis.daylingMaterial
 delete globalThis.daylingMaterial
 if(!data||![2,6].includes(data.maxGrade)||!data.items.length)throw Error('배포 자료를 다시 확인해 주세요.')
 return data
}
export const material=read()
if(material.audio&&globalThis.daylingAccess?.audio){
 // The reading index can consume material.notes during startup. Retain
 // its original order until the first use of the optional media player.
 const source={items:material.items,grammar:material.grammar,scenes:material.scenes,notes:material.notes}
 const load=globalThis.daylingAccess.audio
 const {count,uses}=material.audio
 registerClips(()=>withSpellingReadings(courseLines(source,uses),source.items),count,load,globalThis.daylingAccess.canListen)
}
