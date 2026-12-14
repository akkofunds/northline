import {nearbyTraffic,LANES} from './circuit-traffic.js';
import {LENGTHS,KINDS} from './traffic-config.js';
import {wrapS} from './track.js';
// Traffic is packed per guest, with enough motion data for prediction between updates.
export const packFleet=fleet=>fleet.map(t=>[t.id,+t.distance.toFixed(2),+t.speed.toFixed(2),t.color,t.braking?1:0,t.kind||0,t.lane,+t.x.toFixed(2),+(t.vx||0).toFixed(2),t.signal||0]);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const unpackFleet=data=>data.filter(t=>Array.isArray(t)&&t.length===10&&t.every(Number.isFinite)).map(t=>{
 const kind=clamp(Math.round(t[5]),0,KINDS-1);
 return {id:t[0],distance:wrapS(t[1]),speed:clamp(t[2],0,90),color:clamp(Math.round(t[3]),0,7),braking:!!t[4],kind,length:LENGTHS[kind],lane:clamp(Math.round(t[6]),0,LANES-1),x:clamp(t[7],-12,12),vx:clamp(t[8],-4,4),signal:Math.sign(t[9])};
});
// The vehicles a guest draws, moved on by the age of the snapshot.
export function snapshotTraffic(snapshot,distance,x=0,age=0){
 const elapsed=Math.max(0,Math.min(1,age)),fleet=snapshot.fleet||[];
 return nearbyTraffic(fleet.map(t=>({...t,distance:wrapS(t.distance+t.speed*elapsed),x:(t.x||0)+(t.vx||0)*Math.min(.28,elapsed)})),distance,undefined,x);
}
