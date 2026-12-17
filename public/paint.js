import * as THREE from 'three';
import {FINISHES} from './garage.js';

// The BMW and P1 have standard paint in their model files. Convert just
// those panels before the material lighting hooks and garage bind to them.
export function physicalPaint(ride){
 const originals=ride.paints,paints=new Map();
 for(const m of originals){
  if(m.isMeshPhysicalMaterial){paints.set(m,m);continue;}
  const physical=new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(physical,m);
  physical.defines={STANDARD:'',PHYSICAL:''};
  paints.set(m,physical);
 }
 const swap=m=>paints.get(m)||m;
 ride.parts.traverse(o=>{
  if(o.isMesh)o.material=Array.isArray(o.material)?o.material.map(swap):swap(o.material);
 });
 ride.paints=Array.from(paints.values());
}
export function finishCoat(ride,enabled){
 const finish=FINISHES[ride.garage.finish];
 for(const m of ride.paints){
  m.clearcoat=enabled?finish.coat:0;
  m.clearcoatRoughness=finish.topRoughness;
 }
}
