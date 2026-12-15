import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,SPECS,stepCar} from '../public/car-physics.js';

const flat=(s,o)=>{o.k=o.b=o.g=o.vc=0;};
function drive(c,t,input){
 for(let i=0;i<Math.round(240*t);i++)stepCar(c,{sport:true,...input},1/240,flat);
}
function rolling(spec,u){
 const c=createCar(0,0,spec);c.u=u;c.gear=Math.max(1,Math.floor(u/10));return c;
}
const angle=c=>Math.atan2(-c.v,c.u)*180/Math.PI;
for(const spec of Object.values(SPECS)){
 test(spec.id+' turns tighter at parking, approach and highway speeds',()=>{
  for(const u of [4,20,30,48,70]){
   const base=rolling(spec,u),street=rolling(spec,u);
   drive(base,1,{sport:false,steer:1,throttle:.4});
   drive(street,1,{steer:1,throttle:.4});
   assert.ok(street.r>base.r*1.1,'yaw response at '+u);
   if(u===4)assert.ok(street.steer>spec.maxSteer);
   if(u>=20)assert.ok(street.x>base.x*1.1);
   // At walking speeds the centre of mass follows a tighter arc than
   // the nose. Rear tyre slip separates sliding from ordinary rotation.
   assert.ok(Math.abs(street.slipRear)<.09);
   if(u>=20)assert.ok(Math.abs(angle(street))<6);
  }
 });
 test(spec.id+' handbrake supports a sustained slide in both directions and a clean release',()=>{
  for(const side of [-1,1]){
   const c=rolling(spec,30);
   drive(c,.18,{steer:side,throttle:1});
   drive(c,1.2,{steer:side,handbrake:true,throttle:1});
   assert.ok(angle(c)*side>16&&angle(c)*side<32);
   assert.ok(c.u>18&&c.r*side>0);
   drive(c,1.4,{throttle:.4});
   assert.ok(Math.abs(angle(c))<2&&Math.abs(c.r)<.12);
   assert.ok(c.drift<.01&&!c.reverse);
  }
 });
 test(spec.id+' straight handbrake does not kick the tail out and S never shifts to reverse',()=>{
  const c=rolling(spec,24);
  drive(c,.75,{handbrake:true});
  assert.ok(c.u<23&&c.drift===0&&c.r===0);
  drive(c,5,{brake:1});
  assert.ok(!c.reverse&&Math.abs(c.u)<.1);
  drive(c,.9,{reverse:true});assert.ok(c.reverse&&c.u<0);
  drive(c,3,{brake:1});assert.ok(Math.abs(c.u)<.1&&!c.reverse);
 });
}
