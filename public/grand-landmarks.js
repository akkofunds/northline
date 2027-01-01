import * as T from 'three';
import {GRAND,deckPoint} from './track.js';
import {lakes,villageSigns} from './alpine-lakes.js';
import {hamlets} from './alpine-hamlets.js';
import {bank,point} from './alpine-terrain.js';
import {BORES,VILLAGES,uphill,waterLevel} from './grand-loop.js';
import {bloomSource} from './material-patch.js';

function at(s,x,y){
 const p=deckPoint(GRAND.start+s,x,y);
 return new T.Vector3(p.x,p.y,p.z);
}

// Batch by location, then by whether the detail lights up at dusk.
// Cables and chalet foundations use local station coordinates.
export function landmarks(root,kit){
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
 lakes(root);villageSigns(root,at,beam,batch);
 hamlets(root,parts,batch,meshes);
 for(const centre of VILLAGES){
  const n=Math.sign(uphill(centre));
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
 const carriage=new T.MeshStandardMaterial({vertexColors:true,roughness:.35,metalness:.38});
 const glass=new T.MeshStandardMaterial({vertexColors:true,roughness:.12,metalness:.57});
 const arms=new T.MeshStandardMaterial({vertexColors:true,roughness:.49,metalness:.54});
 const lifts=[];
 for(const s of [712,7040,13550,19130,21680,32520,39060,46440,51730,60830]){
  const n=Math.sign(uphill(s)),A=at(s-34,-n*84,9),B=at(s+53,n*103,94);
  const base=(f,z,out)=>{out.lerpVectors(A,B,f);out.y-=47*f*(1-f);out.z+=z;return out;};
  // A reinforced landing and pile cap where the lake lift starts.
  if(s===712){
   const y=waterLevel(s);
   const v=(x,h,z)=>new T.Vector3(A.x+x,y+h,A.z+z);
   beam(v(0,-13,0),v(0,1.04,0),7,8,0x796f64);
   beam(v(0,.92,0),v(0,1.44,0),9,12,0xb5ad98);
   for(const n of [-1,1]){
    beam(v(-4.5,1.6,n*5.9),v(4.5,1.6,n*5.9),.25,.25,0x242733);
    for(const x of [-4,0,4])beam(v(x,1.4,n*5.9),v(x,2.65,n*5.9),.1,.11,0x464038);
    beam(v(-4,2.63,n*5.9),v(4,2.63,n*5.9),.085,.083,0x52473c);
    beam(v(n*2.9,1.45,0),A.clone().add(new T.Vector3(0,-5,0)),.44,.44,0x545655);
   }
  }
  // The sheaves sit above both cable paths, with open space over the road.
  for(const p of [A,B]){
   const foot=p.clone();foot.y-=190;
   beam(foot,p,1.3,1.3,0x40454a);
   const head=new T.Mesh(kit.Sheaves,arms);
   head.name='Lift sheaves';head.position.copy(p);
   head.castShadow=head.receiveShadow=true;
   root.add(head);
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
   const body=new T.Mesh(kit.Gondola,carriage);
   body.name='Gondola';body.castShadow=body.receiveShadow=true;
   cabin.add(body,new T.Mesh(kit.Glazing,glass));root.add(cabin);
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
   const b=mesh.boundingSphere??mesh.geometry.boundingSphere;
   mesh.visible=camera.position.distanceToSquared(b.center)<((lean?1250:2450)+b.radius)**2;
  }
 };
}
