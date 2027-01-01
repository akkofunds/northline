import * as T from './assets/three.module.js';
import {point,bank} from './alpine-terrain.js';

// Distribution lines along the open, downhill side of the three valleys.
// Keep them separate from the lifts, tunnels, bridges and chalet terraces.
const runs=[[43540,45620],[55400,57640],[58540,60140]];
export function valleyLines(root){
 const frame=new T.LineBasicMaterial({color:0x303338,transparent:true,opacity:.78,depthWrite:false});
 const wire=new T.LineBasicMaterial({color:0x1e2024,transparent:true,opacity:.45,depthWrite:false});
 for(const [start,end] of runs){
  const lattice=[],lines=[];
  let previous=null;
  for(let s=start;s<=end;s+=160){
   const p=point(s),d=26+2.4*Math.sin(s*.0053),x=Math.cos(p.h),z=Math.sin(p.h);
   const site=(u,y,v=0)=>new T.Vector3(p.x+(u-d)*x-v*z,p.y+y,p.z+(u-d)*z+v*x);
   const beam=(a,b)=>lattice.push(a.x,a.y,a.z,b.x,b.y,b.z);
   const level=bank(s,p,-1,d)-p.y;
   const rings=[level-7,level+1,level+7,8,14,19,23,27,31,34];
   const width=h=>.45+Math.max(0,25-h)*.078;
   const corner=(j,h)=>site((j===0||j===3?-1:1)*width(h),h,(j<2?-1:1)*width(h));
   for(let i=1;i<rings.length;i++){
    const h=rings[i],base=rings[i-1];
    for(let j=0;j<4;j++){
     const next=(j+1)%4;
     beam(corner(j,base),corner(j,h));
     beam(corner(j,h),corner(next,h));
     beam(corner(j,base),corner(next,h));
     beam(corner(next,base),corner(j,h));
    }
   }
   const contacts=[site(0,34)];
   for(const sign of [-1,1])for(const h of [19,23,27]){
    const arm=sign*(h===23?7:5.5),tip=site(arm,h);
    for(const v of [-1,1]){
     beam(site(sign*width(h),h,v*width(h)),tip);
     beam(site(sign*width(h+2.3),h+2.3,v*width(h+2.3)),tip);
    }
    beam(tip,site(arm,h-1.2));
    contacts.push(site(arm,h-1.2));
   }
   if(previous)contacts.forEach((b,i)=>{
    const a=previous[i],sag=i===0?2.7:4.1;
    let last=a;
    for(let k=1;k<=16;k++){
     const t=k/16,q=a.clone().lerp(b,t);
     q.y-=4*sag*t*(1-t);
     lines.push(last.x,last.y,last.z,q.x,q.y,q.z);last=q;
    }
   });
   previous=contacts;
  }
  for(const [data,material] of [[lattice,frame],[lines,wire]]){
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute(data,3));
   geo.computeBoundingSphere();
   const mesh=new T.LineSegments(geo,material);
   mesh.name=material===wire?'Valley conductors':'Lattice towers';
   mesh.layers.enable(2);root.add(mesh);
  }
 }
}
