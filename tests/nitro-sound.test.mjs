import assert from 'node:assert/strict';
import test from 'node:test';
import {nitroSound,engineState} from '../public/car-audio.js';
import {EngineDSP,ENGINES} from '../public/engine-dsp.js';
import {createCar,SPECS} from '../public/car-physics.js';

test('nitro has an opening hiss, rising intake note and quieter cockpit mix',()=>{
 const car=createCar(0,0,SPECS.bmw);
 car.rpm=3500;car.nitroActive=true;car.nitroPower=.1;
 const open=nitroSound(car);
 car.rpm=6300;car.nitroPower=1;
 const full=nitroSound(car),cabin=nitroSound(car,true);
 assert.ok(open.hiss>full.hiss&&full.hiss>0);
 assert.ok(full.rush>open.rush&&full.low>open.low);
 assert.ok(cabin.hiss<full.hiss&&cabin.rush<full.rush);
 assert.equal(engineState(car).nitro,1);
 assert.equal(nitroSound(car,false,false).hiss,0);
 car.nitroActive=false;
 assert.equal(engineState(car).nitro,0);
 assert.equal(nitroSound(car).rush,0);
 assert.equal(nitroSound(car).hiss,0);
});

for(const id of ['bmw','aventador','p1'])test(id+' exhaust changes under boost and cuts during upshifts',()=>{
 const render=nitro=>{
  const dsp=new EngineDSP(24000,ENGINES[id],3);
  dsp.set({engine:id,rpm:SPECS[id].redline*.8,throttle:1,nitro,volume:1});
  const L=new Float32Array(128),R=new Float32Array(128);
  for(let i=0;i<80;i++)dsp.process(L,R,L.length);
  assert.ok(L.every(Number.isFinite)&&R.every(Number.isFinite));
  const boosted=L.slice();
  assert.ok(Math.abs(dsp.nitro-nitro)<.01);
  dsp.set({cut:1});
  for(let i=0;i<16;i++)dsp.process(L,R,L.length);
  assert.ok(dsp.nitro<.01);
  return boosted;
 };
 const normal=render(0),boost=render(1);
 assert.ok(normal.some((sample,i)=>Math.abs(sample-boost[i])>.001));
});
