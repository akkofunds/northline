import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import * as T from '../public/assets/three.module.js';
import {treeSites} from '../public/woodland-layout.js';
import {roundedWheelGeometry} from '../public/wheel-detail.js';
import {modelGeometry} from './model-fixture.mjs';
import {gpPath} from '../public/gp-path.js';
import {createCar} from '../public/car-physics.js';

register('./three-hooks.mjs',import.meta.url);
const {ridgeField,woodedRidges}=await import('../public/kaze-foothills.js');
const {tyreSmoke,skidMarks}=await import('../public/drift.js');
const {windscreen,glassAirflow,lensActive}=await import('../public/windscreen.js');
const {weatherUniforms}=await import('../public/weather.js');

test('tree spacing respects trunk size across cell boundaries and repeats for other drivers',()=>{
 const candidates=[[6.9,-.1,16],[7.1,.1,11],[6.9,-.1,1],[-.1,-7.1,21],[.1,-6.9,12],[4,-7,2],[4.3,-7,2],[13,0,3]];
 for(let driver=0;driver<2;driver++){
  const plant=treeSites();
  assert.deepEqual(candidates.map(p=>plant(...p)),[true,false,false,true,false,false,true,true]);
 }
});

test('foothills leave the road and both shoulders clear for the complete Kaze lap',()=>{
 const {h,cols,pitch,west,north}=ridgeField();
 assert(h.every(Number.isFinite));
 assert(h.some(y=>y>30));
 for(const [x,z] of gpPath){
  const i=Math.round((x-west)/pitch),j=Math.round((z-north)/pitch);
  for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)assert(h[(j+b)*(cols+1)+i+a]<-2.85);
 }
});

test('the ridge pass only draws trees admitted by the shared spacing check',()=>{
 const root=new T.Group(),grove=new T.Mesh(new T.PlaneGeometry());
 const reserve=treeSites();
 let planted=0,rejected=0;
 woodedRidges(root,grove,(x,z,h)=>{
  if(!reserve(x,z,h)){rejected++;return false;}
  planted++;return true;
 });
 const crowns=root.children.filter(o=>o.isInstancedMesh);
 assert(planted>0&&rejected>0);
 assert.equal(crowns.reduce((n,m)=>n+m.count,0),planted);
});

for(const id of ['aventador','p1'])test(id+' steering wheel refinement preserves the shared mesh and UVs',()=>{
 const model=modelGeometry(new URL('../public/assets/'+id+'.glb',import.meta.url));
 let checked=0;
 model.getObjectByName('SteeringWheel').traverse(o=>{
  if(!o.isMesh||!['InteriorA','CabinTrim'].includes(o.material.name))return;
  const source=o.geometry,count=source.index.count,pos=source.attributes.position.count;
  const g=roundedWheelGeometry(source);
  assert.equal(source.index.count,count);
  assert.equal(source.attributes.position.count,pos);
  assert.equal(g.index.count,count*4);
  assert(g.attributes.position.count>pos);
  assert(g.boundingSphere.radius>0);
  if(source.attributes.uv)assert.equal(g.attributes.uv.count,g.attributes.position.count);
  for(const a of Object.values(g.attributes))assert(a.array.every(Number.isFinite));
  checked++;
 });
 assert(checked>0);
});

test('drift plumes mix, reuse a single 3D texture and clear after grip returns',()=>{
 const scene=new T.Scene(),smoke=tyreSmoke(scene);
 skidMarks(scene);
 const mesh=scene.getObjectByName('Tyre smoke'),g=mesh.geometry;
 const field=mesh.material.uniforms.clouds.value;
 assert(field.isData3DTexture);
 assert.equal(field.image.data.length,64**3*4);
 assert.equal(scene.children[1].material.uniforms.grain.value,field);
 const matrix=new T.Matrix4();
 for(const low of [false,true]){
  const car=createCar();
  car.u=30;car.drift=1;car.v=14;car.spinSpeed=10;
  for(let i=0;i<110;i++)smoke(car,matrix.makeTranslation(i*.1,0,-i*.74),.03,low,0);
  assert(mesh.visible&&g.instanceCount>0&&g.instanceCount<=g.attributes.puff.count);
  assert(g.attributes.entrainment.array.subarray(0,g.instanceCount).some(x=>x>0));
  assert(g.attributes.wake.array.every(Number.isFinite));
  car.drift=car.v=car.spinSpeed=0;
  for(let i=0;i<100;i++)smoke(car,matrix,.03,low,0);
  assert.equal(g.instanceCount,0);
  assert.equal(mesh.visible,false);
 }
});

test('wet cockpit blending resets when changing quality or leaving rain',()=>{
 const m=new T.MeshPhysicalMaterial({name:'BMW interior glazing'});
 const ride={cabin:{glazing:[{inside:m}]}};
 windscreen(ride);
 const rain=weatherUniforms.rainAmount;
 const original=rain.value;
 try{
  for(const [level,post,wet] of [[1,true,true],[1,false,false],[1,true,true],[0,true,false]]){
   rain.value=level;
   glassAirflow(25,ride,post);
   assert.equal(lensActive(),wet);
   assert.equal(m.blending,wet?T.CustomBlending:T.NormalBlending);
  }
 }finally{
  rain.value=original;
  glassAirflow(0,ride,false);
 }
});
