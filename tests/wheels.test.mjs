import assert from 'node:assert/strict';
import {modelGeometry} from './model-fixture.mjs';
import * as THREE from '../public/assets/three.module.js';
import {rigCockpit} from '../public/bmw-cockpit.js';
import {rigBMW,cloneBMW} from '../public/wheels.js';

// Load actual model geometry without requiring browser image decoding.
const model=modelGeometry(new URL('../public/assets/bmw.glb',import.meta.url));
const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());
model.rotation.y=Math.PI;model.scale.setScalar(4.65/Math.max(size.x,size.z));bounds.setFromObject(model);const center=bounds.getCenter(new THREE.Vector3());model.position.sub(center);model.position.y-=bounds.min.y-center.y;
const player=new THREE.Group();player.add(model);const rig=rigBMW(model,player);
assert.equal(rig.wheels.length,4);assert.equal(rig.wheels.filter(w=>w.front).length,2);
for(const w of rig.wheels){assert(w.radius>.28&&w.radius<.36);assert(Math.abs(w.x)>.7);assert(Math.abs(w.z)>1);}
rig.update(1,.2);for(const w of rig.wheels){assert(Math.abs(w.angle+1/w.radius)<1e-6);if(w.front)assert(w.steer.rotation.y<0);else assert.equal(w.steer.rotation.y,0);}
const inside=rig.wheels.find(w=>w.front&&w.x>0),outside=rig.wheels.find(w=>w.front&&w.x<0);assert(Math.abs(inside.steer.rotation.y)>Math.abs(outside.steer.rotation.y));
const angle=inside.angle;rig.update(0,0);assert.equal(inside.angle,angle);assert.equal(inside.steer.rotation.y,0);
rig.update(0,-.2);assert(inside.steer.rotation.y>0);
console.log('PASS: real BMW geometry yields four centered hubs; distance/radius wheel spin; front-only steering with a tighter inside wheel; stationary wheels stop; steering centers and reverses.');

// A locked rear axle stops rotating. Under power the same hubs can
// overspeed while the fronts continue rolling at road speed.
for(const rear of [0,.2]){
 const previous=rig.wheels.map(w=>w.angle);
 rig.update(.08,0,rear);
 rig.wheels.forEach((w,i)=>assert(Math.abs((previous[i]-w.angle)*w.radius-(w.front?.08:rear))<1e-6));
}

// A crest lifts the body once and each hub takes its own share of twist.
const deck=new THREE.Matrix4(),height=(x,z)=>.015*z*z+.01*x*z;
rig.settle(deck,height);
const rise=deck.elements[13];
assert.ok(rise>.015&&rise<.05);
for(const w of rig.wheels)assert.ok(Math.abs(rise+w.steer.position.y-w.restY-height(w.x,w.z))<1e-7);
rig.settle(deck.identity(),()=>0);
for(const w of rig.wheels)assert.equal(w.steer.position.y,w.restY);

const remote=cloneBMW(player);assert.equal(remote.rig.wheels.length,4);assert.equal(remote.model.rotation.y,0);const localAngle=rig.wheels[0].angle;remote.rig.update(2,.3);assert.equal(rig.wheels[0].angle,localAngle);assert.notEqual(remote.rig.wheels[0].spin,rig.wheels[0].spin);assert(remote.model.children[0].quaternion.angleTo(model.quaternion)<1e-6);console.log('PASS: remote BMW retains model orientation and independent animated wheels.');

const cabin=rigCockpit(model,player);assert.equal(cabin.triangles,7373,"Complete wheel includes coloured trim, rim, hub, badge and buttons");cabin.update(.3);const right=cabin.wheel.quaternion.clone();cabin.update(-.3);assert(!cabin.wheel.quaternion.equals(right));cabin.update(0);assert(Math.abs(cabin.wheel.quaternion.w-1)<1e-9);assert(cabin.glazing.length>0);const windows=cabin.glazing.map(g=>g.mesh.material);cabin.setView(true);assert(cabin.glazing.every(g=>(Array.isArray(g.mesh.material)?g.mesh.material:[g.mesh.material]).some(m=>m.isMeshPhysicalMaterial&&m.side===THREE.BackSide)));cabin.setView(true,true);assert(cabin.glazing.every(g=>(Array.isArray(g.mesh.material)?g.mesh.material:[g.mesh.material]).some(m=>m.isMeshBasicMaterial&&m.side===THREE.BackSide&&m.transparent)),'Low windows use a plain tint');cabin.setView(false,true);assert(cabin.glazing.every((g,i)=>g.mesh.material===windows[i]));console.log('PASS original BMW steering wheel extraction, left/right animation and centering');
