import test from 'node:test';
import assert from 'node:assert/strict';
import {BufferGeometry,InstancedBufferAttribute,PerspectiveCamera,Vector3} from '../public/assets/three.module.js';
import {drawRidge,uploadInstances} from '../public/render-budget.js';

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

test('distant mountain draw spans every visible direction across the seam and at steep angles',()=>{
 const cam=new PerspectiveCamera(55,16/9,.1,1000);
 const geo=new BufferGeometry(),columns=1440,stride=432;
 for(const pitch of [0,.58,-.85,Math.PI/2]){
  for(const yaw of [0,.04,-.04,-1,2,Math.PI]){
   cam.rotation.set(pitch,yaw,0,'YXZ');
   const direction=cam.getWorldDirection(new Vector3());
   drawRidge(geo,cam,direction,columns,stride);
   const first=geo.drawRange.start/stride,size=geo.drawRange.count/stride;
   assert.ok(first>=0&&first<columns&&size<=columns);
   if(pitch===0)assert.ok(size<columns*.4);
   if(pitch===Math.PI/2)assert.equal(size,columns);
   for(const x of [-1,0,1])for(const y of [-1,0,1]){
    const p=new Vector3(x,y,.5).unproject(cam);
    const column=Math.floor(Math.atan2(p.x,-p.z)*columns/(2*Math.PI));
    assert.ok((column-first+columns*2)%columns<size);
   }
  }
 }
});
