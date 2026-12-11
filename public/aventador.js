import * as THREE from './assets/three.module.js';
import {mergeGeometries} from './assets/BufferGeometryUtils.js';
import {animateWheels} from './wheels.js';
import {clusterGeometry} from './geometry-lod.js';

// The Lamborghini Aventador SVJ. aventador.glb is the uploaded model prepared
// for the game: sized to the real car (4,943 mm), front to -z, x to the
// right, standing on y = 0, one mesh per part and material, and the moving
// parts on nodes of their own: Wheel_FL/FR/RL/RR and Caliper_FL/FR/RL/RR at
// their hubs, and the SteeringWheel at its hub (extras.axis: the column's
// direction). The column-mounted paddles, the stalks and the column stay
// with the dashboard, as in the real car.
export const SVJ=Object.freeze({
 // The driver's eyes (left-hand drive), a little ahead of the seat's: the
 // cabin is low, and from here the windscreen shows 14 degrees of road and
 // sky between the roof lining and the instrument hood (11 from the seat).
 eye:Object.freeze([-.375,.95,.12]),
 bonnet:Object.freeze([0,.99,-1.08]),   // the bonnet camera, at the foot of the windscreen
 // The cabin, from the foot of the windscreen to the bulkhead behind the
 // seats, between the door cards and under the roof lining (for the cockpit's light).
 cabinBox:Object.freeze({center:Object.freeze([0,.635,-.315]),half:Object.freeze([.8,.485,.935])}),
 headlamps:Object.freeze([.68,.55,-2.05]),
 steeringRatio:11                        // steering-wheel turns per road-wheel turn (Lamborghini Dynamic Steering)
});
const GLASS=/^(Window|RED_GLASS|ORANGE_GLASS)$/,PAINT=/^RED_PAINT$/,PLATE=/^ManufacturerPlateA$/,LAMPS=/^(LightA|RED_GLASS|ORANGE_GLASS)$/;
const CORNERS=['FL','FR','RL','RR'];
const materialsOf=mesh=>Array.isArray(mesh.material)?mesh.material:[mesh.material];

// Rigs the loaded model (gltf.scene). Returns:
// frame: a group holding the model and the wheel hubs, all in the car's own
//  frame (for the traffic renderer, before they are shared out);
// model: the body (goes on the sprung body); hubs: the wheels and calipers
//  on their hubs (go on the player, on the road); wheels: spin and steer
//  them (wheels.update(distance, steering));
// cabin: the steering wheel and the cockpit glazing (setView, update(steer));
// paints, plates: for the garage; lampParts(frame): the lamp faces.
export function rigAventador(scene){
 const frame=new THREE.Group(),model=scene,hubs=new THREE.Group();frame.name='SVJ';model.name='SVJ body';hubs.name='SVJ wheels';
 frame.add(model,hubs);model.position.set(0,0,0);model.rotation.set(0,0,0);model.scale.setScalar(1);frame.updateMatrixWorld(true);
 // Wheels and calipers: each corner's steer group sits at its hub; the
 // wheel spins inside it, the caliper only steers.
 const wheels=[];
 for(const corner of CORNERS){
  const wheel=model.getObjectByName('Wheel_'+corner),caliper=model.getObjectByName('Caliper_'+corner);
  if(!wheel)throw Error(`SVJ wheel ${corner} not found`);
  const box=new THREE.Box3().setFromObject(wheel),steer=new THREE.Group(),spin=new THREE.Group();
  steer.position.copy(wheel.position);steer.add(spin);wheel.position.set(0,0,0);spin.add(wheel);
  if(caliper){caliper.position.set(0,0,0);caliper.userData.caliper=true;steer.add(caliper);}
  const hub={radius:(box.max.y-box.min.y)/2,front:corner[0]==='F',x:steer.position.x,z:steer.position.z};
  steer.name='SVJ hub '+corner;steer.userData.wheelHub=hub;hubs.add(steer);wheels.push({steer,spin,...hub,angle:0});
 }
 const steering=model.getObjectByName('SteeringWheel');
 if(!steering)throw Error('SVJ steering wheel not found');
 const axis=new THREE.Vector3().fromArray(steering.userData.axis||[0,.25,.97]).normalize(),rest=steering.quaternion.clone(),turn=new THREE.Quaternion();
 // Materials: glass drawn after everything else and never casting shadows;
 // the paint and the plate for the garage.
 const paints=new Set(),plates=[],glazing=[];
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;mesh.castShadow=mesh.receiveShadow=true;
  for(const m of materialsOf(mesh)){
   if(GLASS.test(m.name)){m.transparent=true;m.depthWrite=false;m.side=THREE.DoubleSide;mesh.renderOrder=10;mesh.castShadow=false;}
   if(PAINT.test(m.name))paints.add(m);
   if(PLATE.test(m.name)&&!plates.some(p=>p.material===m))plates.push({material:m,size:[512,256],uv:[0,0,1,1]});
  }
  // From the seat, the windows are seen from inside: one thin tint (the
  // back faces), not the outside glass's reflections twice over.
  if(materialsOf(mesh).some(m=>m.name==='Window')){
   const swap=make=>Array.isArray(mesh.material)?mesh.material.map(m=>m.name==='Window'?make():m):make();
   glazing.push({mesh,outside:mesh.material,
    inside:swap(()=>new THREE.MeshPhysicalMaterial({name:'SVJ interior glazing',color:'#5d686d',transparent:true,opacity:.2,roughness:.12,metalness:0,envMapIntensity:.25,side:THREE.BackSide,depthWrite:false})),
    plain:swap(()=>new THREE.MeshBasicMaterial({name:'SVJ interior glazing (Low)',color:'#5d686d',transparent:true,opacity:.2,side:THREE.BackSide,depthWrite:false}))});
  }
 });
 let view='outside';
 const cabin={wheel:steering,glazing,
  setView(active,low=false){const next=active?(low?'plain':'inside'):'outside';if(next===view)return;view=next;for(const g of glazing)g.mesh.material=g[next];},
  // steer: road-wheel angle (rad, right positive); the wheel turns clockwise to the right.
  update(steer){steering.quaternion.copy(rest).premultiply(turn.setFromAxisAngle(axis,-steer*SVJ.steeringRatio));}};
 return {frame,model,hubs,wheels:animateWheels(wheels),cabin,paints:[...paints],plates,axis};
}

