import assert from 'node:assert/strict';
import {LOOP_LENGTH,EXIT_START,serviceCenter,serviceRight,hasServiceRoad,rampBounds,meetSpawn,roadHeading,roadX,LOOP_RADIUS} from '../public/route.js';
import {createVehicle,stepVehicle} from '../public/driving.js';
import {resolveBarriers} from '../public/collisions.js';
for(let s=EXIT_START;s<LOOP_LENGTH+420;s+=.5){assert(hasServiceRoad(s));const c=serviceCenter(s),b=rampBounds(s,c);assert(c-b.left>1.9&&b.right-c>1.9);assert(Math.abs(serviceCenter(s+.01)-c)<.01);assert(Math.abs(serviceRight(s+.01)-serviceRight(s))<.02);}
for(let i=0;i<20;i++){const p=meetSpawn(i),b=rampBounds(p.distance,p.x);assert(p.x>b.left+1&&p.x<b.right-1);}
assert(Math.abs(serviceCenter(LOOP_LENGTH-.001)-serviceCenter(.001))<.001);assert(Math.abs(serviceRight(LOOP_LENGTH-.001)-serviceRight(.001))<.001);
// Follow the actual branch with steering at 45 km/h, including seam and re-entry.
const v=createVehicle();v.distance=EXIT_START;v.x=6;v.speed=12.5;let impacts=0;
for(let i=0;i<16000&&v.distance<LOOP_LENGTH+430;i++){const target=Math.min(LOOP_LENGTH+420,v.distance+18),dx=serviceCenter(target)+roadX(target)-roadX(v.distance)-v.x;const aim=Math.atan2(dx,18)+(target-v.distance)/(2*LOOP_RADIUS);const error=aim-v.heading;const prev=v.distance;stepVehicle(v,{throttle:v.speed<12.5?.2:0,brake:0,steer:Math.max(-1,Math.min(1,error*3)),assisted:true},1/120);v.heading-=(v.distance-prev)/LOOP_RADIUS;v.x-=roadX(v.distance)-roadX(prev);impacts+=resolveBarriers(v,roadHeading(v.distance),rampBounds(v.distance,v.x)).filter(c=>c.impact>2).length;}
assert(v.distance>LOOP_LENGTH+420,'Exit must lead through the meet and back onto freeway');assert.equal(impacts,0,'Slip-road route must be drivable without hidden barriers');
console.log('PASS continuous exit, shared hangout spawn, lap seam, and driven return to the freeway');
