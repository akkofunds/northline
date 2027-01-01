import * as T from './assets/three.module.js';

// Round close steering-wheel surfaces with one level of Phong subdivision.
// The two endpoint tangent planes determine the curvature at each midpoint.
// Leave open edges, seams, sharp corners and stitched-on details in place.
export function roundedWheelGeometry(source){
 const {position:p,normal:n,uv}=source.attributes,indices=source.index;
 if(!p||!n||!indices||source.groups.length)return source;
 const count=p.count,edges=new Map(),out=[],positions=[],normals=[],uvs=[];
 const a=new T.Vector3(),b=new T.Vector3(),na=new T.Vector3(),nb=new T.Vector3(),d=new T.Vector3();
 const key=(i,j)=>i<j?i*count+j:j*count+i;
 for(let i=0;i<count;i++){
  positions.push(p.getX(i),p.getY(i),p.getZ(i));
  normals.push(n.getX(i),n.getY(i),n.getZ(i));
  if(uv)uvs.push(uv.getX(i),uv.getY(i));
 }
 const idx=indices.array;
 for(let t=0;t<idx.length;t+=3)for(let j=0;j<3;j++){
  const k=key(idx[t+j],idx[t+(j+1)%3]);
  edges.set(k,(edges.get(k)??0)-1);
 }
 function split(i,j){
  const k=key(i,j),entry=edges.get(k);
  if(entry>=0)return entry;
  const id=positions.length/3;
  edges.set(k,id);
  a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,j);
  na.fromBufferAttribute(n,i).normalize();nb.fromBufferAttribute(n,j).normalize();
  d.subVectors(b,a);
  a.lerp(b,.5);
  if(entry===-2&&na.dot(nb)>.62){
   a.addScaledVector(na,-.19*na.dot(d)).addScaledVector(nb,.19*nb.dot(d));
  }
  if(na.dot(nb)>-.999)na.add(nb).normalize();
  positions.push(a.x,a.y,a.z);normals.push(na.x,na.y,na.z);
  if(uv)uvs.push((uv.getX(i)+uv.getX(j))*.5,(uv.getY(i)+uv.getY(j))*.5);
  return id;
 }
 for(let t=0;t<idx.length;t+=3){
  const i=idx[t],j=idx[t+1],k=idx[t+2],x=split(i,j),y=split(j,k),z=split(k,i);
  out.push(i,x,z,x,j,y,z,y,k,x,y,z);
 }
 const g=new T.BufferGeometry();
 g.setIndex(out);g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
 g.computeBoundingSphere();
 return g;
}

export function refineWheel(ride){
 // The M4 is already extracted at full resolution. Replace only the two
 // indexed rim skins on the player's other cars. The source and traffic
 // may share the original attribute buffers and must keep their geometry.
 if(ride.id==='bmw')return;
 ride.cabin.wheel.traverse(o=>{
  if(o.isMesh&&/^(InteriorA|CabinTrim)$/.test(o.material.name))o.geometry=roundedWheelGeometry(o.geometry);
 });
}
