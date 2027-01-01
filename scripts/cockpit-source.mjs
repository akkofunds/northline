// Feed Blender the same sized, decoded meshes as the local car. The source
// is read-only. Isolating the BMW wheel must match rigCockpit in the game.
import {modelGeometry} from '../tests/model-fixture.mjs';
import {steeringParts} from '../public/bmw-cockpit.js';
import * as T from '../public/assets/three.module.js';
import {writeFileSync} from 'node:fs';
const meshes=[];
for(const id of ['bmw','aventador','p1']){
 const model=modelGeometry(new URL('../public/assets/'+id+'.glb',import.meta.url));
 if(id==='bmw'){
  const box=new T.Box3().setFromObject(model),size=box.getSize(new T.Vector3());
  model.rotation.y=Math.PI;
  model.scale.setScalar(4.65/Math.max(size.x,size.z));box.setFromObject(model);
  const center=box.getCenter(new T.Vector3());center.y=box.min.y;model.position.sub(center);
 }
 model.updateMatrixWorld(true);
 model.traverse(o=>{
  if(!o.isMesh||o.parent.name==='SteeringWheel')return;
  const trim=o.material.name.match(/InteriorA|CabinTrim|INT_Interior/);
  if(!trim)return;
  const geo=o.geometry.clone().applyMatrix4(o.matrixWorld),{position,normal,uv}=geo.attributes;
  const faces=id==='bmw'?steeringParts(geo).remaining:geo.index.array;
  meshes.push({name:id+trim[0],positions:Array.from(position.array),normals:Array.from(normal.array),
   uv:Array.from(uv?.array??new Float32Array(2*position.count)),faces:Array.from(faces)});
 });
}
if(meshes.length!==4)throw Error('Check cabin materials before baking');
writeFileSync(process.argv[2],JSON.stringify(meshes));
