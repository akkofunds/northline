import * as THREE from './assets/three.module.js';
import {mergeTraffic as mergeGeometries} from './merge-traffic.js';
import {animateWheels} from './wheels.js';
import {clusterGeometry} from './geometry-lod.js';
import {plateMeshes} from './plates.js';

// Rigging for the garage's prepared car models (the Aventador SVJ, the P1):
// each is sized to the real car, front to -z, x to the right, standing on
// y = 0, one mesh per part and material, with the moving parts on nodes of
// their own: Wheel_FL/FR/RL/RR and Caliper_FL/FR/RL/RR at their hubs, and
// the SteeringWheel at its hub (extras.axis: the column's direction).
const CORNERS=['FL','FR','RL','RR'];
export const materialsOf=mesh=>Array.isArray(mesh.material)?mesh.material:[mesh.material];
export const PLATE_MATERIAL='Number plate';

// Rigs the loaded model (gltf.scene). car: {name, steeringRatio, glass and
// paint (material names, RegExp), plate (the model's own plate material,
// RegExp) or plateMounts (plates of its own, see plates.js), window (the
// glass the cockpit looks through), tint (that glass seen from inside)}.
// Returns:
// frame: a group holding the model and the wheel hubs, all in the car's own
//  frame (for the traffic renderer, before they are shared out);
// model: the body (goes on the sprung body); hubs: the wheels and calipers
//  on their hubs (go on the player, on the road); wheels: spin and steer
//  them (wheels.update(distance, steering));
// cabin: the steering wheel and the cockpit glazing (setView, update(steer));
// paints, interior (optional trim), plates: for the garage.
export function rigCar(scene,car){
 const frame=new THREE.Group(),model=scene,hubs=new THREE.Group();frame.name=car.name;model.name=car.name+' body';hubs.name=car.name+' wheels';
 frame.add(model,hubs);model.position.set(0,0,0);model.rotation.set(0,0,0);model.scale.setScalar(1);
 if(car.plateMounts)for(const plate of plateMeshes(car.plateMounts,PLATE_MATERIAL))model.add(plate);
 frame.updateMatrixWorld(true);
 // Wheels and calipers: each corner's steer group sits at its hub; the
 // wheel spins inside it, the caliper only steers.
 const wheels=[];
 for(const corner of CORNERS){
  const wheel=model.getObjectByName('Wheel_'+corner),caliper=model.getObjectByName('Caliper_'+corner);
  if(!wheel)throw Error(`${car.name} wheel ${corner} not found`);
  const box=new THREE.Box3().setFromObject(wheel),steer=new THREE.Group(),spin=new THREE.Group();
  steer.position.copy(wheel.position);steer.add(spin);wheel.position.set(0,0,0);spin.add(wheel);
  if(caliper){caliper.position.set(0,0,0);caliper.userData.caliper=true;steer.add(caliper);}
  const hub={radius:(box.max.y-box.min.y)/2,front:corner[0]==='F',x:steer.position.x,z:steer.position.z};
  steer.name=car.name+' hub '+corner;steer.userData.wheelHub=hub;hubs.add(steer);wheels.push({steer,spin,...hub,angle:0});
 }
 const steering=model.getObjectByName('SteeringWheel');
 if(!steering)throw Error(`${car.name} steering wheel not found`);
 const axis=new THREE.Vector3().fromArray(steering.userData.axis||[0,.25,.97]).normalize(),rest=steering.quaternion.clone(),turn=new THREE.Quaternion();
 // Materials: glass drawn after everything else and never casting shadows;
 // the paint and the plates for the garage.
 const paints=new Set(),interior=new Set(),plates=[],glazing=[],plate=car.plateMounts?new RegExp('^'+PLATE_MATERIAL+'$'):car.plate;
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;mesh.castShadow=mesh.receiveShadow=true;
  for(const m of materialsOf(mesh)){
   if(car.glass.test(m.name)){m.transparent=true;m.depthWrite=false;m.side=THREE.DoubleSide;mesh.renderOrder=10;mesh.castShadow=false;}
   if(car.paint.test(m.name))paints.add(m);
   if(car.interior?.test(m.name))interior.add(m);
   if(plate?.test(m.name)&&!plates.some(p=>p.material===m))plates.push({material:m,size:[512,256],uv:[0,0,1,1]});
  }
  // From the seat, the windows are seen from inside: one thin tint (the
  // back faces), not the outside glass's reflections twice over.
  if(materialsOf(mesh).some(m=>m.name===car.window)){
   const swap=make=>Array.isArray(mesh.material)?mesh.material.map(m=>m.name===car.window?make():m):make();
   glazing.push({mesh,outside:mesh.material,
    inside:swap(()=>new THREE.MeshPhysicalMaterial({name:car.name+' interior glazing',color:car.tint,transparent:true,opacity:.075,roughness:.12,metalness:0,envMapIntensity:.25,side:THREE.BackSide,depthWrite:false})),
    plain:swap(()=>new THREE.MeshBasicMaterial({name:car.name+' interior glazing (Low)',color:car.tint,transparent:true,opacity:.075,side:THREE.BackSide,depthWrite:false}))});
  }
 });
 let view='outside';
 const cabin={wheel:steering,glazing,
  setView(active,low=false){const next=active?(low?'plain':'inside'):'outside';if(next===view)return;view=next;for(const g of glazing)g.mesh.material=g[next];},
  // steer: road-wheel angle (rad, right positive); the wheel turns clockwise to the right.
  update(steer){const angle=-steer*car.steeringRatio;steering.quaternion.copy(rest).premultiply(turn.setFromAxisAngle(axis,angle));return angle;}};
 return {frame,model,hubs,wheels:animateWheels(wheels),cabin,paints:[...paints],interior:[...interior],plates,axis};
}

