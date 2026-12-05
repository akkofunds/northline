import assert from 'node:assert/strict';
import * as THREE from '../public/assets/three.module.js';
import {modelGeometry} from './model-fixture.mjs';
import {rallyLampGeometry,lampColor} from '../public/traffic-lights.js';
const m=modelGeometry(new URL('../public/assets/rally.glb',import.meta.url)),remove=[];m.traverse(o=>{if(/^Collision/.test(o.name))remove.push(o);});remove.forEach(o=>o.removeFromParent());m.rotation.y=Math.PI;m.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(m);m.scale.multiplyScalar(4.5/box.getSize(new THREE.Vector3()).z);m.updateMatrixWorld(true);box.setFromObject(m);const center=box.getCenter(new THREE.Vector3());m.position.set(-center.x,-box.min.y,-center.z);m.updateMatrixWorld(true);
let lights; m.traverse(o=>{if(o.isMesh&&o.parent.name==='Object_11')lights=rallyLampGeometry(o.geometry.clone().applyMatrix4(o.matrixWorld));});assert(lights);const p=lights.attributes.position;assert(p.count>30);assert(lights.boundingBox.min.y>.8&&lights.boundingBox.max.y<1.1);assert(lights.boundingBox.min.z>1.5);assert(lights.boundingBox.min.x<-.6&&lights.boundingBox.max.x>.6,'Both actual rear lenses must be selected');const on=lampColor(true),off=lampColor(false);assert(on.r>off.r*5);on.r=0;assert.equal(lampColor(true).r,2.4,'Vehicles must not share mutable lamp state');
console.log('PASS real rally lens geometry: both sides at the source model position, brighter braking and independent state');

