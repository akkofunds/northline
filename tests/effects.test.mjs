import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import * as T from '../public/assets/three.module.js';
import {createCar,resolveBarriers} from '../public/car-physics.js';
import {tips} from '../public/afterfire.js';
register('./three-hooks.mjs',import.meta.url);
const {tyreSmoke,skidMarks}=await import('../public/drift.js');
const {impactSparks}=await import('../public/sparks.js');
const {exhaust}=await import('../public/flames.js');

test('smoke follows the wheel paths, stays bounded and clears when a friend leaves draw range',()=>{
 const scene=new T.Scene(),smoke=tyreSmoke(scene),matrix=new T.Matrix4();
 const plume=scene.getObjectByName('Tyre smoke'),car=createCar();
 car.u=30;
 smoke(car,matrix,.08,false,0);
 assert.equal(plume.visible,false);
 car.drift=1;car.v=14;car.spinSpeed=10;
 for(let step=0;step<80;step++){
  matrix.makeTranslation(step*.88,0,-step*2.4);
  smoke(car,matrix,.08,false,0);
 }
 const {instanceCount,attributes}=plume.geometry;
 assert.ok(instanceCount>120&&instanceCount<=attributes.source.count);
 const i=instanceCount-1;
 assert.ok(attributes.source.getZ(i)<attributes.source.getZ(i-2));
 assert.ok(Math.abs(attributes.source.getX(i)-attributes.source.getX(i-1)-car.spec.track)<.001);
 car.u=car.v=car.drift=car.spinSpeed=0;
 for(let step=0;step<40;step++)smoke(car,undefined,.08,true,1);
 assert.equal(plume.geometry.instanceCount,0);
 assert.equal(plume.visible,false);
 smoke.dispose();assert.equal(scene.children.length,0);
});

test('rubber tracks retain their width in a near-sideways slide and never link across a reset',()=>{
 const scene=new T.Scene(),mark=skidMarks(scene),matrix=new T.Matrix4();
 const car=createCar(),track={height:()=>0};
 Object.assign(car,{u:5,v:-31,drift:1});
 mark(car,matrix,.04,track);
 mark(car,matrix.makeTranslation(-1.24,0,-.2),.04,track);
 const g=scene.children[0].geometry,position=g.attributes.position;
 assert.equal(g.drawRange.count,12);
 assert.ok(Math.abs(position.getZ(0)-position.getZ(2))>.30);
 mark(car,matrix.makeTranslation(100,0,-1),.04,track);
 assert.equal(g.drawRange.count,12);
});

for(const id of Object.keys(tips))test(id+' exhaust lights only on a new event, tracks boost and disposes cleanly',()=>{
 const scene=new T.Scene(),body=new T.Group();scene.add(body);
 const jet=exhaust(body,true),road=scene.getObjectByName('Exhaust spill');
 const dt=1/60;
 jet.update(id,0,dt);
 assert.equal(jet.active,false);
 jet.update(id,490,dt);
 assert.equal(jet.tip,tips[id]);assert.equal(road.visible,true);
 for(let i=0;i<22;i++)jet.update(id,490,dt);
 assert.equal(jet.active,false);
 for(let i=0;i<20;i++)jet.update(id,490,dt,null,true);
 assert.ok(jet.intensity>.99);
 jet.update(id,490,dt,null,false);
 assert.ok(jet.intensity>0&&jet.intensity<1);
 for(let i=0;i<20;i++)jet.update(id,490,dt,null,false);
 assert.equal(jet.active,false);assert.equal(road.visible,false);
 jet.dispose();assert.equal(body.children.length,0);assert.equal(scene.children.length,1);
});

test('spark bursts begin on the struck side and expire, respecting the lean budget',()=>{
 const scene=new T.Scene(),update=impactSparks(scene),matrix=new T.Matrix4();
 const sparks=scene.getObjectByName('Impact sparks'),car=createCar(0,5.7);
 update(car,matrix,.04,[{forward:0,right:1,impact:.7}],true);
 assert.equal(sparks.visible,false);
 Object.assign(car,{u:38,psi:.4});
 const hits=resolveBarriers(car,-6,6);
 assert.ok(hits.some(h=>h.impact>2));
 update(car,matrix,.04,hits,true);
 const g=sparks.geometry;
 assert.ok(g.instanceCount>0&&g.instanceCount<=12);
 assert.ok(g.attributes.start.getX(0)>0&&g.attributes.start.getZ(0)<0);
 for(let i=0;i<20;i++)update(car,matrix,.04,[],true);
 assert.equal(sparks.visible,false);
});