// The lamp faces (materials matching lamps) in the frame of `frame`, and the
// lamp texture (that of the material named map).
export function carLampParts(root,frame,lamps,mapName){
 root.updateMatrixWorld(true);const inverse=frame.matrixWorld.clone().invert(),parts=[];let map=null;
 root.traverse(mesh=>{if(!mesh.isMesh)return;for(const m of materialsOf(mesh)){if(!lamps.test(m.name))continue;
  parts.push({geometry:mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)),material:m});if(m.name===mapName)map=m.map;}});
 return {parts,map};
}

// A car for the traffic renderer (other players' cars): one merged part per
// material and wheel, in the car's frame (x right, y up, z back), wheel parts
// about their hub. The calipers ride with the body (they do not spin); the
// paint is white, tinted per car; the plates are marked (plate: where their
// face sits in the texture), for the traffic's plates.
export function carTrafficParts(frame,{paint,kind,plate=null}){
 frame.updateMatrixWorld(true);const inverse=frame.matrixWorld.clone().invert(),buckets=new Map();
 frame.traverse(mesh=>{if(!mesh.isMesh)return;let hub=null,caliper=false;for(let o=mesh;o&&o!==frame;o=o.parent){if(o.userData.wheelHub)hub=o;if(o.userData.caliper)caliper=true;}if(caliper)hub=null;
  for(const [i,material] of materialsOf(mesh).entries()){
   let geometry=mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
   if(Array.isArray(mesh.material)){const g=geometry.groups.filter(g=>g.materialIndex===i);if(!g.length){geometry.dispose();continue;}const index=[];const src=geometry.index;for(const r of g)for(let k=r.start;k<r.start+r.count;k++)index.push(src?src.getX(k):k);geometry.setIndex(index);}
   const center=hub?hub.position.clone():null;if(center)geometry.translate(-center.x,-center.y,-center.z);
   for(const name of Object.keys(geometry.attributes))if(!['position','normal','uv'].includes(name))geometry.deleteAttribute(name);
   if(!geometry.attributes.uv)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2));
   const key=material.uuid+':'+(hub?.uuid||'body');
   if(!buckets.has(key)){const m=material.clone(),body=paint.test(m.name);if(body){m.color.set('#ffffff');m.map=null;m.roughness=.2;m.metalness=.1;}
    buckets.set(key,{geometries:[],material:m,body,wheelCenter:center,front:!!hub?.userData.wheelHub.front,kind,plate:(plate?.test(m.name)||m.name===PLATE_MATERIAL)?{band:[0,0,1,1],wide:false}:null});}
   const flat=geometry.index?geometry.toNonIndexed():geometry;buckets.get(key).geometries.push(flat);if(flat!==geometry)geometry.dispose();
  }});
 // Plates keep their exact shape (welding would smear their texture coordinates).
 return [...buckets.values()].map(part=>{const merged=mergeGeometries(part.geometries),geometry=part.plate?merged:clusterGeometry(merged,.018);if(geometry!==merged)merged.dispose();part.geometries.forEach(g=>g.dispose());return {...part,geometry};});
}
