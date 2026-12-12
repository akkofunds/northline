import {CIRCUITS,LANES,laneOffset} from './track.js';
// Shared server/client tuning. This is a game setting, not a per-player
// density slider. The fleet is shared between the circuits by length (the
// ramps carry no traffic).
const VEHICLES=1900,CIRCUIT_LENGTH=CIRCUITS.reduce((sum,r)=>sum+r.length,0);
export const TRAFFIC_CONFIG=Object.freeze({vehicles:VEHICLES,lanes:LANES,vehiclesPerKmPerLane:VEHICLES/(CIRCUIT_LENGTH/1000*LANES),minKph:78,maxKph:142,wallWindow:12,step:1/30,packetSize:120,render:150,renderRange:1100});
// Lane centres across a carriageway: lane 0 is the fast lane beside the
// median, lane 2 the slow lane by the shoulder, so "keep right" always means
// a higher lane number.
export const laneX=lane=>laneOffset(lane);
// Vehicle kinds: the hatchback, the BMW, the pickup and the semi in the
// traffic (KINDS of them), then the Aventador SVJ and the McLaren P1, only
// ever other players' cars.
export const KIND=Object.freeze({hatch:0,bmw:1,pickup:2,semi:3,aventador:4,p1:5});
export const KINDS=4;
// Body sizes (metres, mirrors excluded) and masses for collisions.
export const LENGTHS=Object.freeze([4.5,4.75,5.86,16.2,4.94,4.59]);
export const WIDTHS=Object.freeze([1.85,1.95,2.05,2.55,2.1,1.95]);
export const MASSES=Object.freeze([1350,1700,2650,16000,1770,1565]);
export function pickKind(random){const r=random();return r<.6?KIND.hatch:r<.8?KIND.bmw:r<.92?KIND.pickup:KIND.semi;}
export function driverProfile(random,kind=0){
 // Preferred speeds spread like a real urban expressway: most cars around
 // 108 km/h (sd 12), a few slow ones, the BMWs a little quicker, pickups a
 // touch slower; semis 82 to 98 km/h, keeping right, slow to accelerate.
 const normal=(random()+random()+random()+random()-2)*1.732,truck=kind===KIND.semi;
 let kph=(random()<.08?86+random()*10:108+normal*12)+(kind===KIND.bmw?5:kind===KIND.pickup?-3:0);
 if(truck)kph=82+random()*16;
 kph=Math.max(TRAFFIC_CONFIG.minKph,Math.min(TRAFFIC_CONFIG.maxKph,kph));
 return {cruise:kph/3.6,accelerationStrength:truck?.42+random()*.2:kind===KIND.pickup?.95+random()*.8:1.1+random()*1.2,comfortableBrake:truck?1.4+random()*.5:1.8+random()*1.2,emergencyBrake:truck?5+random():6.5+random()*2,
  reactionTime:.15+random()*.2,headway:truck?1.3+random()*.6:.7+random()*.7,minimumGap:truck?3+random()*1.5:2+random()*1.5,throttleResponse:truck?.7+random()*.4:.35+random()*.35,speedResponse:.25+random()*.35,
  // Lane changing: how much a driver weighs others, how strongly they return
  // right (slow drivers most; one in ten barely bother), signal and manoeuvre times.
  politeness:truck?.5+random()*.3:.1+random()*.4,keepRight:truck?.6:(random()<.1?0:.08+random()*.12)+.25*Math.max(0,Math.min(1,(110-kph)/25)),signalTime:truck?2+random()*1.5:1+random()*1.2,changeTime:truck?5+random()*2:2.8+random()*1.6,patience:truck?3+random()*3:.8+random()*1.6,
  // A slow wander around the preferred speed, so the traffic never settles into a fixed pattern.
  wobble:random()*Math.PI*2,wobbleRate:.02+random()*.04};
}
