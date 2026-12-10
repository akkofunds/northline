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

// Player BMW on Low: in the cockpit every part seen from the seat (door trim and
// mirrors, carbon, paint) keeps its source geometry; the wheels stay simplified
// and the engine bay stays hidden. Outside the cockpit they all use the Low copies.
import {prepareCarLOD} from '../public/geometry-lod.js';
{const part=(name,size=1)=>new THREE.Mesh(new THREE.SphereGeometry(size,48,32),new THREE.MeshStandardMaterial({name}));
 const player=new THREE.Group(),trim=part('bBMW_M4CompetitionG82TNR0_2021Coloured_Material_004'),paint=part('bBMW_M4CompetitionG82TNR0_2021PaintTNR_Material_004',2),rim=part('main',.4),engine=part('bBMW_M4CompetitionG82TNR0_2021EngineA_Material1');
 player.add(trim,paint,rim,engine);const full=new Map([trim,paint,rim,engine].map(m=>[m,m.geometry]));const lod=prepareCarLOD(player);
 lod(true,false);for(const m of [trim,paint,rim])assert.notEqual(m.geometry,full.get(m),'outside the cockpit Low uses lighter copies');assert(!engine.visible);
 assert(rim.visible,'wheels show outside the cockpit');
 lod(true,true);assert.equal(trim.geometry,full.get(trim),'mirrors and door trim stay full detail in the cockpit');assert.equal(paint.geometry,full.get(paint));assert.notEqual(rim.geometry,full.get(rim),'wheels cannot be seen from the seat');assert(!engine.visible);
 // Parts that change no pixel of the cockpit view (wheels, tail lamps, number plate) are not drawn there on Low.
 assert(!rim.visible,'Low cockpit skips the wheels');assert(trim.visible&&paint.visible);
 lod(true,false);assert(rim.visible);
 lod(false,true);for(const m of [trim,paint,rim])assert.equal(m.geometry,full.get(m));assert(engine.visible&&rim.visible,'other presets draw everything');
 console.log('PASS Low cockpit keeps source geometry for every part seen from the seat and skips the parts it cannot see');}
