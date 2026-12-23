import assert from 'node:assert/strict';
import {test} from 'node:test';
import {register} from 'node:module';
import * as T from '../public/assets/three.module.js';
import {modelGeometry} from './model-fixture.mjs';
import {gp} from '../public/course.js';
import {GRAND} from '../public/track.js';

register('./three-hooks.mjs',import.meta.url);
const {fitRoadKit}=await import('../public/road-kit.js');
function kit(){
 const source=modelGeometry(new URL('../public/assets/road-kit.glb',import.meta.url));
 for(const part of source.children){
  // The test fixture represents a single primitive as a child mesh.
  part.geometry=part.children[0].geometry;
 }
 return source;
}
for(const course of [gp,null])test((course?'Kaze':'Alpenpass')+' hardware follows both sides through bends and the lap seam',()=>{
 const root=new T.Group(),update=fitRoadKit(root,course,kit()),length=(course||GRAND).length;
 const mesh=course?'KerbRibs':'RailShoe',m=new T.Matrix4();
 const expected=course?['StormDrain',mesh]:['StormDrain',mesh,'RoadStud'];
 assert.deepEqual(root.children.map(o=>o.name),expected);
 const buffers=root.children.map(o=>o.instanceMatrix.array);
 let full=0,quiet=0;
 for(const lean of [true,false]){
  for(let s=-1;s<length+150;s+=97){
   update(s,lean);
   for(const [i,part] of root.children.entries()){
    assert.equal(buffers[i],part.instanceMatrix.array);
    assert(part.count<=part.instanceMatrix.count);
    assert.equal(part.visible,part.count>0);
    if(part.name!==mesh)continue;
    if(lean)quiet+=part.count;else full+=part.count;
    for(let k=0;k<part.count;k++){
     part.getMatrixAt(k,m);
     const determinant=m.determinant();
     assert(m.elements.every(Number.isFinite));
     assert(determinant>.85&&determinant<1.15,'nondegenerate module following the chord');
     assert(m.elements[5]>.95,'up axis follows grade');
    }
   }
  }
 }
 assert(quiet>0&&full>quiet);
 const positions=root.getObjectByName(mesh).geometry.attributes.position;
 const b=new T.Box3().setFromBufferAttribute(positions);
 if(course)assert(b.min.x>=0&&b.max.x<1.13&&b.max.y<.09);
 else assert(b.min.x>-.05&&b.max.x<.48&&b.min.y>.12&&b.max.y<1);
});
