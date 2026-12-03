import assert from 'node:assert/strict';
import {trafficSpawn,recoverVehicle,recoveryLane} from '../public/traffic-layout.js';
import {createVehicle} from '../public/driving.js';
const traffic=Array.from({length:30},(_,i)=>trafficSpawn(i,30,()=>.5));
assert.equal(traffic.filter(t=>t.z>0).length,10);assert.equal(traffic.filter(t=>t.z<0).length,20);assert(traffic.every(t=>Math.abs(t.z)>50));
const obstacles=[{x:-6,z:2},{x:-2,z:5},{x:2,z:50},{x:6,z:10}];assert.equal(recoveryLane(obstacles),2);
const v=createVehicle();v.distance=400;v.speed=-5;v.heading=2;v.knockX=7;v.knockZ=3;v.yawRate=.8;recoverVehicle(v,.25,obstacles);assert.equal(v.distance,400);assert.equal(v.x,2);assert.equal(v.heading,.25);assert.equal(v.speed,0);assert.equal(v.knockX+v.knockZ+v.yawRate,0);
console.log('PASS: traffic ahead and behind with safe initial spacing; recovery selects clearest lane and clears stuck velocity without resetting progress.');
