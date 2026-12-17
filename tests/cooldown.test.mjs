import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,SPECS,stepCar} from '../public/car-physics.js';
import {cooldownInput} from '../public/cooldown.js';
import {CITY} from '../public/track.js';
import {gp} from '../public/course.js';

const flat=(s,o)=>{o.k=o.vc=o.b=o.g=0;};
for(const spec of Object.values(SPECS)){
 test(spec.id+' continues after the flag and drives every turn on its own at 20 FPS',()=>{
  const c=createCar(CITY+4,5,spec);
  Object.assign(c,{u:77,gear:5,psi:Math.PI/2+.01,nitroActive:true});
  const h={};let distance=0;
  for(let i=0;i<18000;i++){
   const input=cooldownInput(c),speed=c.u;
   for(let j=0;j<12;j++)stepCar(c,input,1/240,flat);
   assert.ok(Math.abs(c.u-speed)<1&&c.u>15);
   assert.equal(c.nitroActive,false);
   assert.ok(gp.near(c.x,CITY-c.s,h)<-3);
   assert.ok(h.s>distance&&h.s-distance<4.5);
   distance=h.s;
   if(distance>gp.length-5)break;
  }
  assert.ok(distance>gp.length-5);
 });
}
