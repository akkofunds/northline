import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {SEGMENTS,CROSSINGS,FUEL,streetDistance} from './streets.js';
import {GATES} from './track.js';
import {waterField,roadClearance} from './terrain.js';
import {nightUniforms} from './night-materials.js';

const countryRoads=new Set(['North Ridge','Lookout','Lakeside','Ridge Road','East Bay']);

// Pavement belongs to the same world as the viaducts. Road paint stops at
// junctions and the open ends of the slip roads. Batch into neighbourhoods.
function pavement(group){
 const chunks=new Map(),rails=[],lamps=[],vegetation=[],frontages=[];
 const road=new THREE.MeshStandardMaterial({color:0x383b40,roughness:.89});
 road.onBeforeCompile=shader=>{
  shader.uniforms.grain=nightUniforms.noiseMap;shader.uniforms.lit=nightUniforms.lamps;
  shader.vertexShader='varying vec3 pStreet;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npStreet = position;');
  shader.fragmentShader='varying vec3 pStreet; uniform sampler2D grain; uniform float lit;\n'+shader.fragmentShader
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec2 st=pStreet.xz;
    vec2 dirt=texture2D(grain,st*.007).rg;
    diffuseColor.rgb*=.55+.6*texture2D(grain,st*.15).r+.34*dirt.x;
    float pool=pow(.5+.5*cos((st.x+st.y)*.157),2.);
    totalEmissiveRadiance+=lit*vec3(.17,.125,.079)*(.22+.78*pool)*(.6+dirt.y*.4);`);
 };
 const materials={road,walk:new THREE.MeshStandardMaterial({color:0x96938a}),white:new THREE.MeshBasicMaterial({color:0xd9d6c8}),gold:new THREE.MeshBasicMaterial({color:0xe5ad46})};
 function quad(key,x,z,ux,uz,half,length,y,mouth=null){
  const id=Math.floor(x/460)*100+Math.floor(z/460);
  if(!chunks.has(id))chunks.set(id,{road:[],walk:[],white:[],gold:[]});
  const a=chunks.get(id)[key],dx=ux*length/2,dz=uz*length/2,rx=-uz*half,rz=ux*half;
  for(const [u,v] of [[-1,-1],[-1,1],[1,1],[-1,-1],[1,1],[1,-1]]){
   if(mouth&&u<0)a.push(x-dx+mouth.x-v*uz*mouth.half,y,z-dz+mouth.z+v*ux*mouth.half);
   else a.push(x+u*dx+v*rx,y,z+u*dz+v*rz);
  }
 }
 const edgePoint=(x,z,ux,uz,d,r)=>[x+ux*d-uz*r,z+uz*d+ux*r];
 let id=0;
 for(const e of SEGMENTS){
  const {x,z,l,half,dx,dz}=e,ux=dx/l,uz=dz/l,lot=half>15;
  const line=(mat,d,r,w,len,y)=>quad(mat,...edgePoint(x,z,ux,uz,d,r),ux,uz,w/2,len,y);
  const rural=countryRoads.has(e.road.name);
  if(e.mouth){
   const m=e.mouth,mid=edgePoint(x,z,ux,uz,l/2,0),side=e.road.gate.on?-1:1;
   quad('walk',...mid,ux,uz,half+3,l,-.085,{...m,half:m.half+1});
   quad('road',...mid,ux,uz,half,l,0,m);
   line('gold',l/2,-1.85*side,.155,l,.015);
   line('white',l/2,1.85*side,.155,l,.015);
  }else{
   line('walk',l/2,0,2*half+(rural?1.4:6),l+2*half,-.085);
   line('road',l/2,0,2*half,l+2*half,0);
  }
  if(lot&&e.road.name!=='Runway')continue;
  const n=Math.ceil(l/5),step=l/n;
  for(let j=0;!e.mouth&&j<n;j++){
   const d=step*(j+.5),[cx,cz]=edgePoint(x,z,ux,uz,d,0);
   if(streetDistance(cx,cz,undefined,e.road)<2)continue;
   if(e.road.gate){
    const side=e.road.gate.on?-1:1;
    line('gold',d,-1.85*side,.155,step,.015);
    line('white',d,1.85*side,.155,step,.015);
    continue;
   }
   if(lot){if(j%4===0)line('white',d,0,.85,9,.012);continue;}
   for(const side of [-1,1]){
    line('gold',d,side*.17,.135,step+.01,.01);
    line('white',d,side*(half-.64),.2,step+.01,.015);
    if(!rural&&half>=9&&j%2===0)line('white',d,side*half*.49,.15,step*.78,.014);
   }
  }
  const count=Math.max(1,Math.round(l/22));
  for(let j=0;j<count;j++){
   const d=(j+.5)*l/count,point=edgePoint(x,z,ux,uz,d,0);
   if(streetDistance(...point,undefined,e.road)<half+4)continue;
   const wet=waterField(...point)>-half-2;
   for(const side of [-1,1]){
    const [a,b]=edgePoint(x,z,ux,uz,d,side*(half+1));
    if(wet){rails.push([a,b,Math.atan2(ux,uz),l/count+.2]);continue;}
    if(d<14&&l>35||roadClearance(a,b,22)<18)continue;
    if(!rural&&j%2===0&&l>35)lamps.push([a,b,Math.atan2(ux,uz)+(side===1?Math.PI/2:-Math.PI/2)]);
    const tree=edgePoint(x,z,ux,uz,d,side*(half+(rural?5+(id%9):3.8)));
    if(streetDistance(...tree)>2&&waterField(...tree)<-3)vegetation.push([...tree,id++]);
    if(l>80&&!rural&&half>=9&&j%2&&d>24&&d<l-24){
     const loc=edgePoint(x,z,ux,uz,d,side*(half+16));
     if(streetDistance(...loc)>13&&roadClearance(...loc,34)>31&&waterField(...loc)<-17)frontages.push([...loc,Math.atan2(ux,uz)+(side===1?Math.PI/2:-Math.PI/2),id]);
    }
   }
  }
 }
 // The meet has marked bays facing the boulevard and two clear aisles.
 for(let j=0;j<=22;j++)quad('white',-4236+j*6,-1522,0,1,.075,6,.02);
 for(const {x,z,w,d} of CROSSINGS){
  for(const side of [-1,1]){
   for(let k=-d+1;k<d;k+=1.35)quad('white',x+side*(w+3.1),z+k,0,1,1.45,.62,.023);
   for(let k=-w+1;k<w;k+=1.35)quad('white',x+k,z+side*(d+3.1),1,0,1.45,.62,.023);
  }
 }
 for(const chunk of chunks.values())for(const [key,p] of Object.entries(chunk)){
  if(!p.length)continue;
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,materials[key]);mesh.receiveShadow=true;group.add(mesh);
 }
 const rail=new THREE.InstancedMesh(new THREE.BoxGeometry(.44,.94,1),new THREE.MeshStandardMaterial({color:0x92949a}),rails.length);
 const m=new THREE.Matrix4(),v=new THREE.Vector3();
 rails.forEach(([x,z,angle,length],i)=>rail.setMatrixAt(i,m.makeRotationY(angle).scale(v.set(1,1,length)).setPosition(x,.44,z)));
 group.add(rail);
 return {vegetation,frontages,lamps};
}

// Direction boards face approaching drivers above the slip roads.
function directions(group){
 const metal=new THREE.MeshStandardMaterial({color:0x6d7377});
 function sign(x,z,h,title,sub,green=true,span=7.6){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=220;
  const ctx=canvas.getContext('2d');ctx.fillStyle=green?'#085448':'#23334a';ctx.fillRect(0,0,768,220);
  ctx.fillStyle=ctx.strokeStyle='#fff';ctx.lineWidth=7;ctx.strokeRect(9,9,750,202);
  ctx.textAlign='center';ctx.font='bold 88px Arial';ctx.fillText(title,384,107,695);
  ctx.font='bold 52px Arial';ctx.fillText(sub,384,177,710);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  const face=new THREE.Mesh(new THREE.PlaneGeometry(8,2.3),new THREE.MeshBasicMaterial({map:tex}));
  const gantry=new THREE.Group();gantry.position.set(x,0,z);gantry.rotation.y=-h;face.position.y=6.9;gantry.add(face);
  for(const side of [-1,1]){
   const pole=new THREE.Mesh(new THREE.CylinderGeometry(.105,.14,7.1,6),metal);
   pole.position.set(side*span,3.55,0);gantry.add(pole);
  }
  const arm=new THREE.Mesh(new THREE.BoxGeometry(span*2+.2,.27,.28),metal);
  arm.position.set(0,6.86,-.22);gantry.add(arm);group.add(gantry);
 }
 for(const g of GATES){
  if(g.on){
   const d=25;sign(g.x-g.sin*d,g.z+g.cos*d,g.h,'NO HESI ↑',g.r.key==='port'||g.r.key==='airport'?'BAYSHORE LINE':'SKYLINE');
  }else sign(g.x+g.sin*27,g.z-g.cos*27,g.h,'CITY ↑',g.r.name.toUpperCase(),false);
 }
 sign(-4040,-1594,Math.PI/2,'NO HESI ↑','← RIDGE     CITY →',true,13.5);
}


// A cheaper version of the oak fills in behind the roadside maples.
// Use the street segments as a seed so forests stay close to playable roads.
function woods(add){
 let seed=81;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(const e of SEGMENTS){
  if(!countryRoads.has(e.road.name))continue;
  for(let i=0;i<e.l/3;i++){
   const t=random(),side=(24+random()*150)*(i%2?1:-1)/e.l;
   const x=e.x+e.dx*t+e.dz*side,z=e.z+e.dz*t-e.dx*side;
   if(streetDistance(x,z)<6||waterField(x,z)>-3||roadClearance(x,z,24)<21)continue;
   const scale=1.1+random()*1.05;
   add('grove',x,z,t*6,scale,-.17,scale*(.86+random()*.42));
  }
 }
}

// Load once per asset. Instances are packed by distance, never one draw
// call per tree, traffic light or storefront. The same placement seed is
// used on every client, independent of the room and traffic seed.
export function buildStreets(scene){
 const group=new THREE.Group();group.name='City streets';scene.add(group);
 const {vegetation,frontages,lamps}=pavement(group);directions(group);
 const props=new Map(),sets=[],glows=[];
 const add=(key,x,z,yaw=0,scale=1,y=0,vertical=scale)=>{
  if(!props.has(key))props.set(key,[]);
  const matrix=new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(scale,vertical,scale)).setPosition(x,y,z);
  props.get(key).push({x,z,matrix});
 };
 for(const [x,z,yaw] of FUEL)add('fuel',x,z,yaw);
 for(const [x,z,yaw] of lamps)add('lamp',x,z,yaw,.8);
 const shops=['corner','flats','shops','cinema','laundry','flats','cinema'];
 for(const [x,z,yaw,i] of frontages)add(shops[(i*13)%shops.length],x,z,yaw,1.12,0,1.1+i%4*.09);
 for(const [x,z,i] of vegetation){
  add(i%4?'oak':'maple',x,z,i,.82+(i%8)*.06,-.14);
  if(i%3===0)add('bush',x+1.2,z+.86,i,.95);
 }
 for(const {x,z,w,d} of CROSSINGS){
  if(roadClearance(x,z,30)<26)continue;
  for(const side of [-1,1])add('signals',x,z+side*(d+1.7),side===1?0:Math.PI,(w+1.4)/6.15,0,.94);
 }
 // The mountain mesh is a square of terrain. Sink its apron into the
 // ground, well beyond the streets, and vary the silhouette along the ridge.
 for(const [x,z,r] of [[-8150,-3560,1090],[-7100,-6090,1240],[-4830,-6870,1180],[-2580,-6150,820],[-690,-6590,940],[1630,-7070,1220],[4210,-6670,1080],[5500,-4750,940],[6850,-3330,1150],[8340,-3540,1120]]){
  add('mountain',x,z,0,r,-60,r*1.8);
 }
 woods(add);
 const loader=new GLTFLoader(),assets=['blocks','fuel','mountain','oak','maple','bush','signals'];
 const ready=Promise.all(assets.map(async key=>{
  const gltf=await loader.loadAsync('./assets/city/'+key+'.glb');
  for(const node of gltf.scene.children){
   const name=node.userData.name||node.name,list=props.get(name);
   if(!list?.length)continue;
   const meshes=[];
   node.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material;
    if(m.emissiveMap||/glow/i.test(m.name))glows.push(m);
    else if(m.name==='Light'){m.emissive.set(0xffe3b6);glows.push(m);}
    else if(m.map&&m.emissive&&['corner','flats','cinema','laundry','shops','fuel','lamp'].includes(name)){
     m.emissiveMap=m.map;m.emissive.set(0x423d39);glows.push(m);
    }
    if(['oak','maple','bush','grove'].includes(name))m.side=THREE.DoubleSide;
    const mesh=new THREE.InstancedMesh(o.geometry,m,list.length);
    mesh.name=name;mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
    mesh.castShadow=!['mountain','bush','grove'].includes(name);group.add(mesh);meshes.push(mesh);
   });
   const range={mountain:6000,grove:515,fuel:650,signals:410,lamp:390,oak:245,maple:220,bush:115}[name]||650;
   sets.push({list,range,meshes});
  }
 })).catch(err=>console.error('Street scenery',err));
 const last=new THREE.Vector3(Infinity,0,0);
 let factor=1,lastSize=0;
 return {ready,group,sets,
  quality(q){factor=q.lowCar?.66:q.shadows>=2048?1.32:1;last.x=Infinity;},
  update(camera,night){
   for(const m of glows)m.emissiveIntensity=.1+night*2.1;
   const p=camera.position;
   if(last.distanceToSquared(p)<64&&lastSize===sets.length)return;
   last.copy(p);lastSize=sets.length;
   for(const {list,range,meshes} of sets){
    let n=0;const r=range>1000?range:range*factor;
    for(const item of list){
     if((item.x-p.x)**2+(item.z-p.z)**2>r*r)continue;
     for(const mesh of meshes)mesh.setMatrixAt(n,item.matrix);
     n++;
    }
    for(const mesh of meshes){mesh.count=n;mesh.visible=n>0;mesh.instanceMatrix.needsUpdate=true;}
   }
  }
 };
}
