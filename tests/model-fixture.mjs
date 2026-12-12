import fs from 'node:fs';
import * as THREE from '../public/assets/three.module.js';
export function modelGeometry(url,sceneName){
const bytes=fs.readFileSync(url);
const jsonSize=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+jsonSize));
const binaryStart=28+jsonSize;
function attribute(id){const a=gltf.accessors[id],view=gltf.bufferViews[a.bufferView];
  const components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];
  const [width,getter]={5121:[1,'getUint8'],5123:[2,'getUint16'],5125:[4,'getUint32'],5126:[4,'getFloat32']}[a.componentType];
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),values=[];
  for(let i=0;i<a.count;i++)for(let c=0;c<components;c++)values.push(data[getter](binaryStart+(view.byteOffset||0)+(a.byteOffset||0)+i*(view.byteStride||width*components)+c*width,true));
  return a.type==='SCALAR'?values:new THREE.Float32BufferAttribute(values,components);
}
const nodes=gltf.nodes.map(n=>{const node=new THREE.Group();node.name=THREE.PropertyBinding.sanitizeNodeName(n.name||'');node.userData={...(n.extras||{})};
  if(n.matrix)new THREE.Matrix4().fromArray(n.matrix).decompose(node.position,node.quaternion,node.scale);
  else{node.position.fromArray(n.translation||[0,0,0]);node.quaternion.fromArray(n.rotation||[0,0,0,1]);node.scale.fromArray(n.scale||[1,1,1]);}
  if(n.mesh!==undefined)for(const p of gltf.meshes[n.mesh].primitives){const geo=new THREE.BufferGeometry();geo.setAttribute('position',attribute(p.attributes.POSITION));if(p.attributes.NORMAL!==undefined)geo.setAttribute('normal',attribute(p.attributes.NORMAL));if(p.attributes.TEXCOORD_0!==undefined)geo.setAttribute('uv',attribute(p.attributes.TEXCOORD_0));if(p.indices!==undefined)geo.setIndex(attribute(p.indices));node.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({name:gltf.materials?.[p.material]?.name||''})));}
  return node;
});
gltf.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>nodes[i].add(nodes[c])));
const scene=sceneName?gltf.scenes.find(s=>s.name===sceneName):gltf.scenes[gltf.scene||0];
if(!scene)throw Error('Missing model scene '+sceneName);
const model=new THREE.Group();model.name=scene.name||'';scene.nodes.forEach(i=>model.add(nodes[i]));
return model;
}
