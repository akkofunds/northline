import * as THREE from './assets/three.module.js';
import {mergeTraffic as mergeGeometries} from './merge-traffic.js';
import {clusterGeometry,sourceGeometry} from './geometry-lod.js';
// The M4's plates, as the garage draws them (game.js): the narrow one's face
// sits in a band of its square texture (4:1), the other fills its texture.
export const BMW_PLATES=Object.freeze([
 Object.freeze({material:/^Material$/,face:Object.freeze({band:Object.freeze([-.08,.33,1.036,.604]),wide:true})}),
 Object.freeze({material:/ManufacturerPlateA_/,face:Object.freeze({band:Object.freeze([0,0,1,1]),wide:false})})
]);
export function bmwTrafficParts(player){
 player.updateMatrixWorld(true);const inverse=player.matrixWorld.clone().invert(),buckets=new Map();
 player.traverse(mesh=>{if(!mesh.isMesh||mesh.userData.playerEffect)return;let hub=null,wheel=false;for(let o=mesh;o&&o!==player;o=o.parent){if(o.userData.wheelHub)hub=o;if(o.name==='BMW steering wheel')wheel=true;}if(wheel||/EngineA|^vehicle-lamps$/.test(mesh.material.name))return;
  const center=hub?hub.position.clone():null,key=mesh.material.uuid+':'+(hub?.uuid||'body');
  const geometry=(sourceGeometry.get(mesh)||mesh.geometry).clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));if(center)geometry.translate(-center.x,-center.y,-center.z);
  for(const name of Object.keys(geometry.attributes))if(!['position','normal','uv'].includes(name))geometry.deleteAttribute(name);
  if(!geometry.attributes.uv)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2));
  if(!buckets.has(key)){const material=mesh.material.clone(),body=/PaintTNR/.test(material.name);if(body){material.color.set('#ffffff');material.map=null;material.roughness=.4;material.metalness=.3;}buckets.set(key,{geometries:[],material,body,wheelCenter:center,front:!!hub?.userData.wheelHub.front,kind:1,plate:BMW_PLATES.find(p=>p.material.test(material.name))?.face||null});}const flat=geometry.index?geometry.toNonIndexed():geometry;buckets.get(key).geometries.push(flat);if(flat!==geometry)geometry.dispose();
 });
 // Plates keep their exact shape (welding would smear their texture coordinates).
 return [...buckets.values()].map(part=>{const merged=mergeGeometries(part.geometries),geometry=part.plate?merged:clusterGeometry(merged,.018);if(geometry!==merged)merged.dispose();part.geometries.forEach(g=>g.dispose());return {...part,geometry};});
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
