import * as T from 'three';
import {firs} from './trees.js';
import {GRAND,frame} from './track.js';
import {uphill,inside,VILLAGES,BORES,CROSSINGS,GALLERIES,sectorAt,waterLevel} from './grand-loop.js';
import {bank,point} from './alpine-terrain.js';
import {forest,meadow} from './gp-forest.js';

// Refill a small fixed window of meadow patches as the driver moves.
// Align the long edge with the grade and slope across the verge.
function alpineMeadows(root){
 const grass=meadow(true);root.add(grass);
 const scale=new T.Vector3(),matrix=new T.Matrix4(),p={};
 const from=new T.Vector3(),across=new T.Vector3(),up=new T.Vector3();
 const count=Math.round(GRAND.length/6.9),step=GRAND.length/count;
 let last=-1;
 return (s,lean)=>{
  grass.visible=!lean;
  if(lean)return;
  const id=Math.floor((s-GRAND.start)/step);
  if(id===last)return;
  last=id;grass.count=0;
  for(let j=id-14;j<=id+14;j++){
   const t=((j%count)+count)%count*step;
   if(inside(t,BORES)>-20||inside(t,CROSSINGS)>-128||inside(t,GALLERIES)>-8)continue;
   frame(GRAND.start+t,p);
   if(p.y>589)continue;
   const x=Math.cos(p.h),z=Math.sin(p.h);
   from.set(z,p.g,-x).normalize();
   for(const n of [-1,1]){
    const d=n>0?9.91:8.43,y=bank(t,p,n,d);
    if(y<waterLevel(t))continue;
    across.set(x,(bank(t,p,n,d+1)-y)*n,z);
    up.crossVectors(across,from).normalize();
    across.crossVectors(from,up);
    const h=1.26+.34*Math.cos(t*.19+n);
    matrix.makeBasis(from,up,across).scale(scale.set(1.02,h,1.34));
    matrix.setPosition(p.x+n*d*x,y-.062,p.z+n*d*z);
    grass.setMatrixAt(grass.count++,matrix);
   }
  }
  grass.instanceMatrix.needsUpdate=true;
 };
}

export async function woodlands(root,hills,kit){
 let seed=3003;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const {g,mat,update:near}=firs(root,kit);
 const cells=new Map(),key=(x,z)=>Math.floor(x/260)*2048+Math.floor(z/260);
 function tree(x,y,z,h){
  const k=key(x,z);
  if(!cells.has(k))cells.set(k,[]);
  const w=h*(.65+random()*.69);
  cells.get(k).push({x,z,y,h,w,rotation:random()*Math.PI,tint:.52+random()*.87});
 }
 for(const mesh of hills){
  const v=mesh.geometry.attributes.position.array;
  // Use barycentric coordinates on the drawn triangles to avoid
  // regular planting rows. Leave clearance for the entire road corridor.
  const index=mesh.geometry.index.array,dist=mesh.userData.clearance;
  for(let i=0;i<index.length;i+=3){
   const a=index[i],b=index[i+1],c=index[i+2];
   if(dist[a]<118||dist[a]>1450||!dist[b]||!dist[c]||random()<.3)continue;
   const u=random(),w=(1-u)*random(),t=1-u-w;
   const y=u*v[a*3+1]+w*v[b*3+1]+t*v[c*3+1];
   if(y<35||y>620)continue;
   const x=u*v[a*3]+w*v[b*3]+t*v[c*3],z=u*v[a*3+2]+w*v[b*3+2]+t*v[c*3+2];
   if(Math.sin(.006*x+Math.cos(.008*z)*2)+Math.sin(.013*z-.002*x)<-.38)continue;
   tree(x,y-2,z,14+random()*13);
  }
  delete mesh.userData.clearance;
 }
 const shrubs=await forest(root,kit,plant=>{
  for(let s=0;s<GRAND.length;s+=3+random()*2.5){
   if(inside(s,BORES)>-18||inside(s,CROSSINGS)>-130||inside(s,GALLERIES)>-8)continue;
   const p=point(s),style=sectorAt(s).style;
   if(p.y>694)continue;
   for(const n of [-1,1]){
    const high=uphill(s)*n>0;
    if(!high&&style==='lake'&&Math.sin(.023*s)>.04)continue;
    const offset=high?VILLAGES.find(c=>s>=c-27&&s<c+249):undefined;
    if(offset!==undefined){
     const d=15.75;
     if(Math.cos(s*.079)>.02)plant({x:p.x,z:p.z,y:bank(s,p,n,d),ux:Math.sin(p.h),uz:-Math.cos(p.h)},n*d,1.32,'bush',false);
     if(Math.abs(((s-offset+24)%24)-12)<2.32){
      const x=19;
      tree(p.x+n*x*Math.cos(p.h),bank(s,p,n,x)-1.16,p.z+n*x*Math.sin(p.h),8+4*Math.sin(s*.42));
     }
     continue;
    }
    const cluster=Math.sin(s*.015)+.5*Math.sin(s*.032+n);
    if((style==='pasture'||style==='village')&&cluster<.35)continue;
    const density=style==='woods'?1:.53+cluster*.35;
    if(random()<density){
     for(let j=0;j<4;j++){
      if(!high&&j>=2)continue;
      const d=14+10*j+random()*8,y=bank(s,p,n,d);
      if(y<waterLevel(s)+2)continue;
      tree(p.x+n*d*Math.cos(p.h),y-1.15,p.z+n*d*Math.sin(p.h),9+random()*14);
     }
    }
    // Larches, mountain ash and broadleaf trees form lighter patches at
    // the forest edge. Use the grove LOD already shared with Kaze.
    if(p.y<490&&high&&random()<.38&&Math.sin(.029*s+n)>-.4){
     const d=14+random()*5;
     const kind=random()<.52?'oak':'maple';
     plant({x:p.x,z:p.z,y:bank(s,p,n,d),ux:Math.sin(p.h),uz:-Math.cos(p.h)},n*d,
      .79+random()*.55,kind,style==='pasture'||Math.cos(s*.014)>.67);
    }
   }
  }
 });
 const m=new T.Matrix4(),scale=new T.Vector3(),tint=new T.Color(),sets=[];
 for(const trees of cells.values()){
  const mesh=new T.InstancedMesh(g,mat,trees.length);
  mesh.name='Alpine tree line';
  trees.forEach((t,i)=>{
   m.makeRotationY(t.rotation).scale(scale.set(t.w,t.h,t.w)).setPosition(t.x,t.y,t.z);
   mesh.setMatrixAt(i,m);mesh.setColorAt(i,tint.setScalar(1.5*t.tint));
  });
  mesh.computeBoundingSphere();sets.push(mesh);root.add(mesh);
 }
 const verge=alpineMeadows(root);
 return (camera,lean,s)=>{
  shrubs(camera,lean);verge(s,lean);near(camera,lean,cells,key);
  for(const mesh of sets){
   const b=mesh.boundingSphere;
   const dist=camera.position.distanceToSquared(b.center);
   mesh.visible=dist<((lean?680:1440)+b.radius)**2;
   mesh.receiveShadow=!lean&&dist<(b.radius+85)**2;
  }
 };
}
