import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Afterfire,cleanFlash,tips} from '../public/afterfire.js';
import {SPECS,createCar,stepCar} from '../public/car-physics.js';

const dt=1/240;
for(const [id,spec] of Object.entries(SPECS)){
 test(id+' afterfire follows a loaded upshift and is silent on a light cruise',()=>{
  const car=createCar(0,0,spec),fx=new Afterfire();
  const road=(s,out)=>{out.g=out.k=out.vc=out.b=0;return out;};
  let events=0;
  for(let i=0;i<240*8;i++){
   const last=fx.packet;
   stepCar(car,{throttle:1},dt,road);fx.step(car,dt);
   if(fx.packet!==last){
    assert.ok(car.shiftTo>car.gear&&car.shift>0);
    assert.ok(car.rpm>.76*spec.redline);
    events++;
   }
  }
  assert.ok(events>0);
  fx.reset(car);
  for(let i=0;i<240*4;i++){
   car.throttle=.25;car.rpm=spec.redline*.37;
   fx.step(car,dt);
  }
  car.throttle=0;fx.step(car,dt);assert.equal(fx.packet,0);
 });
 test(id+' rapid lift makes a single pulse, cold, slow and reverse cars stay dark',()=>{
  const car=createCar(0,0,spec),fx=new Afterfire();
  function lift(u,reverse,n){
   fx.reset(car);Object.assign(car,{rpm:spec.redline*.81,throttle:.95,u,reverse});
   for(let i=0;i<n;i++)fx.step(car,dt);
   car.throttle=0;fx.step(car,dt);return fx.packet;
  }
  assert.equal(lift(24,false,3),0);assert.equal(lift(2,false,500),0);
  assert.equal(lift(12,true,500),0);const packet=lift(31,false,500);
  assert.ok(packet>0);assert.equal(cleanFlash(packet),packet);
  for(let i=0;i<480;i++)fx.step(car,dt);
  assert.equal(fx.packet,packet);
  assert.ok(tips[id].duration<.2);
 });
}
test('flash event packets reject invalid values',()=>{
 for(const v of [-1,9999999,'123',NaN,.25,Infinity,{}])assert.equal(cleanFlash(v),0);
});
