import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,stepCar,swapCar,SPECS} from '../public/car-physics.js';
import {gpTurns} from '../public/gp-path.js';
import {gp,gridStart} from '../public/course.js';
import {CITY,ROAD,deltaS,wrapS} from '../public/track.js';
import {Heat} from '../public/heat.js';
import {advanceRemote,cleanMotion} from '../public/remote-pose.js';
import {createRooms} from '../rooms.mjs';
import {createRelay} from '../relay.mjs';

const flat=(s,o)=>{o.k=o.b=o.g=o.vc=0;};
function drive(c,t,input){
 for(let i=0;i<Math.round(240*t);i++)stepCar(c,{sport:true,...input},1/240,flat);
}
function rolling(spec,u=32){
 const c=createCar(0,0,spec);c.u=u;c.gear=Math.floor(u/10);return c;
}
const angle=c=>Math.atan2(-c.v,c.u)*180/Math.PI;

for(const spec of Object.values(SPECS)){
 test(spec.id+' holds nitro through upshifts, drains one tank and earns charge back',()=>{
  const car=rolling(spec),normal=rolling(spec),gas={throttle:1,nitro:true};
  drive(car,3,gas);drive(normal,3,{throttle:1});
  assert.ok(car.u-normal.u>4&&car.nitro<.45&&car.nitro>.22);
  assert.equal(swapCar(car,SPECS.bmw).nitro,car.nitro);
  drive(car,3,gas);assert.ok(car.gear>3);assert.equal(car.nitro,0);assert.equal(car.nitroActive,false);
  drive(car,1,{throttle:1});assert.ok(car.nitro<.06);
  drive(car,23,{throttle:.6});assert.equal(car.nitro,1);
  for(const input of [{throttle:1,brake:1},{throttle:1,driftMode:true},{throttle:0}]){
   const c=rolling(spec,input.throttle===0?22:30);
   drive(c,.3,{nitro:true,...input});
   assert.equal(c.nitro,1);
  }
  const stopped=createCar(0,0,spec);drive(stopped,.12,gas);assert.equal(stopped.nitro,1);
  drive(stopped,2,{reverse:true,nitro:true});assert.equal(stopped.nitro,1);
 });
 for(const driftAngle of [40,80])test(spec.id+' can use the '+driftAngle+'° tune through the fourth Kaze corner and unwind before the next turn',()=>{
  const bend=gpTurns[3],entry=gp.section(bend.entry),hit={};
  const car=rolling(spec,driftAngle===40?35.5:35);
  car.s=CITY-entry.z;car.x=entry.x;car.psi=Math.atan2(entry.ux,-entry.uz);
  const input={sport:true,driftAngle,steer:Math.sign(bend.angle),throttle:1,driftMode:true};
  let peak=0;
  for(let i=0;i<240*6;i++){
   stepCar(car,input,1/240,flat);
   assert.ok(gp.near(car.x,CITY-car.s,hit)<-car.spec.width/2,'stay inside the kerb');
   peak=Math.max(peak,Math.abs(angle(car)));
   if(hit.s>bend.apex+24)input.steer=0;
   if(hit.s>bend.exit)break;
  }
  assert.ok(hit.s>=bend.exit&&Math.abs(peak-driftAngle)<(driftAngle===40?8:2));
  drive(car,1.6,{throttle:1});
  assert.ok(Math.abs(angle(car))<2&&car.drift<.01);
 });
 test(spec.id+' sweeps through 35 degrees into full lock without a hold or second kick',()=>{
  for(const steer of [-1,1])for(const u of [28,35,50]){
   const car=rolling(spec,u);
   const input={steer,driftMode:true,driftAngle:80,throttle:1};
   let last=0;
   for(let i=0;i<30;i++){
    drive(car,.1,input);
    const current=angle(car)*steer;
    if(last>23&&last<74)assert.ok(current-last>1.6&&current-last<4.5,
     'angle progress over 100 ms at '+u+' m/s was '+(current-last).toFixed(2));
    last=current;
   }
   assert.ok(Math.abs(last-80)<1);
  }
 });
 test(spec.id+' can hold a deep slide on either lock and recover without reversing',()=>{
  for(const steer of [-1,1])for(const driftAngle of [55,80]){
   const c=rolling(spec,35),input={throttle:1,steer,driftMode:true,driftAngle};
   drive(c,.8,input);
   assert.ok(angle(c)*steer>20&&angle(c)*steer<45);
   drive(c,2.2,input);
   assert.ok(Math.abs(angle(c)*steer-driftAngle)<2);
   assert.ok(c.u>0&&c.steer*steer<-.6);
   assert.ok(c.gear>=2,'avoid first-gear kickdown while the car is sideways');
   drive(c,.2,{throttle:1});
   assert.ok(angle(c)*steer>driftAngle*.7);
   drive(c,2,{throttle:1});
   assert.ok(Math.abs(angle(c))<1&&c.drift<.01);
  }
 });
 test(spec.id+' can exit a powered drift at turn four without running wide',()=>{
  const bend=gpTurns[3],entry=gp.section(bend.entry+3),hit={};
  const c=rolling(spec,35.5);
  c.s=CITY-entry.z;c.x=entry.x;c.psi=Math.atan2(entry.ux,-entry.uz);
  const turn={sport:true,steer:Math.sign(bend.angle),driftMode:true,driftAngle:80,throttle:1};
  const exit={sport:true,throttle:1};
  // Leave about one frame at 16 FPS between arriving and starting the drift.
  drive(c,15/240,exit);
  const release=Math.round(2.8*240);
  for(let i=0;i<240*4.75;i++){
   if(i===release)assert.ok(Math.abs(angle(c))>77);
   stepCar(c,i<release?turn:exit,1/240,flat);
   assert.ok(gp.near(c.x,CITY-c.s,hit)<-c.spec.width/2);
  }
  assert.ok(hit.s>bend.exit&&Math.abs(angle(c))<2&&c.u>35);
 });
 test(spec.id+' holds speed under power and slows on lift, braking, grass or natural drag',()=>{
  const speed=c=>Math.hypot(c.u,c.v);
  for(const steer of [-1,1]){
   const c=rolling(spec,35),natural={...c};
   const held={driftMode:true,steer,throttle:1,driftAngle:80};
   drive(c,3,held);
   drive(natural,3,{...held,driftCarry:false});
   assert.ok(speed(c)>=34.7&&speed(c)<37);
   assert.ok(speed(natural)<speed(c)-2&&angle(natural)*steer>76);
   const lift={...c},brake={...c},grass={...c};
   drive(c,1,held);drive(lift,1,{...held,throttle:0});drive(brake,1,{brake:1});
   for(let i=0;i<240;i++)stepCar(grass,{...held,sport:true},1/240,(s,o)=>{flat(s,o);o.runoff=1;});
   assert.ok(speed(c)>34.7&&speed(c)<37);
   for(const other of [lift,brake,grass])assert.ok(speed(other)<speed(c)-1);
  }
 });
 test(spec.id+' holding Space tightens the line and restores nitro',()=>{
  for(const steer of [-1,1]){
   const c=rolling(spec,30);c.nitro=.25;
   drive(c,.13,{steer,throttle:1});
   drive(c,.48,{steer,throttle:1,driftMode:true});
   const inside={...c},coast=rolling(spec,30);coast.nitro=c.nitro;
   drive(c,1.55,{driftMode:true,throttle:1});drive(inside,1.55,{driftMode:true,steer,throttle:1});drive(coast,1.55,{throttle:1});
   assert.ok(angle(c)*steer>10);
   assert.ok(angle(inside)*steer>angle(c)*steer+5);
   assert.ok(c.nitro>coast.nitro+.025);
   const radius=x=>Math.hypot(x.u,x.v)/Math.abs(x.r);
   assert.ok(radius(inside)<radius(c)*.93,'pressing into the turn tightens the line');
   drive(c,.18,{steer:-steer});drive(c,1.5,{});
   assert.ok(Math.abs(angle(c))<1&&Math.abs(c.r)<.04);
  }
 });
}

