import type {ComponentType} from 'react'
import {pictureData,type SceneName} from '../content/scenes'
import {Apples,BackPack,Banana,CoffeePicture,CupOnTable,Toast} from './illustrations/Food'
import {Kite,Moon,Rain,Snow,Sunny,Sunset,Umbrella,Wind} from './illustrations/Weather'
import {Ball,Books,Cat,Clock,Flowers,Puppy} from './illustrations/Inside'
import {Bench,Bike,Bus,Butterfly,Tennis} from './illustrations/Outdoors'
import {Boat,Bridge,Castle,Duck,Fish} from './illustrations/Water'

export const artwork:Record<SceneName,ComponentType>={
 apples:Apples,bag:BackPack,banana:Banana,coffee:CoffeePicture,mug:CupOnTable,toast:Toast,
 kite:Kite,moon:Moon,rain:Rain,snow:Snow,sun:Sunny,sunset:Sunset,umbrella:Umbrella,windy:Wind,
 ball:Ball,books:Books,cat:Cat,clock:Clock,flowers:Flowers,puppy:Puppy,
 bench:Bench,bike:Bike,bus:Bus,butterfly:Butterfly,tennis:Tennis,
 boat:Boat,bridge:Bridge,castle:Castle,duck:Duck,fish:Fish
}
export function Picture({name}:{name?:string}){
 const data=pictureData(name)
 if(!data)return <p>그림을 찾지 못했어요.</p>
 const Scene=artwork[name as SceneName]
 return <svg className="scene" viewBox="0 0 384 216" role="img" aria-label={data.label}>
  <Scene/>
 </svg>
}
