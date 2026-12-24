import type {StudyMaterial} from './material'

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
