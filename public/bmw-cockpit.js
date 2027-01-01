import * as THREE from './assets/three.module.js';
// Weld coincident vertices to select complete disconnected model parts, never
// slice the rim, spokes or buttons through an arbitrary triangle boundary.
export function steeringParts(geometry){
 const p=geometry.attributes.position,idx=geometry.index,n=p.count,parent=Array.from({length:n},(_,i)=>i),keys=new Map();
 const find=a=>{while(a!==parent[a]){parent[a]=parent[parent[a]];a=parent[a];}return a;};const join=(a,b)=>parent[find(a)]=find(b);
 for(let i=0;i<n;i++){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>Math.round(v*10000)).join(',');if(keys.has(key))join(i,keys.get(key));else keys.set(key,i);}
 const count=idx?idx.count:n;for(let i=0;i<count;i+=3){const a=idx?idx.getX(i):i;join(a,idx?idx.getX(i+1):i+1);join(a,idx?idx.getX(i+2):i+2);}
 const bounds=new Map();for(let i=0;i<n;i++){const r=find(i);if(!bounds.has(r))bounds.set(r,new THREE.Box3());bounds.get(r).expandByPoint(new THREE.Vector3().fromBufferAttribute(p,i));}
 const selectedRoots=new Set();for(const [r,b]of bounds){const c=b.getCenter(new THREE.Vector3());if(c.x>-.54&&c.x<-.17&&c.y>.67&&c.y<1&&c.z>-.37&&c.z<-.20&&b.min.x>-.56&&b.max.x<-.15&&b.min.y>.64&&b.max.y<1.02&&b.min.z>-.40&&b.max.z<-.18)selectedRoots.add(r);}
 const selected=[],remaining=[];for(let i=0;i<count;i+=3){const ids=[0,1,2].map(j=>idx?idx.getX(i+j):i+j);(selectedRoots.has(find(ids[0]))?selected:remaining).push(...ids);}return {selected,remaining};
}
export function rigCockpit(model,player){
 player.updateMatrixWorld(true);const inverse=player.matrixWorld.clone().invert(),wheel=new THREE.Group();wheel.name='BMW steering wheel';wheel.position.set(-.355,.828,-.298);player.add(wheel);const meshes=[];model.traverse(o=>{if(o.isMesh)meshes.push(o);});let triangles=0;
 for(const mesh of meshes){const baked=mesh.geometry.clone().applyMatrix4(inverse.clone().multiply(mesh.matrixWorld));const {selected,remaining}=steeringParts(baked);if(selected.length){const geo=baked.clone();geo.setIndex(selected);const compact=geo.toNonIndexed();geo.dispose();compact.translate(.355,-.828,.298);compact.computeBoundingSphere();const material=mesh.material.clone();material.transparent=false;material.alphaTest=0;material.depthWrite=true;material.roughness=Math.max(.48,material.roughness||0);material.metalness=Math.min(.15,material.metalness||0);material.side=THREE.DoubleSide;const part=new THREE.Mesh(compact,material);part.castShadow=true;wheel.add(part);mesh.geometry=mesh.geometry.clone();mesh.geometry.setIndex(remaining);triangles+=selected.length/3;}baked.dispose();}
 if(triangles<500)throw Error('BMW steering wheel geometry not found');
 const glazing=[];model.traverse(mesh=>{if(!mesh.isMesh)return;const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];if(!materials.some(m=>/^(glasswindshiled|glass)$/.test(m.name)))return;const glass=m=>/^(glasswindshiled|glass)$/.test(m.name),inside=materials.map(m=>glass(m)?new THREE.MeshPhysicalMaterial({name:'BMW interior glazing',color:'#bbced1',transparent:true,opacity:.063,roughness:.12,metalness:0,envMapIntensity:.28,side:THREE.BackSide,depthWrite:false,depthTest:true}):m),
  // Low: the same tint without lighting, a cheaper layer over every window.
  plain=materials.map(m=>glass(m)?new THREE.MeshBasicMaterial({name:'BMW interior glazing (Low)',color:'#bbced1',transparent:true,opacity:.063,side:THREE.BackSide,depthWrite:false,depthTest:true}):m);
  glazing.push({mesh,outside:mesh.material,inside:Array.isArray(mesh.material)?inside:inside[0],plain:Array.isArray(mesh.material)?plain:plain[0]});});let view='outside';
 const axis=new THREE.Vector3(0,.39,.921).normalize();return {wheel,triangles,glazing,restoreClone(clone){clone.traverse(o=>{const g=glazing.find(g=>g.mesh.name===o.name);if(g)o.material=g.outside;});},setView(active,low=false){const next=active?(low?'plain':'inside'):'outside';if(next===view)return;view=next;for(const g of glazing)g.mesh.material=g[next];},update(steer){const angle=-steer*12;wheel.quaternion.setFromAxisAngle(axis,angle);return angle;}};
}
