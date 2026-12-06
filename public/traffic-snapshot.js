import {nearbyTraffic,trafficLane,LANES} from './circuit-traffic.js';
// Send the whole circuit, not the host's render window: where each car is
// along the loop and across the road (lane, offset, sideways speed and
// indicator), so guests see the same lane changes and blinkers as the host.
export const packFleet=fleet=>fleet.map(t=>[t.id,+t.distance.toFixed(3),+t.speed.toFixed(3),t.color,t.braking?1:0,t.model||0,t.lane,+t.x.toFixed(2),+(t.vx||0).toFixed(2),t.signal||0]);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Older six-field packets carry no lane: those cars sit in their starting lane.
export const unpackFleet=data=>data.filter(t=>Array.isArray(t)&&(t.length===6||t.length===10)&&t.every(Number.isFinite)).map(t=>{
 const [id,distance,speed,color,braking,model]=t,start=trafficLane(id),car={id,distance,speed,color,model,braking:!!braking,...start,vx:0,signal:0};
 if(t.length===10){car.lane=clamp(Math.round(t[6]),0,LANES-1);car.x=clamp(t[7],-30,12);car.vx=clamp(t[8],-3,3);car.signal=Math.sign(t[9]);}
 return car;
});
export function snapshotTraffic(snapshot,distance,age=0){
 const elapsed=Math.max(0,Math.min(.25,age));
 const fleet=snapshot.fleet||snapshot.traffic||[];
 return nearbyTraffic(fleet.map(t=>({...t,distance:(Number.isFinite(t.distance)?t.distance:snapshot.distance-t.z)+t.speed*(t.direction||1)*elapsed,x:(t.x||0)+(t.vx||0)*elapsed})),distance);
}
