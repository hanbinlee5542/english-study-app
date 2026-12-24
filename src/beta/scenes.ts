import {material} from './materialSource'
import type {SceneName} from '../content/scenes'
const previous=new Map(material.oldScenes)
export const legacyScene=(id:string)=>previous.get(id)
export const pictureData=(name?:string)=>name&&Object.hasOwn(material.scenes,name)?material.scenes[name as SceneName]:undefined
