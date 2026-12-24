import type {SceneName} from './scenes'

// TypeScript checks that every scene has a key. The home screen only needs
// these names to plan a lesson, without downloading all the model answers.
const available:Record<SceneName,1>={
 airplane:1,apples:1,autumn:1,baby:1,bag:1,baggage:1,ball:1,balloons:1,
 banana:1,bench:1,berries:1,bike:1,birds:1,boat:1,boilpot:1,bolt:1,
 books:1,boxcup:1,branch:1,bridge:1,bus:1,butterfly:1,cap:1,castle:1,
 cat:1,caterpillar:1,charging:1,clock:1,coffee:1,cottage:1,crab:1,crayons:1,
 cyclehelm:1,damage:1,deskbook:1,dockship:1,duck:1,ducklings:1,eggs:1,fish:1,
 flame:1,flowers:1,hatching:1,heli:1,jumper:1,kite:1,kitten:1,ladder:1,
 lava:1,melting:1,moon:1,mug:1,orbit:1,passes:1,pencil:1,penguin:1,
 puppy:1,rabbit:1,rain:1,redcar:1,ringbell:1,rivertent:1,rocket:1,seaotter:1,
 seaturtle:1,snow:1,solarroof:1,spill:1,stars:1,sun:1,sunset:1,surf:1,
 tableball:1,tapleak:1,tennis:1,toast:1,train:1,umbrella:1,weighbox:1,windy:1,
 yellowflower:1,
}
export function hasPicture(name?:string):name is SceneName{
 return !!name&&Object.hasOwn(available,name)
}
