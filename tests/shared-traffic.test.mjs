import assert from 'node:assert/strict';
import {createCircuitTraffic,stepCircuitTraffic,nearbyTraffic,TOTAL_TRAFFIC} from '../public/circuit-traffic.js';
import {packFleet,unpackFleet,snapshotTraffic} from '../public/traffic-snapshot.js';
import {TRACK_LENGTH,sOnA,sOnB} from '../public/track.js';
const fleet=createCircuitTraffic(733);for(let i=0;i<100;i++)stepCircuitTraffic(fleet,[],.05);
const packet=JSON.parse(JSON.stringify(packFleet(fleet))),snapshot={fleet:unpackFleet(packet)};
assert.equal(snapshot.fleet.length,TOTAL_TRAFFIC);
for(const distance of [0,sOnA(2300),sOnA(4700),sOnB(7200),TRACK_LENGTH-20]){
 const actual=snapshotTraffic(snapshot,distance),expected=nearbyTraffic(fleet,distance);
 // The same vehicles (positions travel rounded to a centimetre, so two at
 // almost the same range may swap places in the list or at its far end).
 assert(actual.length>20&&actual.length<=150&&actual.length===expected.length);const byId=new Map(expected.map(t=>[t.id,t]));
 assert(actual.filter(t=>!byId.has(t.id)).length<=2,'guests draw the same vehicles');
 for(const a of actual){const e=byId.get(a.id);if(!e)continue;assert(Math.abs(a.z-e.z)<.01);assert.equal(a.color,e.color);assert.equal(a.kind,e.kind);assert.equal(a.length,e.length);assert(Math.abs(a.x-e.x)<.006);assert.equal(a.lane,e.lane);assert.equal(a.signal,e.signal);assert(Math.abs(a.vx-e.vx)<.006);}
 assert(actual.some(t=>t.z>0)&&actual.some(t=>t.z<0));
}
assert.deepEqual(snapshotTraffic(snapshot,2500),snapshotTraffic(snapshot,2500));
// Guests see lane changes in progress: someone is mid-change after a minute.
for(let i=0;i<1200&&!fleet.some(t=>t.vx);i++)stepCircuitTraffic(fleet,[],.05);
const moving=fleet.find(t=>t.vx),guest=unpackFleet(JSON.parse(JSON.stringify(packFleet(fleet)))).find(t=>t.id===moving.id);
assert(moving&&Math.abs(guest.x-moving.x)<.006&&Math.sign(guest.vx)===Math.sign(moving.vx)&&guest.signal===moving.signal&&guest.signal!==0);
// Malformed or hostile packets: wrong shapes are dropped, values are clamped.
assert.equal(unpackFleet([[3,120.5,25,2,0,1]]).length,0);
const hostile=unpackFleet([[3,-120.5,400,99,0,9,7,99,40,-5]])[0];assert.equal(hostile.lane,2);assert.equal(hostile.kind,3);assert.equal(hostile.x,12);assert.equal(hostile.speed,90);assert(hostile.distance>0&&hostile.distance<TRACK_LENGTH);
console.log('PASS full-fleet private snapshots: same IDs, kinds, paint, lanes, lane changes, indicators and positions, on both carriageways and across the loop seam');
