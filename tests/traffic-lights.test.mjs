import assert from 'node:assert/strict';
import * as THREE from '../public/assets/three.module.js';
import {modelGeometry} from './model-fixture.mjs';
import {rallyLampGeometry,lampColor,indicatorCorners} from '../public/traffic-lights.js';
const m=modelGeometry(new URL('../public/assets/rally.glb',import.meta.url)),remove=[];m.traverse(o=>{if(/^Collision/.test(o.name))remove.push(o);});remove.forEach(o=>o.removeFromParent());m.rotation.y=Math.PI;m.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(m);m.scale.multiplyScalar(4.5/box.getSize(new THREE.Vector3()).z);m.updateMatrixWorld(true);box.setFromObject(m);const center=box.getCenter(new THREE.Vector3());m.position.set(-center.x,-box.min.y,-center.z);m.updateMatrixWorld(true);
let lights; m.traverse(o=>{if(o.isMesh&&o.parent.name==='Object_11')lights=rallyLampGeometry(o.geometry.clone().applyMatrix4(o.matrixWorld));});assert(lights);const p=lights.attributes.position;assert(p.count>30);assert(lights.boundingBox.min.y>.8&&lights.boundingBox.max.y<1.1);assert(lights.boundingBox.min.z>1.5);assert(lights.boundingBox.min.x<-.6&&lights.boundingBox.max.x>.6,'Both actual rear lenses must be selected');const on=lampColor(true),off=lampColor(false);assert(on.r>off.r*5);on.r=0;assert.equal(lampColor(true).r,2.4,'Vehicles must not share mutable lamp state');
// Indicators sit on the body at the headlight and tail-light corners: the
// aerial must not lift them and the mirrors must not push them into the air.
const surface=[];m.traverse(o=>{if(!o.isMesh||/^(Glass|Inside)$/.test(o.material.name))return;for(let a=o;a;a=a.parent)if(/^(FL|FR|BL|BR)_\d+$/.test(a.name))return;surface.push(o.geometry.clone().applyMatrix4(o.matrixWorld).attributes.position);});
const [front,rear]=indicatorCorners(surface);
assert(front[2]<-1.7&&front[2]>-2.3&&rear[2]>1.8&&rear[2]<2.3,'indicators on the front and rear faces');
assert(front[1]>.55&&front[1]<.9,`front indicator at headlight height, not ${front[1]}`);assert(rear[1]>lights.boundingBox.min.y-.1&&rear[1]<lights.boundingBox.max.y,`rear indicator at tail-light height, not ${rear[1]}`);
for(const c of [front,rear])assert(c[0]>.6&&c[0]<.95,`indicator just inside the body, not ${c[0]} m out`);
console.log('PASS real rally lens geometry: both sides at the source model position, brighter braking and independent state; indicators on the light corners');

