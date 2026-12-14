import * as THREE from 'three';
import {tokyo,elevation,river,water} from './tokyo-layout.js';

// The skyline stays visible at a distance. Street props are instanced
// separately in tokyo.js so all their geometry can be culled in cells.
export function landmarks(group,add,beam){
 const orange=0xff4914,white=0xffead8;
 const tower=[ [0,46],[22,33],[47,23],[82,15],[111,10],[135,8],[157,6],[176,4.1],[196,2.1],[222,.7] ];
 for(let i=1;i<tower.length;i++){
  const [y,r]=tower[i-1],[h,w]=tower[i];
  const color=i===6||i===8?white:orange;
  for(const a of [-1,1])for(const b of [-1,1]){
   const base=[r*a,y,-553+r*b],tip=[w*a,h,-553+w*b];
   beam('tower',base,tip,i<6?2:1,color);
   for(const j of [0,2]){
    const end=tip.slice();end[j]-=2*w*(j?b:a);
    beam('tower',base,end,.61,color);
    if(j===0)beam('tower',tip,end,.84,color);
   }
  }
  if(i===4||i===7){
   add('tower',0,h,-553,0,w*3,8,w*3,white);
   add('box',0,h,-553,0,w*3.08,4,w*3.08,0x4f3e3b);
  }
 }
 // Suspension crossing: deck clearance is sampled from the bridge.
 for(const e of tokyo.edges){
  const {x,z,ux,uz,along,l,line}=e;
  if(!river(x)||line.half<6||along%8>l)continue;
  const yaw=Math.atan2(ux,uz),level=elevation(x,z);
  for(const side of [-1,1]){
   const a=x-side*uz*8.9,b=z+side*ux*8.9;
   const cable=level+4+31*Math.pow(Math.cos((x-1410)*Math.PI/215+Math.PI/2),2);
   add('box',a,(cable+level)/2,b,yaw,.12,cable-level,.12,0xc8dbff);
   add('lit',a,cable,b,yaw,.26,.26,.26,0xbef1ff);
   if(Math.abs(Math.abs(x-1410)-107)<4){
    add('box',a,20,b,yaw,1.9,62,2,0xc6cbde);
    add('lit',a-uz*side,30,b+ux*side,yaw,.13,41,1.35,0x99d8ff);
    if(side>0)add('box',x,47,z,yaw,18,3,2,0xbad4ee);
   }
  }
 }
 // Station railway. Keep piers and signals outside the drivable strip.
 for(let x=-800;x<820;x+=20){
  const z=26+.15*x,angle=-Math.atan(.15);
  add('box',x,7.3,z,angle,20.32,1.44,7.8,0x757e8a);
  for(const n of [-1,1]){
   add('box',x,8.43,z+n*3.86,angle,20.32,1.17,.24,0x596773);
   add('lit',x,7.91,z+n*4,angle,20.32,.11,.12,0xf7dcb0);
  }
  if(tokyo.near(x,z)>7)add('box',x,3.33,z,angle,2,6.7,4,0x9b999a);
 }
 const train=new THREE.Group();group.add(train);train.rotation.y=-Math.atan(.15);
 const box=new THREE.BoxGeometry();
 function coach(x,y,z,w,h,d,m){
  const o=new THREE.Mesh(box,m);o.scale.set(w,h,d);o.position.set(x,y,z);train.add(o);
 }
 const metal=new THREE.MeshStandardMaterial({color:0xe6ebf3,emissive:0x24324f});
 const light=new THREE.MeshBasicMaterial({color:0xfff1c6});
 const stripe=new THREE.MeshBasicMaterial({color:0x77cb48});
 for(let i=0;i<7;i++){
  const x=i*17;
  coach(x,10.04,0,16.75,3.38,3.2,metal);
  coach(x,9.55,0,16.76,.43,3.25,stripe);
  for(let j=-4;j<=4;j++)coach(x+j*1.74,10.56,0,1.42,1.15,3.25,light);
 }
 return time=>{
  const x=820-(time*22)%1780;
  train.position.set(x,0,26+x*.15);
 };
}

// Crosswalks, stop lines and Japanese horizontal signal heads mark the
// approaches, including the diagonal crossing in front of the station.
export function crossings(add){
 const hit={},last=new Map();
 for(const e of tokyo.edges){
  const {x,z,line,ux,uz,along}=e;
  if(water(x,z)||line.half<4||tokyo.near(x,z,hit,line)>1.8)continue;
  if(Math.abs(ux*hit.edge.ux+uz*hit.edge.uz)>.92)continue;
  if(along-(last.get(line)||-100)<40)continue;
  last.set(line,along);
  const w=line.half,yaw=Math.atan2(ux,uz),y=elevation(x,z);
  const left=hit.edge.line.half+6;
  for(const n of [-1,1]){
   if(along+n*left<0||along+n*left>line.length)continue;
   const a=x+ux*left*n,b=z+uz*left*n;
   if(tokyo.near(a,b,{},line)<2)continue;
   for(let p=-w+1;p<w-.51;p+=.98)
    add('paint',a-uz*p,y+.047,b+ux*p,yaw,.55,.018,3.4,0xecf0eb);
   add('paint',a+ux*n*3-uz*w*.48*n,y+.049,b+uz*n*3+ux*w*.48*n,yaw,w*.88,.01,.34,0xecf0eb);
   const px=a-uz*n*(w+.28),pz=b+ux*n*(w+.28);
   add('box',px,y+3,pz,yaw,.19,6,.19,0x717584);
   add('box',px+uz*n*1.7,y+5.84,pz-ux*n*1.7,yaw,3.6,.16,.18,0x697483);
   const q=px+uz*n*3.33,r=pz-ux*n*3.33;
   add('box',q,y+5.61,r,yaw,1.53,.52,.25,0x232a37);
   for(const j of [-1,0,1]){
    const color=j===-1?(w>6?0x18ffb4:0xfa3327):0x3a3b41;
    add(j===-1?'lit':'box',q+uz*j*.49,y+5.61,r-ux*j*.49,yaw,.31,.31,.29,color);
   }
  }
 }
 for(const sign of [-1,1])for(let p=-11;p<12;p++)
  add('paint',p*.71,.063,236+p*.71*sign,sign*Math.PI/4,.49,.018,2.9,0xf4f7f2);
 add('box',-8.6,3.7,180,0,.21,7.4,.21,0x6a7787);
 add('box',-5,7.1,180,0,7.4,.17,.2,0x8295a8);
 add('guide',-4.25,6.78,180,0,6.4,2.4,.18,0xffffff);
}
