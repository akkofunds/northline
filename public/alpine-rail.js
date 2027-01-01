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
 const material=new T.MeshStandardMaterial({map,roughness:.91});
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 spanPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nspanPoint=position;');
  shader.fragmentShader='varying vec3 spanPoint;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 p=spanPoint.xy;
   vec2 q=vec2(p.x,max(p.y-10.,0.));
   float r=length(q)-18.;
   float edge=1.-smoothstep(1.38,1.47,r);
   float radial=atan(q.y,q.x)*18.+min(0.,p.y-10.)*sign(p.x);
   float key=1.-smoothstep(.425,.5,abs(fract(radial*1.24)-.5));
   vec3 rim=vec3(.42,.362,.28)*(.56+.44*key)*(.61+.39*smoothstep(0.,.35,r));
   vec3 wall=texture2D(map,p*.104).rgb;
   wall*=.74+.38*texture2D(map,vec2(p.x*.18,p.y*.013)).r;
   wall*=1.-.45*smoothstep(28.7,31.,p.y);
   float reveal=smoothstep(2.93,3.,abs(spanPoint.z));
   diffuseColor.rgb*=mix(wall*.34,mix(wall,rim,edge),reveal);
  `);
 };
 return material;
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
  bridge.castShadow=bridge.receiveShadow=true;group.add(bridge);
  const steel=0x383d43;
  group.add(rack(metal,box=>{
   box(0,31.13,0,1452,.42,7.4,0xd0bfaa);
   box(0,30.51,0,1452,.77,6.72,0x7a6350);
   box(0,29.96,0,1452,.32,7.09,0xbbab91);
   for(let j=-16;j<16;j++){
    const x=j*44+22;
    box(x,-85,0,5.96,210,7.31,0x927e67);
    for(const y of [9.6,10.3,20.1])box(x,y,0,6.35,.46,7.86,0xc5af91);
    box(x,24.88,0,2.45,9.33,6.7,0x87735d);
    box(x,24.35,0,1.2,7.52,6.82,0x594b40);
   }
   for(let x=-724;x<725;x+=4.4)box(x,29.47,0,.56,.79,6.64,0xa79076);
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
