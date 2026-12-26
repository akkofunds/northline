import test from 'node:test';
import assert from 'node:assert/strict';
import {InstancedBufferAttribute} from '../public/assets/three.module.js';
import {passBank,passDepth,GP_WALL} from '../public/gp-path.js';
import {mountainGrid,uploadInstances} from '../public/render-budget.js';

test('instance uploads reuse the live prefix when a pooled fleet shrinks',()=>{
 const matrices=new InstancedBufferAttribute(new Float32Array(160),16);
 uploadInstances(matrices,9);
 const range=matrices.updateRanges[0];
 assert.deepEqual(range,{start:0,count:144});
 matrices.clearUpdateRanges();
 uploadInstances(matrices,3);
 assert.equal(matrices.updateRanges.length,1);
 assert.equal(matrices.updateRanges[0],range);
 assert.equal(range.count,48);
 uploadInstances(matrices,0);
 assert.equal(matrices.version,2);
});

test('all terrain densities close every border with consistent winding and complete coverage',()=>{
 for(const step of [1,2,4]){
  const n=32,tri=mountainGrid(n,step);
  let area=0;
  const edges=new Set();
  for(let i=0;i<tri.length;i+=3){
   const [a,b,c]=tri.slice(i,i+3);
   const x=v=>v%(n+1),z=v=>Math.floor(v/(n+1));
   const det=(z(b)-z(a))*(x(c)-x(a))-(x(b)-x(a))*(z(c)-z(a));
   assert.ok(det>0);
   area+=det/2;
   for(const [p,q] of [[a,b],[b,c],[c,a]]){
    if(!edges.delete(q+','+p))edges.add(p+','+q);
   }
  }
  assert.equal(area,n*n);
  assert.equal(edges.size,4*n);
  for(const edge of edges){
   const [a,b]=edge.split(',').map(Number);
   assert.ok(Math.abs(a-b)===1||Math.abs(a-b)===n+1);
  }
 }
});

test('Kaze rock faces rise beyond the barriers and meet the verge at each end',()=>{
 for(let s=0;s<16200;s+=.5)for(const side of [-1,1]){
  const {shoulder,crest,base,top}=passBank(s,side);
  assert.ok(GP_WALL<20&&shoulder>20&&crest>shoulder&&crest<43);
  assert.ok(Number.isFinite(top)&&Number.isFinite(base));
  if(passDepth(s)<=3){
   assert.ok(Math.abs(base+3.5*(shoulder-20)/23)<1e-9);
   assert.ok(Math.abs(top+3.5*(crest-20)/23)<1e-9);
  }
 }
});
