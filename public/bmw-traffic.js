import * as THREE from './assets/three.module.js';
import {mergeGeometries} from './assets/BufferGeometryUtils.js';
import {clusterGeometry,sourceGeometry} from './geometry-lod.js';
export function bmwTrafficParts(player){
 player.updateMatrixWorld(true);const inverse=player.matrixWorld.clone().invert(),buckets=new Map();
 player.traverse(mesh=>{if(!mesh.isMesh)return;let hub=null,wheel=false;for(let o=mesh;o&&o!==player;o=o.parent){if(o.userData.wheelHub)hub=o;if(o.name==='BMW steering wheel')wheel=true;}if(wheel||/EngineA/.test(mesh.material.name))return;
  const center=hub?hub.position.clone():null,key=mesh.material.uuid+':'+(hub?.uuid||'body');
  const geometry=(sourceGeometry.get(mesh)||mesh.geometry).clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));if(center)geometry.translate(-center.x,-center.y,-center.z);
  for(const name of Object.keys(geometry.attributes))if(!['position','normal','uv'].includes(name))geometry.deleteAttribute(name);
  if(!geometry.attributes.uv)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2));
  if(!buckets.has(key)){const material=mesh.material.clone(),body=/PaintTNR/.test(material.name),lamp=/^(red_glass|wmit_red)$/.test(material.name);if(body){material.color.set('#ffffff');material.map=null;material.roughness=.4;material.metalness=.3;}buckets.set(key,{geometries:[],material,body,lamp,wheelCenter:center,front:!!hub?.userData.wheelHub.front,kind:1});}buckets.get(key).geometries.push(geometry.toNonIndexed());geometry.dispose();
 });
 return [...buckets.values()].map(part=>{const merged=mergeGeometries(part.geometries),geometry=clusterGeometry(merged,.018);merged.dispose();part.geometries.forEach(g=>g.dispose());return {...part,geometry};});
}

// Distant traffic keeps the model silhouette but collapses decorative materials.
export function distantBMWParts(parts){
 const buckets=new Map();for(const p of parts){const key=(p.body?'paint':p.lamp?'lamp':p.material.transparent?'glass':'trim')+':'+(p.wheelCenter?p.wheelCenter.toArray().join(','):'body');
 if(!buckets.has(key))buckets.set(key,{...p,geometries:[]});const g=clusterGeometry(p.geometry,.16,true).toNonIndexed();g.deleteAttribute('uv');const color=p.body||p.lamp?new THREE.Color('#ffffff'):p.material.transparent?new THREE.Color('#253c47'):p.material.color.clone();const colors=[];for(let i=0;i<g.attributes.position.count;i++)colors.push(color.r,color.g,color.b);g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));buckets.get(key).geometries.push(g);}
 return [...buckets.values()].map(p=>{const geometry=mergeGeometries(p.geometries);p.geometries.forEach(g=>g.dispose());return {...p,geometry,farOnly:true,material:new THREE.MeshLambertMaterial({vertexColors:true,color:'#ffffff'})};});
}
