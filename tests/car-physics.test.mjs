import assert from 'node:assert/strict';
import {createCar,stepCar,resolveBarriers,collideCar,CAR} from '../public/car-physics.js';
const flat=(s,o)=>{o.k=0;o.g=0;o.b=0;o.vc=0;},dt=1/240;
function run(car,input,until,road=flat,max=60){let t=0;while(t<max){stepCar(car,typeof input==='function'?input(car,t):input,dt,road);t+=dt;if(until(car,t))break;}return t;}
// Straight line: an M4 Competition's numbers.
let c=createCar();const t100=run(c,{throttle:1},c=>c.u>=100/3.6);const t200=run(c,{throttle:1},c=>c.u>=200/3.6)+t100;
assert(t100>3.7&&t100<4.4,'0-100 km/h '+t100.toFixed(2)+' s');assert(t200>10.5&&t200<12.8,'0-200 km/h '+t200.toFixed(2)+' s');
c=createCar();run(c,{throttle:1},(c,t)=>t>45);assert(c.u*3.6>290&&c.u*3.6<305,'limited near 300 km/h: '+(c.u*3.6).toFixed(0));
c=createCar();c.u=100/3.6;c.gear=4;run(c,{brake:1},c=>c.u<=.01);assert(c.s>29&&c.s<37,'100-0 km/h in '+c.s.toFixed(1)+' m');
// Grip: about 1 g in a steady bend, and no spin from a held lock at speed.
c=createCar();c.u=25;c.gear=4;run(c,()=>({throttle:.35,steer:1}),(c,t)=>t>5,(s,o)=>{o.k=.01;o.g=0;o.b=0;o.vc=0;});assert(Math.abs(c.ay)/9.81>.85&&Math.abs(c.ay)/9.81<1.15,'lateral grip '+(Math.abs(c.ay)/9.81).toFixed(2)+' g');
// Stability control keeps the tail in line and the car turning; without it
// the car slides further but a held lock still does not spin it.
for(const [assists,kmh,most] of [[undefined,216,.1],[undefined,260,.12],['off',216,.25]]){c=createCar();c.u=kmh/3.6;c.gear=7;let worst=0;
 run(c,{throttle:.5,steer:1,assists},(car,t)=>{worst=Math.max(worst,Math.abs(Math.atan2(car.v,car.u)));return t>3;});
 assert(worst<most,`held lock at ${kmh} km/h, assists ${assists||'on'}: slip ${(worst*57.3).toFixed(1)}°`);if(!assists)assert(c.psi>.45,'keeps turning: '+(c.psi*57.3).toFixed(0)+'° in 3 s');}
// A fast sweeper well inside the grip (140 km/h round a 250 m radius, 0.6 g),
// with the driver holding the lane: no intervention.
c=createCar();c.u=38.9;c.gear=5;let dsc=0;run(c,car=>({throttle:Math.max(0,Math.min(1,(38.9-car.u)*.5+.3)),steer:Math.max(-1,Math.min(1,.15-car.x*.1-car.psi*3))}),(car,t)=>{if(car.esc)dsc++;return t>6;},(s,o)=>{o.k=1/250;o.g=0;o.b=0;o.vc=0;});
assert(Math.abs(c.x)<1&&Math.abs(c.ay)/9.81>.5,'holds the lane round the bend');assert.equal(dsc,0,'stability control stays out of a normal fast bend');
// The body moves on its springs: nose dives under braking, rolls out of a bend.
c=createCar();c.u=30;c.gear=5;run(c,{brake:1},(c,t)=>t>.4);assert(c.pitch>.01,'nose dives');
c=createCar();c.u=25;c.gear=4;run(c,{steer:1,throttle:.3},(c,t)=>t>1);assert(c.ay>3&&c.roll>.01,'turning right rolls the body left (outward)');
// A climb slows the car; reverse works from a standstill.
c=createCar();c.u=30;c.gear=6;run(c,{},(c,t)=>t>5,(s,o)=>{o.k=0;o.g=.06;o.b=0;o.vc=0;});assert(c.u<27,'a 6% climb slows a coasting car');
c=createCar();run(c,{brake:1},(c,t)=>t>1.5);assert.equal(c.gear,'R');assert(c.u<-2,'reverse');
// Barriers and other cars push back.
c=createCar(0,5);c.u=30;c.gear=5;c.psi=.35;let hit=null;run(c,{throttle:.3},(car,t)=>{const h=resolveBarriers(car,-6.9,8.4);if(h.length&&!hit)hit=h[0];return t>2;});assert(hit&&hit.impact>3,'wall strike');assert(c.x<=8.4-CAR.width/2+.05,'kept inside the barrier');assert(Math.abs(c.psi)<.2,'glances off along the wall');
c=createCar(0,0);c.u=35;const contact=collideCar(c,{x:0,z:4.5,heading:0,length:4.5,width:1.85,speed:25,lateral:0,mass:1350});assert(contact&&contact.impact>5&&c.u<35&&contact.impulse<0,'rear-ending a slower car slows you and pushes it on');
console.log(`PASS M4 physics: 0-100 ${t100.toFixed(2)} s, 0-200 ${t200.toFixed(1)} s, 300 km/h limiter, 100-0 in ~32 m, ~1 g grip, stability control, pitch and roll, grades, reverse, walls and contact`);
