import * as THREE from './assets/three.module.js';
// The supplied rally atlas contains its red lens region at these UVs. Select
// the real rear-facing lens triangles, not guessed boxes behind the bumper.
export function rallyLampGeometry(geometry){
 const p=geometry.attributes.position,uv=geometry.attributes.uv,index=geometry.index,selected=[];
 if(!uv)return null;
 for(let i=0;i<(index?.count||p.count);i+=3){const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j);
  if(ids.every(j=>p.getZ(j)>1.5&&uv.getX(j)>.67&&uv.getX(j)<.9&&uv.getY(j)>.46&&uv.getY(j)<.53))selected.push(...ids);
 }
 if(!selected.length)return null;const g=geometry.clone();g.setIndex(selected);const compact=g.toNonIndexed();g.dispose();const n=compact.attributes.normal,pos=compact.attributes.position;for(let i=0;i<pos.count;i++)pos.setXYZ(i,pos.getX(i)+(n?.getX(i)||0)*.003,pos.getY(i)+(n?.getY(i)||0)*.003,pos.getZ(i)+(n?.getZ(i)||1)*.003);compact.computeBoundingBox();return compact;
}
export function lampColor(braking){return braking?new THREE.Color().setRGB(2.4,.85,.6):new THREE.Color().setRGB(.3,.12,.1);}
// Indicator positions on the body itself (front is -z, the car's left -x):
// at lamp height, just inside the body's width at that end, flush with the
// front or rear face. Mirrors, wings and aerials never push them out into the
// air: the roof height is the top 1% of the surface, not its highest point.
export function indicatorCorners(attributes){
 const box=new THREE.Box3(),p=new THREE.Vector3();for(const a of attributes)for(let i=0;i<a.count;i++)box.expandByPoint(p.fromBufferAttribute(a,i));
 const bins=new Uint32Array(400),span=Math.max(1e-6,box.max.y-box.min.y);let count=0,roof=box.max.y;
 for(const a of attributes)for(let i=0;i<a.count;i++){bins[Math.min(399,Math.floor((a.getY(i)-box.min.y)/span*400))]++;count++;}
 for(let k=399,above=0;k>=0;k--){above+=bins[k];if(above>count*.01){roof=box.min.y+(k+1)/400*span;break;}}
 return [[.46,false],[.56,true]].map(([height,rear])=>{
  const y=box.min.y+(roof-box.min.y)*height,end=rear?box.max.z:box.min.z,slab=[];
  for(const a of attributes)for(let i=0;i<a.count;i++)if(Math.abs(a.getY(i)-y)<.1&&Math.abs(a.getZ(i)-end)<.6)slab.push(Math.abs(a.getX(i)),a.getZ(i));
  let width=0;for(let i=0;i<slab.length;i+=2)width=Math.max(width,slab[i]);
  const x=width-.1;let face=rear?-Infinity:Infinity;for(let i=0;i<slab.length;i+=2)if(Math.abs(slab[i]-x)<.08)face=rear?Math.max(face,slab[i+1]):Math.min(face,slab[i+1]);
  return [x,y,Number.isFinite(face)?face+(rear?-.02:.02):end];
 });
}
