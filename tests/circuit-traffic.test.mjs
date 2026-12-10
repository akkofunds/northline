import assert from 'node:assert/strict';
import {createCircuitTraffic,stepCircuitTraffic,nearbyTraffic,LANES,TOTAL_TRAFFIC,KIND} from '../public/circuit-traffic.js';
import {TRACK_LENGTH} from '../public/track.js';
import {TRAFFIC_CONFIG} from '../public/traffic-config.js';
// The whole population lives on the loop and keeps driving: no one is lost,
// everyone stays in a lane, and every kind (semis and pickups included) is out there.
const fleet=createCircuitTraffic(42);for(let i=0;i<1800;i++)stepCircuitTraffic(fleet,[],1/30);
assert.equal(fleet.length,TOTAL_TRAFFIC);assert(fleet.every(t=>Number.isInteger(t.lane)&&t.lane>=0&&t.lane<LANES&&Number.isFinite(t.x)&&Number.isFinite(t.distance)&&t.distance>=0&&t.distance<TRACK_LENGTH&&t.speed>=0));
const kinds=[0,0,0,0];for(const t of fleet)kinds[t.kind]++;assert(kinds[KIND.semi]>30&&kinds[KIND.pickup]>50,'semis '+kinds[KIND.semi]+', pickups '+kinds[KIND.pickup]);
assert(fleet.every(t=>t.kind!==KIND.semi||t.lane>0),'semis stay out of the fast lane');
const mean=fleet.reduce((a,t)=>a+t.speed,0)/fleet.length*3.6;assert(mean>65&&mean<100,'flowing like a busy expressway: '+mean.toFixed(0)+' km/h');
// Wherever you are on the loop there is traffic around you, ahead and behind.
for(let s=0;s<TRACK_LENGTH;s+=397){const cars=nearbyTraffic(fleet,s);assert(cars.length>20&&cars.length<=TRAFFIC_CONFIG.render,'traffic near '+s+': '+cars.length);
 assert(cars.some(t=>t.z<0&&t.z>-300),'ahead at '+s);assert(cars.some(t=>t.z>0),'behind at '+s);assert.equal(new Set(cars.map(t=>t.id)).size,cars.length);}
console.log(`PASS ${TOTAL_TRAFFIC} drivers on the loop (${kinds[KIND.semi]} semis, ${kinds[KIND.pickup]} pickups) at ${mean.toFixed(0)} km/h, traffic around every point`);
