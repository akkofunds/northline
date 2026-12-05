import assert from 'node:assert/strict';
import * as THREE from '../public/assets/three.module.js';
import {clusterGeometry} from '../public/geometry-lod.js';
import {modelGeometry} from './model-fixture.mjs';
const model=modelGeometry(new URL('../public/assets/rally.glb',import.meta.url));
const remove=[];model.traverse(o=>{if(/^Collision/.test(o.name))remove.push(o);});remove.forEach(o=>o.removeFromParent());
const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3());model.scale.multiplyScalar(4.5/size.z);model.updateMatrixWorld(true);
let full=0,far=0;model.traverse(o=>{if(!o.isMesh)return;const baked=o.geometry.clone().applyMatrix4(o.matrixWorld),lod=clusterGeometry(baked,.19,true);full+=(baked.index?.count||baked.attributes.position.count)/3;far+=lod.index.count/3;for(const index of lod.index.array)assert(index<lod.attributes.position.count);for(const v of lod.attributes.position.array)assert(Number.isFinite(v));assert(lod.index.count>0);});
assert(far<full*.2,`Distant traffic must save at least 80% of triangles: ${far}/${full}`);
console.log(`PASS actual rally LOD: ${full} → ${far} triangles (${Math.round((1-far/full)*100)}% fewer), finite geometry and valid indices`);

// Low preset traffic BMW: coarse welding keeps valid, finite, unit-length normals
// and removes most of the tyre, brake and cabin triangles.
import {coarseGeometry} from '../public/geometry-lod.js';
const bmw=modelGeometry(new URL('../public/assets/bmw.glb',import.meta.url));
const bmwBox=new THREE.Box3().setFromObject(bmw),bmwSize=bmwBox.getSize(new THREE.Vector3());bmw.scale.multiplyScalar(4.65/Math.max(bmwSize.x,bmwSize.z));bmw.updateMatrixWorld(true);
let source=0,low=0;bmw.traverse(o=>{if(!o.isMesh)return;const baked=o.geometry.clone().applyMatrix4(o.matrixWorld),lod=coarseGeometry(baked,.03);source+=(baked.index?.count||baked.attributes.position.count)/3;low+=lod.index.count/3;
 for(const index of lod.index.array)assert(index<lod.attributes.position.count);const n=lod.attributes.normal;for(let i=0;i<n.count;i++){const l=Math.hypot(n.getX(i),n.getY(i),n.getZ(i));assert(Number.isFinite(l)&&l>.5&&l<1.5);}});
assert(low<source*.3,`Low BMW LOD must save at least 70% of triangles: ${low}/${source}`);
console.log(`PASS Low BMW LOD: ${source} → ${low} triangles (${Math.round((1-low/source)*100)}% fewer) with unit normals`);
