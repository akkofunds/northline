import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {tokyo,water,elevation} from './tokyo-layout.js';
import {tokyoRoads} from './tokyo-roads.js';
import {art} from './tokyo-art.js';
import {landmarks,crossings} from './tokyo-landmarks.js';

function districts(add,random){
 const hit={};
 const occupied=new Map(),cell=(x,z)=>Math.floor(x/40)*1000+Math.floor(z/40);
 function reserve(x,z,radius){
  if(water(x,z)||Math.abs(x-1410)<352||Math.hypot(x,z+553)<70||Math.abs(z-26-.15*x)<radius+4&&Math.abs(x)<830)return false;
  for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)
   for(const [px,pz,r] of occupied.get(cell(x,z)+a*1000+b)||[])
    if((px-x)**2+(pz-z)**2<(radius+r)**2)return false;
  const id=cell(x,z);
  if(!occupied.has(id))occupied.set(id,[]);
  occupied.get(id).push([x,z,radius]);return true;
 }
 for(const side of [-1,1]){
  let next=0,last=null;
  for(const e of tokyo.edges){
   const {line,along,ux,uz}=e;
   if(last!==line){last=line;next=5;}
   if(along<next)continue;
   const arterial=line.half>6,alley=line.half<4;
   const w=alley?7+random()*5:12+random()*14;
   const d=alley?10:12+random()*8;
   next=along+w+.2;
   const x=e.x+e.dx*.5,z=e.z+e.dz*.5;
   const front=line.half+3.05+random()*.95;
   const nx=-uz*side,nz=ux*side;
   const a=x+nx*(front+d*.5),b=z+nz*(front+d*.5);
   if(tokyo.near(a,b,hit,line)<Math.hypot(w,d)/2+1||tokyo.near(a,b)<d*.43||!reserve(a,b,w*.42))continue;
   const neon=x<420&&x>-590&&z>-450||x<-1510&&z>-820;
   const business=z<-740||x<-1800;
   const port=x>1700||z>601;
   const h=alley?10+random()*11:port?14+random()*23:business?26+random()**2*96:15+random()**2*(arterial?49:33);
   const yaw=Math.atan2(-nx,-nz);
   function face(k,u,y,v,width,height,depth,color=0xffffff){
    add(k,x+ux*u+nx*(front-v),y,z+uz*u+nz*(front-v),yaw,width,height,depth,color);
   }
   const pattern=alley?2:business&&random()<.37?5:random()*8|0;
   face('wall'+pattern,0,h*.5,-d*.5,w,h,d);
   face('box',0,h+.19,-d*.5,w+.26,.48,d+.26,0x656d76);
   face('box',0,h+1.6,-d*.5,w*.43,3.2,d*.52,0x778398);
   if(h>42){
    face('lit',0,h-.5,-d*.5,w+.09,.23,d+.09,random()>.5?0x42bbff:0xffbf81);
    face('lit',w*.43,h+.74,-2,.34,.55,.34,0xff2415);
    if(random()<.4)face('wall'+(random()*8|0),0,h+8,-d*.52,w*.74,16,d*.78);
   }
   // Retail podium, overhang, service doors, illuminated shop fascia.
   const shop=port?7:alley?[3,5,1,0][random()*4|0]:random()*8|0;
   face('shop'+shop,0,2.51,.12,w-.24,4.86,.35);
   if(shop===3||shop===5||shop===1){
    face('box',0,3.13,.92,w,.31,1.7,0x452e30);
    for(let j=-2;j<=2;j++){
     face('box',w*j*.18,2.66,1.6,.085,.89,.085,0x38212c);
     face('lantern',w*j*.18,2.49,1.6,.47,.74,.47,shop===1?0xffb648:0xff4020);
    }
   }
   face('box',0,3.59,.47,w,.18,1.2,0x404556);
   face('lit',0,3.49,.97,w*.97,.055,.08,random()>.5?0xffe6c7:0x95defc);
   for(const end of [-1,1])face('box',end*(w/2-.17),2.6,.33,.34,5.3,.7,0x50525a);
   if((neon||random()<.25)&&!port){
    const H=Math.min(13,h-5),u=w*.37;
    const k='flag'+(random()*12|0);
    add(k,x+ux*u+nx*(front-1.4),H*.5+4.3,z+uz*u+nz*(front-1.4),yaw+Math.PI/2,Math.min(2.54,H*.22),H,.44,0xffffff);
    if(neon&&random()<.6)face('flag'+(random()*12|0),-w*.41,H*.54+5,.4,1.72,H,.49);
   }
   if(!alley&&(neon||random()<.19)){
    const H=Math.min(h-7,w*.75);
    face('board'+(random()*6|0),-w*.025,6+H*.5,.35,H*.9,H,.43);
    if(random()<.52){
     const u=side*w*.5;
     add('board'+(random()*6|0),x+ux*u+nx*(front+d*.52),H*.5+6,z+uz*u+nz*(front+d*.52),yaw+Math.PI/2,d*.86,H,.21,0xffffff);
    }
   }
   if(alley){
    face('box',-w*.32,1,-.04,1.3,2.1,1.95,0xb22c22);
    face('lit',-w*.32,1.45,1,1.17,.76,.1,0xfacc96);
   }
  }
 }
 // Offset tower clusters beyond the street fronts. Keep a clear corridor
 // for every crossing, the rail line and the orange observation tower.
 for(let i=0;i<7100;i++){
  const x=random()*6610-3300,z=random()*3270-2480;
  const w=16+random()*26;
  if(tokyo.near(x,z)<w*.8+4||!reserve(x,z,w*.63))continue;
  const core=x<-1350||z<-1120&&x<1050;
  const h=24+random()**2*(core?202:99);
  const yaw=(random()-.5)*.85;
  add('wall'+(random()*8|0),x,h*.5,z,yaw,w,h,w,0xffffff);
  if(h>60)add('lit',x,h,z,yaw,w+.05,.54,w+.05,random()<.38?0xff6627:0x92dafa);
 }
}

