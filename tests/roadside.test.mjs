import assert from 'node:assert/strict';
import test from 'node:test';
import {register} from 'node:module';
import * as T from '../public/assets/three.module.js';
import {GRAND} from '../public/track.js';
import {overcastDaylight} from '../public/weather.js';
import {modelGeometry} from './model-fixture.mjs';
register('./three-hooks.mjs',import.meta.url);
const {groundAt,point,slopes}=await import('../public/alpine-terrain.js');
const {shrubLeaves,groundCover}=await import('../public/understory.js');
const {firs}=await import('../public/trees.js');

test('the fir bark and shadow passes use the same slope at every detail level',()=>{
 const root=new T.Group(),camera=new T.PerspectiveCamera();
 const model=modelGeometry(new URL('../public/assets/forest.glb',import.meta.url));
 const kit=Object.fromEntries(model.children.map(p=>[p.name,p.children[0].geometry]));
 const {update}=firs(root,{...kit,canopy:null,bark:null,needles:null});
 const site={x:3,y:.18,z:4,w:12,h:14,tint:1,rotation:0,gradeX:.625,gradeZ:-.75};
 const cells=new Map([['0,0',[site]]]);
 for(const lean of [true,false]){
  update(camera,lean,cells,(x,z)=>Math.floor(x/260)+','+Math.floor(z/260),!lean);
  const bark=root.getObjectByName('Fir trunk');
  assert.equal(bark.count,1);
  const fit=bark.geometry.attributes.rootGrade;
  assert.equal(fit.getX(0),site.gradeX);
  assert.equal(fit.getY(0),site.gradeZ);
  assert.equal(bark.material.defines.FIT_ROOTS,1);
  assert.equal(bark.customDepthMaterial.defines.FIT_ROOTS,1);
 }
});

test('the overcast white point fades out at night, in rain, snow and clear weather',()=>{
 const daylight={cloud:1,rain:0,snow:0};
 assert.equal(overcastDaylight(daylight,1),1);
 assert.equal(overcastDaylight(daylight,0),0);
 for(const data of [{rain:.71},{snow:1},{cloud:0}]){
  assert.equal(overcastDaylight({...daylight,...data},1),0);
 }
 const transition=overcastDaylight({...daylight,rain:.32},1);
 assert(transition>0&&transition<1);
});

test('planting and offset boulders follow actual triangles on both banks and the seam',()=>{
 const root=new T.Group();
 const chunks=slopes(root,new T.MeshBasicMaterial({side:T.DoubleSide}));
 const ray=new T.Raycaster();
 ray.ray.direction.set(0,-1,0);
 for(const s of [0,.1,520.3,534.1,7125.8,13420.37,45676.4,55223.6,GRAND.length-.2]){
  const p=point(s);
  for(const n of [-1,1])for(const [d,a] of [[10.37,0],[12.27,-3.31],[15.3,2.2],[22.71,-1.9],[41.43,1.02]]){
   const y=groundAt(s,p,n,d,a);
   ray.ray.origin.set(p.x+n*d*Math.cos(p.h)-a*Math.sin(p.h),p.y+175,p.z+n*d*Math.sin(p.h)+a*Math.cos(p.h));
   const hits=ray.intersectObjects(chunks,false);
   assert(hits.some(hit=>Math.abs(hit.point.y-y)<.01),'bank '+[s,n,d,a,y,hits[0]?.point.y]);
  }
 }
});

test('understory has solid blades with stable silhouettes across runs',()=>{
 const node=modelGeometry(new URL('../public/assets/city/bush.glb',import.meta.url));
 node.traverse(o=>{if(o.isMesh)o.material.alphaTest=o.material.name.startsWith('Leaf')?.5:0;});
 for(const make of [()=>shrubLeaves(node),groundCover]){
  const a=make(),b=make();
  const {position,normal,color}=a.geometry.attributes;
  assert(position.count>500&&position.count===normal.count&&position.count===color.count);
  assert(position.array.every(Number.isFinite));
  assert.deepEqual(position.array,b.geometry.attributes.position.array);
  assert.equal(a.material.alphaTest,0);
  assert(!a.material.transparent);
 }
});