test('Kaze runoff is drivable and the barrier is solid beyond it',()=>{
 for(const side of [-1,1]){
  const car=createCar(CITY-side*11,60);car.psi=Math.PI/2;
  assert.deepEqual(gp.contacts(car,()=>1),[]);
  car.s=CITY-side*14.25;assert.ok(gp.contacts(car,()=>1).length);
  assert.ok(Math.abs(car.s-CITY)<13.6);
 }
});
test('a repeated poll cannot consume another driver’s progress allowance',()=>{
 const heat=new Heat(),p={...gridStart('gp'),id:'a',ready:1,sentAt:1};
 heat.update(0,[p]);heat.update(4,[p]);heat.update(4.19,[p]);
 p.sentAt=201;p.x+=16;
 const result=heat.update(4.2,[p]);
 assert.ok(result.rows[0].progress>5);
});
const player={x:0,distance:CITY,speed:35,lateral:0,yawRate:0,steer:0,heading:Math.PI/2,score:0};
test('both room transports preserve full countersteer, sample time and sideways velocity',async()=>{
 const local=createRooms(),relay=createRelay(new Map());
 const msg={...player,sentAt:1420,steer:-1.19,lateral:-8,yawRate:.35,slide:.9,nitro:true};
 const a=local.join('gp-1','A','gp'),b=local.join('gp-1','B','gp');
 local.state(a.token,msg);
 const c=await relay('join',{mode:'gp'}),d=await relay('join',{mode:'gp'});
 await relay('state',{token:c.token,local:msg});
 const state=await relay('state',{token:d.token,local:player});
 for(const p of [local.state(b.token,player).players[0],state.players[0]]){
  assert.equal(p.steer,msg.steer);
  assert.deepEqual(cleanMotion(p),cleanMotion(msg));
 }
 assert.equal(cleanMotion({steer:90}).steer,1.21);
 assert.equal(cleanMotion({lateral:Infinity}).lateral,0);
});
test('constant speed stays continuous through jitter, stale polls and a delayed frame',()=>{
 const pose={},delays=[.025,.032,.14,.048,.072,.02,.04],samples=[];
 let previous,packet,worst=0;
 for(let i=0;i<=300;i++){
  const t=i/60;
  if(i%6===0){
   const delay=i===0?0:delays[(i/6)%delays.length];
   samples.push({...player,sentAt:1+t*1000,x:35*t,seen:t*1000,arrive:t+delay});
  }
  for(const p of samples)if(!p.received&&p.arrive<=t){p.received=true;packet=p;}
  advanceRemote(pose,{...packet},1/60,t*1000);
  if(i>45){
   const speed=(pose.x-previous)*60;
   assert.ok(speed>25&&speed<45,'speed '+speed);
   worst=Math.max(worst,Math.abs(speed-35));
  }
  previous=pose.x;
 }
 assert.ok(worst<6);
 assert.ok(pose.frames.length<=12&&Math.abs(pose.distance-CITY)<1e-5);
});
test('a sliding driver travels sideways while heading wraps, then stops on packet loss',()=>{
 const pose={},p={...player,sentAt:100,seen:0,heading:Math.PI-.02,lateral:-9};
 advanceRemote(pose,p,1/60,0);
 for(let i=1;i<=12;i++)advanceRemote(pose,p,1/60,i*1000/60);
 assert.ok(pose.x>1&&pose.distance<CITY-4);
 advanceRemote(pose,{...p,sentAt:300,seen:200,heading:-Math.PI+.02,x:1.9,distance:CITY-7},1/60,210);
 assert.ok(Math.abs(pose.heading-Math.PI)<.08);
 for(let i=0;i<120;i++)advanceRemote(pose,p,1/60,230+i*1000/60);
 assert.ok(CITY-pose.distance<19);
 advanceRemote(pose,{...p,sentAt:2600,seen:2500,x:682},1/60,2500);assert.equal(pose.x,682);
});
test('remote buffering follows a closed expressway across its seam',()=>{
 const pose={},road=ROAD.skyline,start=road.start+road.length-3;
 for(let i=0;i<60;i++){
  const j=Math.floor(i/6)*6;
  const p={...player,heading:0,sentAt:1000+j*1000/60,seen:j*1000/60,distance:wrapS(start+35*j/60)};
  advanceRemote(pose,p,1/60,i*1000/60);
 }
 assert.ok(deltaS(pose.distance,start)>26&&deltaS(pose.distance,start)<36);
});

test('a delayed forward update catches up over multiple frames',()=>{
 const pose={};
 let p={...player,sentAt:1,seen:0};
 for(let i=0;i<=180;i++){
  if(i>=42&&i%6===0)p={...p,x:35*i/60,sentAt:1+i*1000/60,seen:i*1000/60};
  const before=pose.x;
  advanceRemote(pose,p,1/60,i*1000/60);
  if(i)assert.ok(pose.x>=before&&pose.x-before<.8);
 }
 assert.ok(pose.x>99&&pose.x<=105);
});
