import {KIND} from '../public/traffic-config.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix4,PerspectiveCamera,Vector3} from '../public/assets/three.module.js';
import {CameraMotion} from '../public/camera-motion.js';

const chase=new Vector3(0,2,6),eye=new Vector3(-.35,1.05,.16),hood=new Vector3(0,1.1,-1);
function rig(){
 const motion=new CameraMotion(),camera=new PerspectiveCamera();
 function frame(view,dt,angle=0){
  const pose=new Matrix4().makeRotationY(angle).setPosition(105*angle,7,5);
  const target=[eye,hood,chase][view];
  camera.position.copy(target).applyMatrix4(pose);
  camera.quaternion.setFromRotationMatrix(pose);camera.rotateX(view===2?-.1:-.03);
  camera.near=.04;
  motion.apply(camera,pose,view,dt);
  assert.ok(Math.abs(camera.quaternion.length()-1)<1e-6);
  return camera.position.clone().applyMatrix4(pose.invert());
 }
 frame(2,0);
 return {motion,camera,frame};
}

test('changing cameras follows the vehicle through a corner at different frame rates',()=>{
 for(const fps of [25,60,144]){
  const {frame}=rig();
  let last=chase;
  for(const view of [0,1,2]){
   for(let i=0;i<fps;i++){
    const p=frame(view,1/fps,i/fps);
    assert.ok(p.distanceTo(last)<29/fps);
    last=p;
   }
   assert.ok(last.distanceTo([eye,hood,chase][view])<1e-6);
  }
 }
});

test('an interrupted camera move starts at the displayed position and angle',()=>{
 const {frame,camera}=rig();
 const partial=frame(0,.28);
 assert.ok(partial.z>2&&partial.z<4);
 const before=camera.quaternion.clone();
 assert.ok(frame(1,0).distanceTo(partial)<1e-6);
 assert.ok(before.angleTo(camera.quaternion)<1e-6);
 assert.ok(frame(1,.6).distanceTo(hood)<1e-6);
});

test('V eases yaw, zoom and pitch home along the shorter arc and yields to dragging',()=>{
 const {motion}=rig(),home={pitch:.24,distance:6.1};
 const orbit={yaw:Math.PI*2-.6,pitch:.62,distance:12};
 motion.recenter(orbit);motion.orbit(orbit,home,.26);
 assert.ok(Math.abs(orbit.yaw+.3)<.001&&orbit.pitch>.24&&orbit.distance<12);
 motion.orbit(orbit,home,.26);
 assert.ok(orbit.yaw===0&&orbit.distance===home.distance&&orbit.pitch===home.pitch);
 orbit.yaw=2;
 motion.recenter(orbit);orbit.dragging=true;motion.orbit(orbit,home,.4);
 assert.equal(orbit.yaw,2);assert.equal(motion.center,null);
});
test('chase camera clears tall vehicles and settles without lifting for the next lane',()=>{
 const motion=new CameraMotion(),up=new Vector3(0,1,0),lens=new Vector3();
 const pos=new Vector3(0,0,6.6),matrix=new Matrix4().setPosition(pos);
 const truck={kind:KIND.pickup,id:'pickup'},states=new Map([[truck.id,{pos,matrix}]]);
 const step=(fresh=false)=>motion.clearRoof(lens.copy(chase),up,[truck],states,1/60,fresh);
 assert(step(true)>.5);
 assert(lens.y>2.5);
 truck.kind=KIND.semi;
 pos.z=11;
 for(let i=0;i<20;i++)step();
 assert(lens.y>4.5);
 pos.x=3.7;
 let last=step();
 assert(last>2);
 for(let i=0;i<100;i++){
  const next=step();
  assert(next<last);
  last=next;
 }
 assert(last<.01);
 assert.equal(step(true),0);
 pos.set(0,0,21);
 assert.equal(step(true),0);
});
