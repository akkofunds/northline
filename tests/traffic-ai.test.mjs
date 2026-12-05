import assert from 'node:assert/strict';
import {createCircuitTraffic,stepCircuitTraffic,FORWARD_TRAFFIC,TOTAL_TRAFFIC} from '../public/circuit-traffic.js';
import {LOOP_LENGTH,wrapDistance} from '../public/route.js';
const fleet=createCircuitTraffic(735),preferred=fleet.map(t=>t.cruise),lanes=fleet.map(t=>t.x);
assert.equal(FORWARD_TRAFFIC,450);assert.equal(TOTAL_TRAFFIC,900);
for(const direction of [1,-1]){const cars=fleet.filter(t=>t.direction===direction);assert.equal(cars.length,450);const counts=[0,1,2,3].map(l=>cars.filter(t=>t.lane===l).length);assert.deepEqual(counts,[113,113,112,112]);for(const t of cars){const leader=fleet[t.leaderId];assert.equal(leader.lane,t.lane);assert.equal(leader.direction,t.direction);}}

for(let lane=0;lane<4;lane++){const cars=fleet.filter(t=>t.lane===lane);assert(new Set(cars.map(t=>t.cruise)).size===cars.length);assert(cars.every(t=>t.cruise*3.6>=80&&t.cruise*3.6<=130));assert(new Set(cars.map(t=>t.speed.toFixed(1))).size>15);}
const samples=[[],[],[],[]];for(let seed=1;seed<=40;seed++)for(const t of createCircuitTraffic(seed))samples[t.lane].push(t.cruise*3.6);
const means=samples.map(a=>a.reduce((s,v)=>s+v,0)/a.length);assert(Math.max(...means)-Math.min(...means)<.7,'No lane-specific preferred speed distribution');
let minimum=Infinity;for(let frame=0;frame<12000;frame++){stepCircuitTraffic(fleet,[],.05);if(frame%20===0)for(const t of fleet){const leader=fleet[t.leaderId];minimum=Math.min(minimum,wrapDistance((leader.distance-t.distance)*t.direction)-4.6);assert(Number.isFinite(t.speed)&&t.speed>=0&&t.acceleration>=-t.emergencyBrake-.001);}}
assert(minimum>0,'Ten minutes of following must not overlap cars');assert.deepEqual(fleet.map(t=>t.cruise),preferred);assert.deepEqual(fleet.map(t=>t.x),lanes);assert.equal(fleet.length,TOTAL_TRAFFIC);
const a=createCircuitTraffic(82),b=createCircuitTraffic(82);for(let i=0;i<600;i++)stepCircuitTraffic(a,[],1/30);for(let i=0;i<2400;i++)stepCircuitTraffic(b,[],1/120);for(let i=0;i<a.length;i++)assert(Math.abs(a[i].distance-b[i].distance)<1e-7);
// A stopped participant affects its own lane; neighboring lane keeps its controller.
const c=createCircuitTraffic(19),d=createCircuitTraffic(19),car=c[0],blocker={x:car.x,distance:wrapDistance(car.distance+65),speed:0,heading:0};let brakes=false;for(let i=0;i<180;i++){stepCircuitTraffic(c,[blocker],1/30);stepCircuitTraffic(d,[],1/30);brakes||=c[0].braking;}assert(brakes);assert(c[0].speed<d[0].speed);assert.equal(c[1].speed,d[1].speed);
console.log(`PASS independent speeds (lane means ${means.map(v=>v.toFixed(1))}), 450 cars per direction, 10-minute following (minimum gap ${minimum.toFixed(2)}m), fixed lanes, player reaction and 30/120 Hz equivalence`);
