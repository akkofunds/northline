import assert from 'node:assert/strict';
import {LOOP_LENGTH,roadPoint,relativePoint,roadX,roadSlope,rampCenter,rampBounds,loopDelta} from '../public/route.js';
import {createCircuitTraffic,stepCircuitTraffic,nearbyTraffic,LANES} from '../public/circuit-traffic.js';
for(let s=-1000;s<LOOP_LENGTH;s+=73){const a=roadPoint(s),b=roadPoint(s+LOOP_LENGTH);assert(Math.hypot(a.x-b.x,a.z-b.z)<1e-8);assert(Math.abs(roadX(s)-roadX(s+LOOP_LENGTH))<1e-8);assert(Math.abs(roadSlope(s)-roadSlope(s+LOOP_LENGTH))<1e-8);const local=relativePoint(s,6,s);assert(Math.abs(local.x-6)<1e-8);assert(Math.abs(local.z)<1e-8);}
assert.equal(rampCenter(0),28);assert.equal(rampCenter(420),6);assert(rampBounds(0,28).left>20);assert.equal(loopDelta(2,LOOP_LENGTH-2),4);
const fleet=createCircuitTraffic(42);for(let i=0;i<1200;i++)stepCircuitTraffic(fleet,[],.05);assert.equal(fleet.length,900);assert(fleet.every(t=>Number.isInteger(t.lane)&&t.lane>=0&&t.lane<LANES&&Number.isFinite(t.x)));for(let s=0;s<LOOP_LENGTH;s+=111){const cars=nearbyTraffic(fleet,s);assert(cars.length>20&&cars.length<=96);assert(cars.filter(t=>t.z<0&&t.z> -200).length>=1);assert(cars.some(t=>t.z>0));assert(new Set(cars.map(t=>t.id)).size===cars.length);}
console.log('PASS closed circuit seam, entrance, persistent 900-car population and traffic all around the loop');
