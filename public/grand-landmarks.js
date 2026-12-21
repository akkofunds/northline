import * as T from 'three';
import {GRAND,deckPoint} from './track.js';
import {bank,point} from './alpine-terrain.js';
import {BORES,VILLAGES,uphill} from './grand-loop.js';
import {bloomSource} from './material-patch.js';

function at(s,x,y){
 const p=deckPoint(GRAND.start+s,x,y);
 return new T.Vector3(p.x,p.y,p.z);
}

// Batch by location, then by whether the detail lights up at dusk.
// Cables and chalet foundations use local station coordinates.
export function landmarks(root){
 const fixed=new T.MeshStandardMaterial({roughness:.62,metalness:.22});
 const light=new T.MeshBasicMaterial();bloomSource(light);
 const unit=new T.BoxGeometry(),up=new T.Vector3(0,1,0);
 const meshes=[],parts=[[],[]];
 function beam(a,b,w,d,c,glow=false){
  const v=b.clone().sub(a),h=v.length();
  if(h<.001)return;
  const q=new T.Quaternion().setFromUnitVectors(up,v.normalize());
  const m=new T.Matrix4().compose(a.clone().lerp(b,.5),q,new T.Vector3(w,h,d));
  parts[+glow].push({m,c});
 }
 function batch(name){
  for(const [i,list] of parts.entries()){
   if(!list.length)continue;
   const mesh=new T.InstancedMesh(unit,i?light:fixed,list.length);
   mesh.name=name;mesh.layers.enable(1);mesh.castShadow=!i;mesh.receiveShadow=!i;
   list.forEach(({m,c},k)=>{mesh.setMatrixAt(k,m);mesh.setColorAt(k,new T.Color(c));});
   mesh.computeBoundingSphere();
   meshes.push(mesh);root.add(mesh);list.length=0;
  }
 }
 // Pitched eaves, chalet balconies and shutters in the lower valleys.
 function lodge(s,n,x,scale,color,chapel=false){
  const p=point(s),c=Math.cos(p.h),u=Math.sin(p.h);
  const base=bank(s,p,n,x)-.6;
  const angle=-p.h+(n<0?Math.PI:0);
  function box(a,b,z,w,h,d,paint,lit=false,tilt=0){
   const m=new T.Matrix4().makeRotationY(angle);
   const pos=new T.Vector3(a*scale,b*scale,z*scale).applyMatrix4(m);
   pos.add(new T.Vector3(p.x+n*c*x,base,p.z+n*u*x));
   if(tilt)m.multiply(new T.Matrix4().makeRotationX(tilt));
   m.scale(new T.Vector3(w*scale,h*scale,d*scale)).setPosition(pos);
   parts[+lit].push({m,c:paint});
  }
  const wood=0x5f3823,slate=0x393941,glass=0x426176;
  box(0,-5.2,0,10,17.4,14,0xd2cab6);
  box(0,5.8,0,10,4.8,14,color);
  for(const y of [3.6,7.91])box(0,y,0,10.35,.26,14.36,wood);
  for(const z of [-6.82,6.82])box(-5.1,5.84,z,.26,4.5,.27,wood);
  // Timber balconies with geranium boxes and projecting roof beams.
  for(const z of [-5.1,0,5.1]){
   box(-6.85,5.01,z,.44,.35,2.73,0x442821);
   box(-6.91,5.22,z,.55,.3,2.82,0x41622b);
   for(let j=-2;j<=2;j++)box(-7.1,5.37+.06*Math.cos(j*4),z+j*.51,.38,.31,.42,j%2?0xeb674c:0xb8152a);
   box(-6,7.96,z,2.06,.27,.26,wood);
  }
  for(let j=0;j<7;j++)box(0,8.3+j*.5,0,10,.52,14-2*j,color);
  for(const sign of [-1,1]){
   box(0,9.5,sign*4.13,12.4,.39,9.6,slate,false,sign*.456);
   for(const x of [-4,0,4])for(const y of [2,6]){
    box(x,y,sign*7.04,1.2,1.84,.16,glass);
    box(x,y,sign*7.14,.1,1.84,.09,0xdac1a3);
   }
  }
  for(const z of [-4.6,0,4.6]){
   for(const y of [2.2,6.1]){
    box(-5.03,y,z,.12,2.1,1.87,wood);
    box(-5.13,y,z,.17,1.84,1.56,glass);
    if(y>4||z>0)box(-5.21,y,z,.028,1.7,1.49,0xf6b561,true);
    box(-5.25,y,z,.1,1.84,.08,0xe8e3d7);
    box(-5.25,y+.3,z,.1,.08,1.66,0xe8e3d7);
    for(const k of [-1,1])box(-5.15,y,z+k*1.29,.21,2,.72,0x365245);
   }
  }
  box(-5.83,4.27,0,2,.29,14.1,wood);
  box(-6.76,5.26,0,.17,.17,14.1,wood);
  for(let k=-12;k<=12;k++)box(-6.74,4.73,k*.56,.16,1.1,.3,wood);
  box(2.42,11.17,2.31,.92,3.45,.84,0xb49d87);
  if(chapel){
   // The Swiss cross on a hanging flag faces the road on both approaches.
   box(-8.1,4,-5,.11,10,.11,0xc4bbae);
   box(-9.4,7.6,-5,2.71,2.71,.07,0xd4201a);
   box(-9.4,7.6,-5,.52,1.78,.1,0xffffff);
   box(-9.4,7.6,-5,1.78,.52,.1,0xffffff);
   box(-1,9,8,5,19,5,0xede6d6);
   box(-1,17,8,5.45,3,5.45,0x55403b);
   for(let j=0;j<21;j++)box(-1,18.5+j*.47,8,6-j*.29,.51,6-j*.29,0x48444c);
   box(-1,28.8,8,.16,3,.16,wood);box(-1,29.3,8,.16,.18,1.7,wood);
  }
 }
 for(const centre of VILLAGES){
  const n=Math.sign(uphill(centre));
  for(let i=0;i<7;i++){
   const s=centre+i*37;
   lodge(s,n,22+(i%3)*6,.86+.12*(i%3),[0x956347,0xa57755,0xe3dbc8][i%3],i===3);
  }
  // Follow the terrace with a two-rail split timber fence.
  let last;
  for(let j=0;j<=64;j++){
   const t=centre-17+4*j,p=point(t),d=12.6;
   const foot=at(t,n*d,bank(t,p,n,d)-p.y-.3);
   beam(foot,foot.clone().addScaledVector(up,1.57),.16,.15,0x684433);
   if(last)for(const y of [.68,1.26]){
    beam(last.clone().addScaledVector(up,y),foot.clone().addScaledVector(up,y),.17,.14,0x916c49);
   }
   last=foot;
  }
  batch('Village');
 }
 // A pair of moving cabins on each lift. Both use the same parabolic
 // sag as the cables. They slow down as they approach the terminal.
 const lifts=[];
 for(const s of [712,7040,13550,19130,21680,32520,39060,46440,51730,60830]){
  const n=Math.sign(uphill(s)),A=at(s-34,-n*84,9),B=at(s+53,n*103,94);
  const base=(f,z,out)=>{out.lerpVectors(A,B,f);out.y-=47*f*(1-f);out.z+=z;return out;};
  // The sheaves sit above both cable paths, with open space over the road.
  for(const p of [A,B]){
   const foot=p.clone();foot.y-=190;
   beam(foot,p,1.3,1.3,0x40454a);
   beam(p.clone().add(new T.Vector3(0,0,-6)),p.clone().add(new T.Vector3(0,0,6)),1,1,0x484847);
  }
  for(const z of [-4,4]){
   let last=base(0,z,new T.Vector3());
   for(let j=1;j<=32;j++){
    const p=base(j/32,z,new T.Vector3());beam(last,p,.105,.105,0x262735);
    last=p;
   }
  }
  batch('Lift cables');
  for(const z of [-4,4]){
   const cabin=new T.Group();
   // Instance the complete cabin as one draw with a movable origin.
   const m=new T.Matrix4();
   const panel=(x,y,z,w,h,d,c)=>{
    m.makeScale(w,h,d).setPosition(x,y,z);
    parts[0].push({m:m.clone(),c});
   };
   panel(0,-1.5,0,.16,3,.23,0x292d30);
   panel(0,-3.1,0,4.5,.38,2.89,0xe12713);
   panel(0,-4,0,4.21,1.51,2.69,0x173545);
   panel(0,-5.18,0,4.35,1.17,2.77,0xd81b0b);
   panel(0,-5.68,0,4.41,.12,2.81,0xece6d9);
   for(const x of [-2,-.65,.65,2])panel(x,-4,0,.1,1.62,2.77,0x252328);
   for(const sign of [-1,1]){
    panel(0,-5.13,sign*1.4,.2,.77,.06,0xffffff);
    panel(0,-5.13,sign*1.4,.77,.2,.06,0xffffff);
   }
   batch('Gondola');
   const mesh=meshes.pop();cabin.add(mesh);root.add(cabin);
   cabin.rotation.y=Math.atan2(A.z-B.z,B.x-A.x);
   lifts.push({cabin,base,z,mid:A.clone().lerp(B,.5)});
  }
 }
 for(const [a,b] of BORES){
  for(const s of [a,b]){
   beam(at(s,-10,7),at(s,11.5,7),2.4,2.6,0x808586);
   for(const x of [-8.7,10.2])beam(at(s,x,-2),at(s,x,8.2),2.4,3.8,0x777977);
   batch('Tunnel mouth');
  }
 }
 return (camera,lamps,lean,time)=>{
  for(const lift of lifts){
   const {cabin,base,z,mid}=lift;
   cabin.visible=camera.position.distanceToSquared(mid)<900*900;
   if(cabin.visible)base(.5+.5*Math.cos(time*.067)*Math.sign(z),z,cabin.position);
  }
  light.color.setRGB(.07+lamps*1.75,.14+lamps*1.2,.41+lamps*.7);
  for(const mesh of meshes){
   const b=mesh.boundingSphere;
   mesh.visible=camera.position.distanceToSquared(b.center)<((lean?1250:2450)+b.radius)**2;
  }
 };
}
