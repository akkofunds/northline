import * as THREE from './assets/three.module.js';
import {mergeGeometries} from './assets/BufferGeometryUtils.js';
import {clusterGeometry,sourceGeometry} from './geometry-lod.js';
export function bmwTrafficParts(player){
 player.updateMatrixWorld(true);const inverse=player.matrixWorld.clone().invert(),buckets=new Map();
 player.traverse(mesh=>{if(!mesh.isMesh)return;let hub=null,wheel=false;for(let o=mesh;o&&o!==player;o=o.parent){if(o.userData.wheelHub)hub=o;if(o.name==='BMW steering wheel')wheel=true;}if(wheel||/EngineA|^vehicle-lamps$/.test(mesh.material.name))return;
  const center=hub?hub.position.clone():null,key=mesh.material.uuid+':'+(hub?.uuid||'body');
  const geometry=(sourceGeometry.get(mesh)||mesh.geometry).clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));if(center)geometry.translate(-center.x,-center.y,-center.z);
  for(const name of Object.keys(geometry.attributes))if(!['position','normal','uv'].includes(name))geometry.deleteAttribute(name);
  if(!geometry.attributes.uv)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2));
  if(!buckets.has(key)){const material=mesh.material.clone(),body=/PaintTNR/.test(material.name);if(body){material.color.set('#ffffff');material.map=null;material.roughness=.4;material.metalness=.3;}buckets.set(key,{geometries:[],material,body,wheelCenter:center,front:!!hub?.userData.wheelHub.front,kind:1});}const flat=geometry.index?geometry.toNonIndexed():geometry;buckets.get(key).geometries.push(flat);if(flat!==geometry)geometry.dispose();
 });
 return [...buckets.values()].map(part=>{const merged=mergeGeometries(part.geometries),geometry=clusterGeometry(merged,.018);merged.dispose();part.geometries.forEach(g=>g.dispose());return {...part,geometry};});
}
// The M4's lamp parts at full detail, in the frame of `frame` (the player
// group for traffic, the sprung body for the player's own lamps): the lamp
// internals (light blades, chambers, headlight accents), the light guides and
// the centre light. map: the lamp texture.
export const BMW_LAMP_MATERIALS=/LightA_Material1$|^emit$|^wmit_red$/;
export function bmwLampParts(root,frame){
 root.updateMatrixWorld(true);const inverse=frame.matrixWorld.clone().invert(),parts=[];let map=null;
 root.traverse(mesh=>{if(!mesh.isMesh||!BMW_LAMP_MATERIALS.test(mesh.material.name))return;
  const geometry=(sourceGeometry.get(mesh)||mesh.geometry).clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
  parts.push({geometry,material:mesh.material});if(/LightA_Material1$/.test(mesh.material.name))map=mesh.material.map;});
 return {parts,map};
}
