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
