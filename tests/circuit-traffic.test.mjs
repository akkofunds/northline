import assert from 'node:assert/strict';
import {createCircuitTraffic,stepCircuitTraffic,nearbyTraffic,trafficView,LANES,TOTAL_TRAFFIC,KIND} from '../public/circuit-traffic.js';
import {CIRCUITS,roadAt,wrapS} from '../public/track.js';
import {TRAFFIC_CONFIG} from '../public/traffic-config.js';
// The whole population lives on the three expressways
// and keeps driving: no one is lost, everyone stays in a lane on
// a circuit, and every kind (semis and pickups included) is out there.
const fleet=createCircuitTraffic(42);for(let i=0;i<1800;i++)stepCircuitTraffic(fleet,[],1/30);
assert.equal(fleet.length,TOTAL_TRAFFIC);assert(fleet.every(t=>Number.isInteger(t.lane)&&t.lane>=0&&t.lane<LANES&&Number.isFinite(t.x)&&Number.isFinite(t.distance)&&roadAt(t.distance).closed&&wrapS(t.distance)===t.distance&&t.speed>=0));
const share=CIRCUITS.map(c=>fleet.filter(t=>roadAt(t.distance)===c).length);
CIRCUITS.forEach((c,i)=>assert(share[i]/(c.length/1000)>25,`${c.name}: ${share[i]} vehicles on ${(c.length/1000).toFixed(1)} km`));
const kinds=[0,0,0,0];for(const t of fleet)kinds[t.kind]++;assert(kinds[KIND.semi]>30&&kinds[KIND.pickup]>50,'semis '+kinds[KIND.semi]+', pickups '+kinds[KIND.pickup]);
assert(fleet.every(t=>t.kind!==KIND.semi||t.lane>0),'semis stay out of the fast lane');
const mean=fleet.reduce((a,t)=>a+t.speed,0)/fleet.length*3.6;assert(mean>65&&mean<100,'flowing like a busy expressway: '+mean.toFixed(0)+' km/h');
// Wherever you are on either circuit there is traffic around you, ahead and behind.
for(const c of CIRCUITS)for(let l=0;l<c.length;l+=397){const s=c.start+l,cars=nearbyTraffic(fleet,s);assert(cars.length>20&&cars.length<=TRAFFIC_CONFIG.render,'traffic near '+s+': '+cars.length);
 assert(cars.some(t=>t.z<0&&t.z>-300),'ahead at '+s);assert(cars.some(t=>t.z>0),'behind at '+s);assert.equal(new Set(cars.map(t=>t.id)).size,cars.length);}
console.log(`PASS ${TOTAL_TRAFFIC} drivers on all three circuits (${share.join(' / ')}; ${kinds[KIND.semi]} semis, ${kinds[KIND.pickup]} pickups) at ${mean.toFixed(0)} km/h, traffic around every point`);

// Rendering twice can reuse records without mutating a packet retained by a peer.
{
 const view=trafficView(110),s=CIRCUITS[0].start;
 const packet=nearbyTraffic(fleet,s,110),snapshot=structuredClone(packet);
 const a=nearbyTraffic(fleet,s,110,0,undefined,view),record=a[0];
 assert.deepEqual(a,packet);
 const b=nearbyTraffic(fleet,s+140,110,0,undefined,view);
 assert.equal(a,b);assert.equal(record,b[0]);assert.deepEqual(packet,snapshot);
 assert.deepEqual(b,nearbyTraffic(fleet,s+140,110));
}
