import {TOTAL_TRAFFIC} from '../public/circuit-traffic.js';
import {TRAFFIC_CONFIG} from '../public/traffic-config.js';
import assert from 'node:assert/strict';
import {createCircuitTraffic,stepCircuitTraffic,nearbyTraffic} from '../public/circuit-traffic.js';
import {packFleet,unpackFleet,snapshotTraffic} from '../public/traffic-snapshot.js';
const fleet=createCircuitTraffic(733);for(let i=0;i<100;i++)stepCircuitTraffic(fleet,[],.05);
const packet=JSON.parse(JSON.stringify(packFleet(fleet))),snapshot={fleet:unpackFleet(packet)};
assert.equal(snapshot.fleet.length,TOTAL_TRAFFIC);
for(const distance of [0,2300,4700,7200,9350]){
 const actual=snapshotTraffic(snapshot,distance),expected=nearbyTraffic(fleet,distance);
 assert(actual.length>20&&actual.length<=96);assert.deepEqual(actual.map(t=>t.id),expected.map(t=>t.id));
 for(let i=0;i<actual.length;i++){assert(Math.abs(actual[i].z-expected[i].z)<.001);assert.equal(actual[i].color,expected[i].color);assert.equal(actual[i].x,expected[i].x);}
 assert(actual.some(t=>t.z>0)&&actual.some(t=>t.z<0));
}
assert.deepEqual(snapshotTraffic(snapshot,2500),snapshotTraffic(snapshot,2500));
console.log('PASS full-fleet private snapshots: same IDs, paint, lanes and positions for friends kilometers ahead/behind and across lap seam');
