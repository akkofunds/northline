import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../public/assets/three.module.js';
import {modelGeometry,readModel} from './model-fixture.mjs';
import {fitCabin,fitDriver} from '../public/driver-rig.js';
import {rigCockpit} from '../public/bmw-cockpit.js';
import {shiftLamps} from '../public/driver-display.js';

const url=name=>new URL('../public/assets/'+name+'.glb',import.meta.url);
function kit(name){
 // The test decoder always emits a parent group. GLTFLoader collapses
 // single-primitive objects to a mesh in the production scene.
 const scene=modelGeometry(url(name)),result=new T.Group();
 for(const node of scene.children){
  const mesh=node.children[0];mesh.name=node.name;result.add(mesh);
 }
 return result;
}
const driver=kit('driver'),cabins=kit('cockpits');

for(const id of ['bmw','aventador','p1']){
 test(id+' grips sit inside the packed leather rim throughout a turn',()=>{
  const model=modelGeometry(url(id)),parts=new T.Group();
  parts.add(model);
  let wheel=model.getObjectByName('SteeringWheel');
  if(id==='bmw'){
   const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3());
   model.rotation.y=Math.PI;
   model.scale.setScalar(4.65/Math.max(size.x,size.z));
   box.setFromObject(model);
   model.position.sub(box.getCenter(new T.Vector3()));
   model.position.y-=box.min.y-box.getCenter(new T.Vector3()).y;
   wheel=rigCockpit(model,parts).wheel;
  }
  wheel.traverse(o=>{if(o.isMesh)o.material.side=T.DoubleSide;});
  const axis=new T.Vector3().fromArray(wheel.userData.axis||[0,.39,.921]).normalize();
  const rig=fitDriver({id,cabin:{wheel},parts,display:new T.Group()},driver,new T.MeshStandardMaterial());
  const ray=new T.Raycaster(),radial=new T.Vector3(),local=new T.Vector3();
  const anchors=[new T.Vector3(),new T.Vector3()];
  const hands=[rig.root.children[0],rig.root.children[2]];
  for(const angle of [0,.4,-.4,.72,-.72,...Array.from({length:49},(_,i)=>(i-24)*Math.PI/12)]){
   wheel.quaternion.setFromAxisAngle(axis,angle);
   rig.update(angle);
   parts.updateMatrixWorld(true);
   for(const [index,hand] of hands.entries()){
    local.copy(hand.position);wheel.worldToLocal(local);
    if(angle===0)anchors[index].copy(local);
    if(Math.abs(angle)<.74)assert(local.distanceTo(anchors[index])<.0001,'glove slipped at normal lock');
    radial.subVectors(hand.position,wheel.position).projectOnPlane(axis).normalize();
    ray.ray.origin.copy(hand.position).addScaledVector(radial,.04);
    ray.ray.direction.copy(radial).negate();
    const hit=ray.intersectObject(wheel,true)[0];
    const depth=.04-hit?.distance;
    assert(depth>.009&&depth<.027,'rim contact at '+angle+' on side '+index+' was '+depth);
   }
  }
 });
 test(id+' wrists stay continuous when steering rapidly reverses at 30 fps',()=>{
  const wheel=id==='bmw'?new T.Group():modelGeometry(url(id)).getObjectByName('SteeringWheel');
  const rig=fitDriver({id,cabin:{wheel},parts:new T.Group(),display:new T.Group()},driver,new T.MeshStandardMaterial());
  const down=new T.Vector3().fromArray(wheel.userData.axis||[0,.39,.921]).normalize();
  const hands=[rig.root.children[0],rig.root.children[2]];
  const initial=hands.map(h=>h.position.clone());
  const previous=hands.map(h=>h.position.clone().sub(wheel.position).projectOnPlane(down));
  rig.root.visible=true;
  for(const target of [1.9,-2.7,4.2,-4.2,0]){
   for(let frame=0;frame<18;frame++){
    rig.update(target,1/30);
    hands.forEach((h,i)=>{
     const radial=h.position.clone().sub(wheel.position).projectOnPlane(down);
     assert(radial.angleTo(previous[i])<.181,'wrist jumped during reversal');
     previous[i].copy(radial);
    });
   }
  }
  hands.forEach((h,i)=>assert(h.position.distanceTo(initial[i])<1e-6));
 });
 test(id+' gloves stay on the tilted rim and sleeves follow the wrists at full lock',()=>{
  const wheel=id==='bmw'?new T.Group():modelGeometry(url(id)).getObjectByName('SteeringWheel');
  if(id==='bmw')wheel.position.set(-.355,.828,-.298);
  const parts=new T.Group(),display=new T.Group();
  const rig=fitDriver({id,cabin:{wheel},parts,display},driver,new T.MeshStandardMaterial());
  assert.equal(rig.root.visible,false);
  const pod=display.getObjectByName({bmw:'M4Pod',aventador:'SVJPod',p1:'P1Pod'}[id]);
  assert(pod.geometry.attributes.position.count>200);
  assert.equal(!!display.getObjectByName('M4Speaker'),id==='bmw');
  const untilt=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),Math.asin(wheel.userData.axis?.[1]??.39));
  const previous=[new T.Vector3(),new T.Vector3()];
  for(let i=-720;i<=720;i++){
   rig.update(i*.01);
   for(let n=0;n<2;n++){
    const hand=rig.root.children[n*2],arm=rig.root.children[n*2+1],side=n*2-1;
    const centre=hand.position.clone().sub(wheel.position).applyQuaternion(untilt);
    const radius=Math.hypot(centre.x,centre.y);
    assert(radius>.131&&radius<.171);
    assert(Math.abs(centre.z)<.031);
    assert(centre.x*side>.04);
    if(i>-720)assert(previous[n].distanceTo(centre)<.003);
    previous[n].copy(centre);
    const wrist=new T.Vector3(.020*side,-.020,.081).applyQuaternion(hand.quaternion).add(hand.position);
    assert(arm.position.distanceTo(wrist)<1e-6);
    assert(Math.abs(arm.quaternion.length()-1)<1e-6);
   }
  }
 });
}