// The lamp faces (lit glass and lamp LEDs) in the frame of `frame`, and the
// lamp texture.
export function aventadorLampParts(root,frame){
 root.updateMatrixWorld(true);const inverse=frame.matrixWorld.clone().invert(),parts=[];let map=null;
 root.traverse(mesh=>{if(!mesh.isMesh)return;for(const m of materialsOf(mesh)){if(!LAMPS.test(m.name))continue;
  parts.push({geometry:mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld)),material:m});if(m.name==='LightA')map=m.map;}});
 return {parts,map};
}

// The SVJ for the traffic renderer (other players' SVJs): one merged part
// per material and wheel, in the car's frame (x right, y up, z back), wheel
// parts about their hub. The calipers ride with the body (they do not spin);
// the paint is white, tinted per car.
export function aventadorTrafficParts(frame){
 frame.updateMatrixWorld(true);const inverse=frame.matrixWorld.clone().invert(),buckets=new Map();
 frame.traverse(mesh=>{if(!mesh.isMesh)return;let hub=null,caliper=false;for(let o=mesh;o&&o!==frame;o=o.parent){if(o.userData.wheelHub)hub=o;if(o.userData.caliper)caliper=true;}if(caliper)hub=null;
  for(const [i,material] of materialsOf(mesh).entries()){
   let geometry=mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));
   if(Array.isArray(mesh.material)){const g=geometry.groups.filter(g=>g.materialIndex===i);if(!g.length){geometry.dispose();continue;}const index=[];const src=geometry.index;for(const r of g)for(let k=r.start;k<r.start+r.count;k++)index.push(src?src.getX(k):k);geometry.setIndex(index);}
   const center=hub?hub.position.clone():null;if(center)geometry.translate(-center.x,-center.y,-center.z);
   for(const name of Object.keys(geometry.attributes))if(!['position','normal','uv'].includes(name))geometry.deleteAttribute(name);
   if(!geometry.attributes.uv)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(geometry.attributes.position.count*2),2));
   const key=material.uuid+':'+(hub?.uuid||'body');
   if(!buckets.has(key)){const m=material.clone(),body=PAINT.test(m.name);if(body){m.color.set('#ffffff');m.map=null;m.roughness=.2;m.metalness=.1;}buckets.set(key,{geometries:[],material:m,body,wheelCenter:center,front:!!hub?.userData.wheelHub.front,kind:4});}
   const flat=geometry.index?geometry.toNonIndexed():geometry;buckets.get(key).geometries.push(flat);if(flat!==geometry)geometry.dispose();
  }});
 return [...buckets.values()].map(part=>{const merged=mergeGeometries(part.geometries),geometry=clusterGeometry(merged,.018);merged.dispose();part.geometries.forEach(g=>g.dispose());return {...part,geometry};});
}
