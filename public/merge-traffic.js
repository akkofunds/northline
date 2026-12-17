import * as THREE from './assets/three.module.js';
import {mergeGeometries} from './assets/BufferGeometryUtils.js';

// Traffic combines clones from several source meshes. A tiling UV can be
// float while its neighbour is packed, so expand only these working copies.
export function mergeTraffic(parts){
 for(const g of parts)for(const name of ['uv','normal']){
  const a=g.attributes[name];if(!a?.normalized)continue;
  const out=new THREE.Float32BufferAttribute(new Float32Array(a.count*a.itemSize),a.itemSize);
  for(let i=0;i<a.count;i++){
   if(a.itemSize===2)out.setXY(i,a.getX(i),a.getY(i));
   else out.setXYZ(i,a.getX(i),a.getY(i),a.getZ(i));
  }
  g.setAttribute(name,out);
 }
 return mergeGeometries(parts);
}
