import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {GRAND,frame} from '../public/track.js';
import {gp} from '../public/course.js';
import {GP_WALL} from '../public/gp-path.js';
import * as T from '../public/assets/three.module.js';
register('./three-hooks.mjs',import.meta.url);
const {passWalls}=await import('../public/pass-walls.js');

for(const course of [gp,null]){
 const name=course?'Kaze GP':'Alpenpass';
 test(name+' retaining walls are finite and outside the driving corridor on both sides',()=>{
  const root=new T.Group(),chunks=passWalls(root,null,course);
  const length=course?.length??GRAND.length,clearance=course?GP_WALL:9;
  assert(chunks.length>0);
  const cells=new Map(),cell=x=>Math.floor(x/16),key=(i,j)=>i*65536+j;
  for(let s=0;s<length;s+=2){
   const p=course?course.section(s):frame(GRAND.start+s);
   const k=key(cell(p.x),cell(p.z));
   if(!cells.has(k))cells.set(k,[]);
   cells.get(k).push([p.x,p.z]);
  }
  for(const {geometry:g} of chunks){
   assert(Number.isFinite(g.boundingSphere.radius));
   for(const attr of Object.values(g.attributes))assert(attr.array.every(Number.isFinite));
   const p=g.attributes.position;
   for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),a=cell(x),b=cell(z);
    for(let u=a-1;u<=a+1;u++)for(let v=b-1;v<=b+1;v++){
     const section=cells.get(key(u,v));
     if(!section)continue;
     for(const [cx,cz] of section)assert((cx-x)**2+(cz-z)**2>=clearance**2);
    }
   }
  }
 });
}
