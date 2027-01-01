import {QUALITY} from '../public/performance.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {register} from 'node:module';
import * as T from '../public/assets/three.module.js';
import {modelGeometry} from './model-fixture.mjs';

register('./three-hooks.mjs',import.meta.url);
const {CockpitMirrors}=await import('../public/cockpit-mirrors.js');

function makeRide(id){
 const model=modelGeometry(new URL('../public/assets/'+id+'.glb',import.meta.url));
 if(id==='bmw'){
  const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3());
  model.rotation.y=Math.PI;model.scale.setScalar(4.65/Math.max(size.x,size.z));
  box.setFromObject(model);
  const center=box.getCenter(new T.Vector3());
  model.position.sub(center);
  model.position.y=-box.min.y;
 }
 const parts=new T.Group();parts.add(model);
 return {id,parts,hubs:new T.Group(),eye:[-.35,1,.13]};
}

for(const id of ['bmw','aventador','p1'])test(id+' glass still matches the packed model',()=>{
 const mirrors=new CockpitMirrors(),ride=makeRide(id);
 mirrors.fit(ride);
 const {position,uv}=ride.mirrors.geometry.attributes;
 const panes=[new T.Box3(),new T.Box3(),new T.Box3()];
 const point=new T.Vector3();
 for(let i=0;i<position.count;i++){
  point.fromBufferAttribute(position,i);
  const k=point.x<-.4?0:point.x>.4?2:1;
  panes[k].expandByPoint(point);
  const x=uv.getX(i),y=uv.getY(i);
  assert(x>=0&&x<=1&&y>=0&&y<=1);
  if(k===0)assert(x>.5);
  if(k===2)assert(x<.5);
 }
 for(const [i,box] of panes.entries()){
  const size=box.getSize(new T.Vector3());
  assert(size.x>.12&&size.x<.27&&size.y>.04&&size.y<.14,'glass dimensions '+size.toArray());
  assert(i===1?box.min.y>.91:box.min.y>.7);
 }
});

test('mirror shader warm-up uses the rear target and restores the canvas before the GPU finishes',async()=>{
 const mirrors=new CockpitMirrors(),scene=new T.Scene(),previous={};
 let done;
 const renderer={
  target:previous,getRenderTarget(){return this.target;},setRenderTarget(t){this.target=t;},
  compileAsync(world,cam){
   assert.equal(world,scene);assert.equal(cam,mirrors.camera);assert.equal(this.target,mirrors.target);
   return new Promise(resolve=>{done=resolve;});
  }
 };
 const ready=mirrors.warm(renderer,scene);
 assert.equal(renderer.target,previous);
 done();await ready;
 renderer.compileAsync=()=>{throw Error('compile failed');};
 assert.throws(()=>mirrors.warm(renderer,scene),/compile failed/);
 assert.equal(renderer.target,previous);
});

test('rear frustum follows the car, skips chase and restores render state on errors',()=>{
 const mirrors=new CockpitMirrors(),ride=makeRide('p1');
 mirrors.fit(ride);
 const root=new T.Group();root.add(ride.parts);root.position.set(30,0,70);
 root.rotation.y=Math.PI/2;
 assert.equal(mirrors.prepare(ride,false,false,.018),null);
 const frustum=mirrors.prepare(ride,true,true,.018);
 assert(frustum.containsPoint(new T.Vector3(49,1,70)));
 assert(!frustum.containsPoint(new T.Vector3(11,1,70)));
 const previous={},renderer={
  shadowMap:{autoUpdate:true},target:previous,
  getRenderTarget(){return this.target;},setRenderTarget(t){this.target=t;},
  render(){assert(root.visible&&!ride.parts.visible&&!ride.hubs.visible);assert(!this.shadowMap.autoUpdate);throw Error('render failed');}
 };
 assert.throws(()=>mirrors.render(renderer,null,ride),/render failed/);
 assert.equal(renderer.target,previous);
 assert(renderer.shadowMap.autoUpdate&&ride.parts.visible&&ride.hubs.visible);
 renderer.render=()=>{};
 mirrors.render(renderer,null,ride);
 assert(ride.mirrors.visible);
 assert.equal(mirrors.prepare(ride,true,true,.01),null);
 assert.equal(mirrors.prepare(ride,false,true,.014),null);
 assert(!ride.mirrors.visible);
});
test('the blur exclusion follows each piece of glass through FOV and seat motion',()=>{
 const projector=new T.Vector3(),camera=new T.PerspectiveCamera(76,16/9,.035,14000);
 const masks=[0,1,2].map(()=>({value:new T.Vector4()}));
 const uniforms={glass0:masks[0],glass1:masks[1],glass2:masks[2]};
 for(const id of ['bmw','aventador','p1']){
  const ride=makeRide(id),mirrors=new CockpitMirrors();
  mirrors.fit(ride);mirrors.prepare(ride,true,false,.02);
  ride.mirrors.visible=true;
  const p=ride.mirrors.geometry.attributes.position;
  for(const fov of [55,76,92]){
   camera.fov=fov;camera.aspect=fov===55?4/3:16/9;
   camera.position.set(-.37+.001*(fov-76),1.08,.12);
   camera.rotation.set(-.11,.04,.01);camera.updateProjectionMatrix();
   mirrors.project(camera,uniforms);
   for(const {value:r} of masks)assert(r.z>r.x&&r.w>r.y);
   for(let i=0;i<p.count;i++){
    projector.fromBufferAttribute(p,i);
    const r=masks[projector.x<-.4?0:projector.x>.4?2:1].value;
    projector.applyMatrix4(ride.mirrors.matrixWorld).project(camera);
    const x=.5+.5*projector.x,y=.5+.5*projector.y;
    assert(x>=r.x-1e-6&&x<=r.z+1e-6&&y>=r.y-1e-6&&y<=r.w+1e-6);
   }
  }
  mirrors.prepare(ride,false,false,.016);
  mirrors.project(camera,uniforms);
  assert(masks.every(({value:r})=>r.x>r.z));
 }
});

test('each preset resizes the single rear camera and respects its refresh budget',()=>{
 const mirrors=new CockpitMirrors(),ride=makeRide('bmw');
 mirrors.fit(ride);
 for(const q of Object.values(QUALITY)){
  let frames=0;
  for(let i=0;i<120;i++){
   if(mirrors.prepare(ride,true,q.lean,1/120,q.mirrorWidth))frames++;
   ride.mirrors.visible=true;
  }
  assert.equal(mirrors.target.width,q.mirrorWidth);
  assert.equal(mirrors.target.height,q.mirrorWidth/4);
  assert(Math.abs(frames-(q.lean?30:60))<=1);
 }
});
