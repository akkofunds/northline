import {TOTAL_TRAFFIC} from '../public/circuit-traffic.js';
import {TRAFFIC_CONFIG} from '../public/traffic-config.js';
import assert from 'node:assert/strict';
import {createCircuitTraffic,stepCircuitTraffic,nearbyTraffic,trafficLane} from '../public/circuit-traffic.js';
import {packFleet,unpackFleet,snapshotTraffic} from '../public/traffic-snapshot.js';
const fleet=createCircuitTraffic(733);for(let i=0;i<100;i++)stepCircuitTraffic(fleet,[],.05);
const packet=JSON.parse(JSON.stringify(packFleet(fleet))),snapshot={fleet:unpackFleet(packet)};
assert.equal(snapshot.fleet.length,TOTAL_TRAFFIC);
for(const distance of [0,2300,4700,7200,9350]){
 const actual=snapshotTraffic(snapshot,distance),expected=nearbyTraffic(fleet,distance);
 assert(actual.length>20&&actual.length<=96);assert.deepEqual(actual.map(t=>t.id),expected.map(t=>t.id));
 for(let i=0;i<actual.length;i++){assert(Math.abs(actual[i].z-expected[i].z)<.001);assert.equal(actual[i].color,expected[i].color);assert(Math.abs(actual[i].x-expected[i].x)<.006);assert.equal(actual[i].lane,expected[i].lane);assert.equal(actual[i].signal,expected[i].signal);assert(Math.abs(actual[i].vx-expected[i].vx)<.006);}
 assert(actual.some(t=>t.z>0)&&actual.some(t=>t.z<0));
}
assert.deepEqual(snapshotTraffic(snapshot,2500),snapshotTraffic(snapshot,2500));
// Guests see lane changes in progress: someone is mid-change after a minute.
for(let i=0;i<1200&&!fleet.some(t=>t.vx);i++)stepCircuitTraffic(fleet,[],.05);
const moving=fleet.find(t=>t.vx),guest=unpackFleet(JSON.parse(JSON.stringify(packFleet(fleet)))).find(t=>t.id===moving.id);
assert(moving&&Math.abs(guest.x-moving.x)<.006&&Math.sign(guest.vx)===Math.sign(moving.vx)&&guest.signal===moving.signal&&guest.signal!==0);
// Older six-field packets still unpack, with each car in its starting lane.
const legacy=unpackFleet([[3,120.5,25,2,0,1]])[0];assert.equal(legacy.lane,trafficLane(3).lane);assert.equal(legacy.x,trafficLane(3).x);assert.equal(legacy.signal,0);
assert.equal(unpackFleet([[3,120.5,25,2,0,1,7,99,40,-5]])[0].lane,2,'hostile values are clamped');
console.log('PASS full-fleet private snapshots: same IDs, paint, lanes, lane changes, indicators and positions for friends kilometers ahead/behind and across lap seam');
