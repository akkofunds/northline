import * as THREE from './assets/three.module.js';
// Vertex clustering is used only for distant silhouettes. Keep original meshes
// nearby; preserve UV seams and normal directions rather than deleting faces.
export function clusterGeometry(source,cell,coarse=false){
 const p=source.attributes.position,n=source.attributes.normal,uv=source.attributes.uv;
 const groups=new Map(),remap=new Uint32Array(p.count),positions=[],normals=[],uvs=[];
 for(let i=0;i<p.count;i++){
  const key=[Math.round(p.getX(i)/cell),Math.round(p.getY(i)/cell),Math.round(p.getZ(i)/cell),...(n&&!coarse?[Math.round(n.getX(i)*2),Math.round(n.getY(i)*2),Math.round(n.getZ(i)*2)]:[]),...(uv&&!coarse?[Math.floor(uv.getX(i)*16),Math.floor(uv.getY(i)*16)]:[])].join(',');
  let id=groups.get(key);if(id===undefined){id=positions.length/3;groups.set(key,id);positions.push(p.getX(i),p.getY(i),p.getZ(i));if(n)normals.push(n.getX(i),n.getY(i),n.getZ(i));if(uv)uvs.push(uv.getX(i),uv.getY(i));}remap[i]=id;
 }
 const indices=[],seen=new Set(),index=source.index,count=index?index.count:p.count;
 for(let i=0;i<count;i+=3){const a=remap[index?index.getX(i):i],b=remap[index?index.getX(i+1):i+1],c=remap[index?index.getX(i+2):i+2];if(a===b||b===c||a===c)continue;const key=[a,b,c].sort((a,b)=>a-b).join(',');if(seen.has(key))continue;seen.add(key);indices.push(a,b,c);}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));if(n)g.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));if(uv)g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setIndex(indices);g.computeBoundingSphere();return g;
}

export function prepareCarLOD(player){
 const entries=[];player.traverse(mesh=>{
  if(!mesh.isMesh)return;
  let wheel=false;for(let o=mesh;o&&o!==player;o=o.parent)if(o.name==='BMW steering wheel')wheel=true;
  if(wheel)return;const full=mesh.geometry;full.computeBoundingBox();const size=full.boundingBox.getSize(new THREE.Vector3());
  // Keep the source cabin in cockpit view. Outside, small badges and hidden
  // interior detail do not need hundreds of thousands of triangles.
  const tags=mesh.material?.name||'',cabin=/Interior|Glass|glass/.test(tags);
  const reduced=clusterGeometry(full,Math.max(size.x,size.y,size.z)/100);
  entries.push({mesh,full,reduced,cabin});
 });
 let previous='';return (low,cockpit)=>{const key=low+':'+cockpit;if(key===previous)return;previous=key;for(const e of entries)e.mesh.geometry=low&&!(cockpit&&e.cabin)?e.reduced:e.full;};
}
