import assert from 'node:assert/strict';
import {createVehicle,stepVehicle} from '../public/driving.js';
const forward={throttle:1,brake:0,steer:0,assisted:true};
function run(dt,seconds,input){const v=createVehicle();for(let t=0;t<seconds-dt/2;t+=dt)stepVehicle(v,input,dt);return v;}
const a=run(1/60,10,forward),b=run(1/120,10,forward);assert(a.speed>40&&a.speed<86);assert(Math.abs(a.distance-b.distance)<1);assert(Math.abs(a.x-2.25)<.0001);
const before=a.speed;for(let i=0;i<180;i++)stepVehicle(a,{...forward,throttle:0,brake:1},1/60);assert(a.speed<before*.3);
const turning=run(1/60,2,{...forward,steer:1});assert(turning.x>2.25);assert(Number.isFinite(turning.heading));assert(Math.abs(turning.heading)>.4);
const stopped=run(1/60,10,{throttle:0,brake:1,steer:1,assisted:true});assert.equal(stopped.speed,0);assert.equal(stopped.distance,0);
console.log('PASS: acceleration, braking, steering, standstill, and 60/120 Hz consistency.');

const free=createVehicle();free.speed=20;for(let i=0;i<30;i++)stepVehicle(free,{...forward,steer:1},1/60);for(let i=0;i<120;i++)stepVehicle(free,{...forward,throttle:0},1/60);const held=free.heading;for(let i=0;i<60;i++)stepVehicle(free,{...forward,throttle:0},1/60);assert(held>.1);assert(Math.abs(free.heading-held)<.002);assert(Math.abs(free.steer)<.001);
console.log('PASS: releasing steering preserves heading while front wheels center.');

const reverse=run(1/120,2,{throttle:0,brake:0,steer:0,reverse:true});assert(reverse.speed< -5);assert(reverse.distance<0);assert.equal(reverse.gear,'R');
const tight=run(1/120,1,{throttle:1,brake:0,steer:1});assert(tight.steer>.45);assert.equal(tight.roll,0);
console.log('PASS: usable low-speed steering lock, no body roll and reverse gear.');

for(const initial of [15,30,50]){const corner=createVehicle();corner.speed=initial;for(let i=0;i<240;i++)stepVehicle(corner,{...forward,steer:1},1/120);assert(corner.speed>initial+2,'Throttle must accelerate through a turn at ordinary driving speeds');assert(corner.steer>0&&corner.steer<=.65,'Visible wheels must use the effective steering angle');}
const parking=createVehicle();parking.speed=4;for(let i=0;i<120;i++)stepVehicle(parking,{throttle:0,brake:0,steer:1},1/120);assert(Math.abs(parking.speed/parking.yawRate)<6,'Low-speed turning radius should allow a tight parking maneuver');
console.log('PASS: acceleration through turns, consistent effective wheel angle at speed and low-speed turning radius.');

for(const initial of [25,40,55]){const v=createVehicle();v.speed=initial;for(let i=0;i<60;i++)stepVehicle(v,{throttle:1,brake:0,steer:1,assisted:true},1/120);assert(v.x-2.25>1.3,'Half-second highway steering must produce usable lateral movement');assert(v.yawRate*v.speed>17,'Road grip should reach its responsive cornering target');assert(Math.abs(v.yawRate-v.speed/2.82*Math.tan(v.steer))<.08,'Wheel angle must agree with turn radius');}
