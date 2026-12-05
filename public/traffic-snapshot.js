import {nearbyTraffic} from './circuit-traffic.js';
// Send the whole circuit, not the host's render window. IDs determine fixed lanes.
export const packFleet=fleet=>fleet.map(t=>[t.id,+t.distance.toFixed(3),+t.speed.toFixed(3),t.color,t.braking?1:0]);
export const unpackFleet=data=>data.filter(t=>Array.isArray(t)&&t.length===5&&t.every(Number.isFinite)).map(([id,distance,speed,color,braking])=>({id,distance,speed,color,braking:!!braking,lane:id%4,x:(id%4-1.5)*4}));
export function snapshotTraffic(snapshot,distance,age=0){
 const elapsed=Math.max(0,Math.min(.25,age));
 const fleet=snapshot.fleet||snapshot.traffic||[];
 return nearbyTraffic(fleet.map(t=>({...t,distance:(Number.isFinite(t.distance)?t.distance:snapshot.distance-t.z)+t.speed*elapsed})),distance);
}
