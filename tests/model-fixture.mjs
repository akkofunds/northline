import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptDecoder} from '../public/assets/meshopt-decoder.js';
import {readFileSync} from 'node:fs';
await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
export function readModel(url){return io.readBinary(readFileSync(url));}
import * as THREE from '../public/assets/three.module.js';
export function modelGeometry(url,sceneName){
const bytes=readFileSync(url),len=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+len));
const binaryStart=28+len,cache=new Map();
function attribute(id){const a=gltf.accessors[id],view=gltf.bufferViews[a.bufferView];
 const ext=view.extensions.EXT_meshopt_compression;
 if(!cache.has(view)){
  const data=new Uint8Array(view.byteLength);
  MeshoptDecoder.decodeGltfBuffer(data,ext.count,ext.byteStride,bytes.subarray(binaryStart+(ext.byteOffset||0),binaryStart+(ext.byteOffset||0)+ext.byteLength),ext.mode,ext.filter);
  cache.set(view,new DataView(data.buffer));
 }
 const data=cache.get(view),components={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type],values=[];
 const [width,getter,unit]={5120:[1,'getInt8',127],5121:[1,'getUint8',255],5122:[2,'getInt16',32767],5123:[2,'getUint16',65535],5125:[4,'getUint32'],5126:[4,'getFloat32']}[a.componentType];
 for(let i=0;i<a.count;i++)for(let c=0;c<components;c++){
  const v=data[getter]((a.byteOffset||0)+i*ext.byteStride+c*width,true);
  values.push(a.normalized?Math.max(-1,v/unit):v);
 }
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
