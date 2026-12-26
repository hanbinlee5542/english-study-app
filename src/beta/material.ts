import type {Item} from '../domain/model'
import type {GrammarEntry,TopicLink} from '../content/grammarIndex'
import type {pictureData,SceneName} from '../content/scenes'
import type {actionFor} from '../content/anchors'

// A link points to a specific reviewed sense in this release. An ambiguous
// link never falls back to a different meaning when a grade is withheld.
export type Link=[entry:number,token:string,choices:number[]|null,grammar:string|null,usage:string|null]
export type Reading=[key:string,links:Link[]]
export type Notes=[text:string,values:{short:string,long:string}[]]
export type StudyMaterial={
 maxGrade:2|6
 wordAudio?:[number,string,string][]
 audio?:{count:number,digest:string,uses?:string[]}
 items:Item[]
 stamps:string[]
 prior:[number,Item[]][]
 actions:[number,NonNullable<ReturnType<typeof actionFor>>][]
 phraseForms:[number,string[]][]
 readings:Reading[]
 notes:Notes[]
 relations:string
 grammar:GrammarEntry[]
 topics:TopicLink[]
 patterns:[string,string][]
 scenes:Partial<Record<SceneName,ReturnType<typeof pictureData>>>
 oldScenes:[string,SceneName][]
}

export function readingKey(item:Item,text?:string){
 return [item.id,item.level<=2?item.ko:item.en,text??''].join('\n')
}
