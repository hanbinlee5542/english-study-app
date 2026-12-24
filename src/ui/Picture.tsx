import type {ComponentType} from 'react'
import {pictureData,type SceneName} from '../content/scenes'
import {Apples,BackPack,Banana,CoffeePicture,CupOnTable,Toast} from './illustrations/Food'
import {Kite,Moon,Rain,Snow,Sunny,Sunset,Umbrella,Wind,FiveStars} from './illustrations/Weather'
import {Ball,Books,Cat,Clock,Flowers,Puppy} from './illustrations/Inside'
import {Bench,Bike,Bus,Butterfly,Tennis} from './illustrations/Outdoors'
import {Boat,Bridge,Castle,Duck,Ducklings,Fish} from './illustrations/Water'
import {Rabbit,Birds,Branch} from './illustrations/FirstAnimals'
import {Balloons,Pencil,Crayons,YellowFlower,Cap} from './illustrations/FirstObjects'
import {RedCar,SteamTrain,Cottage,Airplane} from './illustrations/FirstTrips'
import {BallUnderTable,CatOnBed,GreenBook,CupInBox,Eggs} from './illustrations/FirstHome'
import {BoilingSoup,ChargingPhone,LadderAtWall,StrawberryBasket} from './illustrations/Everyday'
import {FallingLeaves,MeltingSnowman} from './illustrations/Seasons'
import {RingingBell,Launch,LaughingBaby} from './illustrations/Actions'
import {SeaTurtle,CrabAndShells,RiverTent} from './illustrations/Coast'
import {LeakingFaucet,CrackedScreen,OverflowingGlass,CandleFlame,ParcelScale} from './illustrations/Objects'
import {HoveringHelicopter,DockingShip,PassportAndPass,HangingHelmet,AirportBelt} from './illustrations/Transit'
import {EruptingVolcano,CrashingWaves,LightningTower,RooftopSolar,OrbitingSatellite} from './illustrations/Energy'
import {HatchingChick,LeapingDeer,PenguinOnIce,CaterpillarLeaf,FloatingOtter} from './illustrations/Wildlife'

export const artwork:Record<SceneName,ComponentType>={
 hatching:HatchingChick,jumper:LeapingDeer,penguin:PenguinOnIce,caterpillar:CaterpillarLeaf,seaotter:FloatingOtter,
 lava:EruptingVolcano,surf:CrashingWaves,bolt:LightningTower,solarroof:RooftopSolar,orbit:OrbitingSatellite,
 heli:HoveringHelicopter,dockship:DockingShip,passes:PassportAndPass,cyclehelm:HangingHelmet,baggage:AirportBelt,
 spill:OverflowingGlass,flame:CandleFlame,weighbox:ParcelScale,
 tapleak:LeakingFaucet,damage:CrackedScreen,
 seaturtle:SeaTurtle,crab:CrabAndShells,rivertent:RiverTent,
 ringbell:RingingBell,rocket:Launch,baby:LaughingBaby,
 autumn:FallingLeaves,melting:MeltingSnowman,
 boilpot:BoilingSoup,charging:ChargingPhone,ladder:LadderAtWall,berries:StrawberryBasket,
 tableball:BallUnderTable,kitten:CatOnBed,deskbook:GreenBook,boxcup:CupInBox,eggs:Eggs,
 ducklings:Ducklings,
 stars:FiveStars,
 redcar:RedCar,train:SteamTrain,cottage:Cottage,airplane:Airplane,
 rabbit:Rabbit,birds:Birds,branch:Branch,
 balloons:Balloons,pencil:Pencil,crayons:Crayons,yellowflower:YellowFlower,cap:Cap,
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
