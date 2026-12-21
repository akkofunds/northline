import * as T from 'three';
import {RAILWAYS} from './grand-loop.js';
import {point} from './alpine-terrain.js';

// A masonry arch carries a separate electric railway above the pass.
function masonry(){
 const panel=document.createElement('canvas');panel.width=512;panel.height=512;
 const g=panel.getContext('2d');
 g.fillStyle='#5d5b51';g.fillRect(0,0,512,512);
 for(let j=0;j<24;j++)for(let i=-1;i<=12;i++){
  const v=128+Math.floor(45*(.5+.5*Math.sin(587*i+77*j)));
  g.fillStyle='rgb('+v+','+(v-6)+','+(v-15)+')';
  g.fillRect((i+(j%2)*.5)*512/12,j*512/24,41,20);
 }
 const map=new T.CanvasTexture(panel);
 map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(.12,.12);map.colorSpace=T.SRGBColorSpace;
 return new T.MeshStandardMaterial({map,roughness:.91});
}
function span(){
 const arch=new T.Shape();
 arch.moveTo(-22,-800);arch.lineTo(-18,-800);arch.lineTo(-18,10);
 arch.absarc(0,10,18,Math.PI,0,true);
 arch.lineTo(18,-800);arch.lineTo(22,-800);
 arch.lineTo(22,31);arch.lineTo(-22,31);arch.closePath();
 return new T.ExtrudeGeometry(arch,{depth:6,curveSegments:15,bevelEnabled:false}).translate(0,0,-3);
}
function rack(material,populate){
 const matrix=new T.Matrix4(),items=[];
 populate((x,y,z,w,h,d,c)=>{
  items.push([matrix.makeScale(w,h,d).setPosition(x,y,z).clone(),new T.Color(c)]);
 });
 const mesh=new T.InstancedMesh(new T.BoxGeometry(),material,items.length);
 items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
 return mesh;
}
export function railway(root){
 const stone=masonry(),arch=span(),metal=new T.MeshStandardMaterial({roughness:.42,metalness:.23});
 const viaducts=[];
 for(const s of RAILWAYS){
  const p=point(s),group=new T.Group();
  group.name='Alpine Railway';group.rotation.y=-p.h;group.position.set(p.x,p.y,p.z);
  const bridge=new T.InstancedMesh(arch,stone,33);
  for(let i=-16;i<=16;i++)bridge.setMatrixAt(i+16,new T.Matrix4().makeTranslation(44*i,0,0));
  bridge.castShadow=true;group.add(bridge);
  const steel=0x383d43;
  group.add(rack(metal,box=>{
   box(0,31.13,0,1452,.42,6.4,0x999892);
   for(const n of [-1,1]){
    box(0,31.58,n*.8,1452,.16,.22,steel);
    box(0,32.05,n*3,1452,.18,.17,steel);
   }
   for(let x=-725;x<726;x+=5)for(const n of [-1,1])box(x,31.7,n*3,.11,.94,.1,steel);
   for(let x=-725;x<726;x+=35){
    box(x,34.5,2.5,.24,7,.24,steel);
    box(x,37.8,.6,.13,.16,4,steel);
   }
   box(0,37.58,0,1452,.055,.09,steel);
  }));
  const train=rack(metal,box=>{
   for(let j=-3;j<=3;j++){
    const x=j*17.4;
    box(x,33.63,0,16.97,2.98,3.08,0xd71d15);
    box(x,35.25,0,16.96,.36,3.14,0xf8f5ec);
    box(x,33.97,0,17.05,1.11,3.12,0x16303e);
    box(x,32.96,0,17.03,.22,3.14,0xf8eee5);
    box(x,31.97,0,16.8,.54,2.47,steel);
    for(let k=-3;k<=3;k++)box(x+k*2.32,34,0,.17,1.32,3.16,0xbfcad0);
    for(const n of [-1,1]){
     box(x+7.42*n,33.54,0,1.45,2.61,3.19,0xf7ece3);
     box(x+7.42*n,34,0,.99,1.05,3.21,0x19232b);
    }
   }
  });
  train.name='Glacier local';group.add(train);root.add(group);
  viaducts.push({group,train,s});
 }
 return (camera,time)=>{
  for(const {group,train,s} of viaducts){
   group.visible=group.position.distanceToSquared(camera.position)<2200**2;
   if(group.visible)train.position.x=577*Math.sin(.035*time+s*.00071);
  }
 };
}
