import assert from 'node:assert/strict';
import * as THREE from '../public/assets/three.module.js';
import {bakedGeometry,triangles} from '../public/traffic-lod.js';
import {modelGeometry} from './model-fixture.mjs';

// Paint never welds into trim: the instance colour reaches paint vertices only,
// and trim keeps its own baked colour even at a coarse weld.
const body=new THREE.BoxGeometry(4,1.2,1.8,8,4,6),trim=new THREE.BoxGeometry(4.02,.2,1.82,8,1,6);trim.translate(0,-.5,0);
const grey=new THREE.Color(.2,.21,.22),mixed=bakedGeometry([{geometry:body,material:{color:new THREE.Color(1,1,1)},paint:'all'},{geometry:trim,material:{color:grey},paint:null}],.3);
const surface=mixed.attributes.surface,color=mixed.attributes.color,normal=mixed.attributes.normal;
for(let i=0;i<surface.count;i++){
 assert(surface.getX(i)===0||surface.getX(i)===1);
 if(surface.getX(i)===0)assert(Math.abs(color.getX(i)-grey.r)<1e-6&&Math.abs(color.getZ(i)-grey.b)<1e-6,'trim colour must not mix with paint');
 assert(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-4);
}
assert(surface.array.some(v=>v===1)&&surface.array.some((v,i)=>i%2===0&&v===0));

// A thin double-sided panel (like a roof or door skin) welded onto itself keeps
// one normal per side instead of averaging to nothing (the dark blotches).
const top=new THREE.PlaneGeometry(2,2,4,4).rotateX(-Math.PI/2),under=new THREE.PlaneGeometry(2,2,4,4).rotateX(Math.PI/2).translate(0,-.001,0);
const shell=bakedGeometry([{geometry:top,material:{}},{geometry:under,material:{}}],.08),n=shell.attributes.normal;
let up=0,down=0;for(let i=0;i<n.count;i++){const y=n.getY(i);assert(Math.abs(Math.abs(y)-1)<1e-4,'normals stay perpendicular to the panel');y>0?up++:down++;}
assert(up>0&&down>0);

// The real rally car: every baked level is finite, indexed and much lighter.
const model=modelGeometry(new URL('../public/assets/rally.glb',import.meta.url)),remove=[];model.traverse(o=>{if(/^Collision/.test(o.name))remove.push(o);});remove.forEach(o=>o.removeFromParent());
const box=new THREE.Box3().setFromObject(model);model.scale.multiplyScalar(4.5/box.getSize(new THREE.Vector3()).z);model.updateMatrixWorld(true);
const parts=[];let source=0;model.traverse(o=>{if(!o.isMesh)return;const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld);source+=triangles(geometry);parts.push({geometry,material:{},paint:'all'});});
const counts=[.024,.06,.14,.32].map(cell=>{const g=bakedGeometry(parts,cell);for(const v of g.attributes.position.array)assert(Number.isFinite(v));for(const i of g.index.array)assert(i<g.attributes.position.count);return triangles(g);});
for(let i=1;i<counts.length;i++)assert(counts[i]<counts[i-1]);assert(counts[3]<source*.06,`far level ${counts[3]} of ${source}`);
console.log(`PASS baked traffic LODs: paint and trim stay separate, thin panels keep their normals, rally ${source} → ${counts.join(' / ')} triangles`);