export async function buildTokyo(scene){
 const kit=await new GLTFLoader().loadAsync('./assets/city/streetkit.glb');
 const group=new THREE.Group();group.name='Tokyo';
 let seed=2026;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const box=new THREE.BoxGeometry(),solid=new THREE.MeshStandardMaterial({roughness:.72,emissive:0x10131e});
 const glow=new THREE.MeshStandardMaterial({emissive:0xffffff});
 glow.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ntotalEmissiveRadiance*=vColor.rgb;');};
 const models={box:[box,solid,335],paint:[box,new THREE.MeshStandardMaterial({emissive:0x858992}),185],
  lantern:[new THREE.SphereGeometry(.5,10,8),glow,165],lit:[box,glow,570],tower:[box,glow,2500]};
 const illuminate=art(models,box,random);
 const props=new Map();
 function instance(k,x,z,m,tint){
  if(!props.has(k))props.set(k,new Map());
  const cells=props.get(k),id=Math.floor(x/160)*1000+Math.floor(z/160);
  if(!cells.has(id))cells.set(id,[]);
  cells.get(id).push({x,z,m,tint});
 }
 function add(k,x,y,z,yaw,w,h,d,tint,tilt=0){
  const m=new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tilt,yaw,0,'YXZ'));
  instance(k,x,z,m.scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z),tint);
 }
 function beam(k,a,b,w,color){
  const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b),center=p.clone().lerp(q,.5);
  const r=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),q.clone().sub(p).normalize());
  instance(k,center.x,center.z,new THREE.Matrix4().compose(center,r,new THREE.Vector3(w,p.distanceTo(q),w)),color);
 }
 const land=new THREE.MeshStandardMaterial({color:0x777786,emissive:0x181b2a});
 for(const x of [-1770,4590]){
  const block=new THREE.Mesh(new THREE.BoxGeometry(6000,5,6000),land);
  block.position.set(x,-2.64,-2160);block.receiveShadow=true;group.add(block);
 }
 const sea=new THREE.Mesh(new THREE.PlaneGeometry(16000,16000),new THREE.MeshStandardMaterial({color:0x244e6c,roughness:.18,emissive:0x0c2037}));
 sea.rotation.x=-Math.PI/2;sea.position.y=-4;group.add(sea);
 tokyoRoads(group,kit.scene.getObjectByName('asphalt').material.map,add);
 districts(add,random);
 const railway=landmarks(group,add,beam);
 // Gateway at the west end of Kabukicho, aligned with the approach.
 const gate=tokyo.edges.find(e=>e.line.name==='Kabukicho'&&e.x>-2290);
 const {x,z,ux,uz}=gate,yaw=Math.atan2(ux,uz);
 for(const n of [-1,1]){
  add('box',x-uz*n*5,3.25,z+ux*n*5,yaw,.46,6.5,.5,0x903036);
  add('lit',x-uz*n*5,5,z+ux*n*5,yaw,.49,4,.52,0xe81422);
 }
 add('gate',x,6.15,z,yaw,10.3,1.66,.39,0xffffff);
 crossings(add);
 const sets=[];
 for(const [key,cells] of props){
  const [g,m,range]=models[key];
  let count=0;for(const a of cells.values())count+=a.length;
  const mesh=new THREE.InstancedMesh(g,m,count);
  mesh.frustumCulled=false;mesh.name=key;mesh.receiveShadow=true;
  mesh.castShadow=key.startsWith('wall')||key==='box';
  mesh.setColorAt(0,new THREE.Color());mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);group.add(mesh);
  sets.push({cells,mesh,range});
 }
 scene.add(group);
 const last=new THREE.Vector3(Infinity,0,0),color=new THREE.Color();
 let scale=1;
 return {course:tokyo,quality(q){scale=q.lowCar ? .72 : q.shadows>=2048 ? 1.27 : 1;last.x=Infinity;},
  update(time,lamps,elapsed,camera){
   illuminate(lamps);glow.emissiveIntensity=.22+2.17*lamps;
   railway(time);
   const pos=camera.position;if(last.distanceToSquared(pos)<169)return;last.copy(pos);
   for(const {cells,mesh,range} of sets){
    const r=range*scale;let count=0;
    for(let i=Math.floor((pos.x-r)/160);i<=Math.floor((pos.x+r)/160);i++)
     for(let j=Math.floor((pos.z-r)/160);j<=Math.floor((pos.z+r)/160);j++)
      for(const p of cells.get(i*1000+j)||[]){
       if((pos.x-p.x)**2+(pos.z-p.z)**2>r*r)continue;
       mesh.setMatrixAt(count,p.m);mesh.setColorAt(count++,color.set(p.tint));
      }
    mesh.count=count;mesh.visible=count>0;
    if(count)for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
     a.clearUpdateRanges();a.addUpdateRange(0,count*a.itemSize);a.needsUpdate=true;
    }
   }
  }
 };
}