test('entering and leaving the P1 keeps its live interior color, steering wheel and outside panels',()=>{
 const parts=modelGeometry(url('p1')),wheel=parts.getObjectByName('SteeringWheel');
 const trim=parts.getObjectByName('Body').children.find(m=>m.material.name==='CabinTrim');
 const geo=trim.geometry;
 const setView=fitCabin({parts,id:'p1',cabin:{wheel}},cabins);
 const cabin=parts.getObjectByName('Detailed p1 interior'),panel=cabin.getObjectByName('p1CabinTrim');
 assert.equal(cabin.children.length,2);
 for(const on of [true,false,true,false]){
  setView(on);
  assert.equal(cabin.visible,on);
  assert.equal(trim.visible,!on);
  assert.equal(trim.geometry,geo);
  assert(wheel.children.every(p=>p.visible));
  trim.material.color.setHex(on?0x693f26:0x222324);
  assert.equal(panel.material.color.getHex(),trim.material.color.getHex());
 }
});

test('all four baked interior surfaces have occlusion, normal and upholstery coordinates',async()=>{
 const meshes=(await readModel(url('cockpits'))).getRoot().listMeshes();
 assert.equal(meshes.length,4);
 for(const m of meshes){
  const prim=m.listPrimitives()[0],n=prim.getAttribute('POSITION').getCount();
  for(const attr of ['COLOR_0','TEXCOORD_0','NORMAL']){
   const a=prim.getAttribute(attr);
   assert.equal(a.getCount(),n);
   assert(a.getArray().every(Number.isFinite));
  }
  const color=prim.getAttribute('COLOR_0');
  assert(color.getArray().some(v=>v>0&&v<225));
 }
});

test('race shift lights rise through all three banks and stay bounded',()=>{
 assert.equal(shiftLamps(.52,15),0);
 assert.equal(shiftLamps(.78,15),6);
 assert.equal(shiftLamps(.89,15),11);
 assert.equal(shiftLamps(1.03,15),15);
 assert.equal(shiftLamps(1,12),12);
});
