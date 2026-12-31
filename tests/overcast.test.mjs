import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {modelGeometry} from './model-fixture.mjs';
import {forecast} from '../public/weather.js';
import {winterTwigs} from '../public/winter-twigs.js';
import {GRAND,frame} from '../public/track.js';
import * as T from '../public/assets/three.module.js';
register('./three-hooks.mjs',import.meta.url);
const {valleyLines}=await import('../public/valley-lines.js');

test('overcast is dry and switching to it lets the asphalt dry after a shower',()=>{
 const f=forecast();
 f.set('overcast',true);
 assert.equal(f.state.rain,0);
 assert.equal(f.state.wet,0);
 assert.equal(f.state.cloud,1);
 f.set('storm',true);
 f.set('overcast');
 for(let i=0;i<300;i++)f.update(1/30);
 assert(f.state.wet>.5&&f.state.wet<1);
 for(let i=0;i<6000;i++)f.update(1/30);
 assert(f.state.wet<.001);
});

test('packed hardwoods keep enough branch ends to grow matching winter silhouettes',()=>{
 const kit=modelGeometry(new URL('../public/assets/forest.glb',import.meta.url));
 for(const name of ['OakWood','AshWood']){
  const base=kit.getObjectByName(name).children[0].geometry;
  const a=winterTwigs(base,145),b=winterTwigs(base,145);
  assert(a.attributes.position.count>9000);
  assert(a.attributes.position.array.every(Number.isFinite));
  assert.deepEqual(a.attributes.position.array,b.attributes.position.array);
  assert.equal(a.attributes.twigWidth.count,a.attributes.position.count);
  assert(a.attributes.twigWidth.array.every(w=>w>0&&w<.003));
  assert(a.boundingSphere.radius<1.1);
 }
});

test('towers stay outside the guardrails and wires clear all parts of the pass',()=>{
 const root=new T.Group();
 valleyLines(root);
 const road=new Map();
 const key=(i,j)=>i*65536+j;
 for(let s=0;s<GRAND.length;s+=2){
  const p=frame(GRAND.start+s);
  const k=key(Math.floor(p.x/16),Math.floor(p.z/16));
  if(!road.has(k))road.set(k,[]);
  road.get(k).push(p);
 }
 assert.equal(root.children.length,6);
 for(const mesh of root.children){
  const p=mesh.geometry.attributes.position;
  assert(p.array.every(Number.isFinite));
  const tower=mesh.name==='Lattice towers';
  for(let i=0;i<p.count;i+=2){
   const steps=tower?1:5;
   for(let j=0;j<=steps;j++){
    const t=j/steps;
    const x=p.getX(i)*(1-t)+p.getX(i+1)*t;
    const z=p.getZ(i)*(1-t)+p.getZ(i+1)*t;
    const y=p.getY(i)*(1-t)+p.getY(i+1)*t;
    const a=Math.floor(x/16),b=Math.floor(z/16);
    for(let u=a-1;u<=a+1;u++)for(let v=b-1;v<=b+1;v++){
     for(const spot of road.get(key(u,v))||[]){
      if((x-spot.x)**2+(z-spot.z)**2<12**2)assert(y-spot.y>8,mesh.name+' near '+x+', '+z);
     }
    }
   }
  }
 }
});
