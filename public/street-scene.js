import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {SEGMENTS,FUEL,streetDistance} from './streets.js';
import {GATES} from './track.js';
import {waterField,roadClearance,PARK} from './terrain.js';
import {buildRidge,mountains} from './ridge.js';
import {planBlocks} from './blocks.js';
import {streetKit,detailRange,flatPaint,signalLenses} from './street-kit.js';
import {pavement} from './pavement.js';
import {buildingMesh,buildingMaterial} from './city.js';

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
function woods(add,ground){
 let seed=81;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(const e of SEGMENTS){
  if(e.half!==4.65)continue;
  for(let i=0;i<e.l/3;i++){
   const t=random(),side=(24+random()*150)*(i%2?1:-1)/e.l;
   const x=e.x+e.dx*t+e.dz*side,z=e.z+e.dz*t-e.dx*side;
   if(streetDistance(x,z)<6||waterField(x,z)>-3||roadClearance(x,z,24)<21)continue;
   const scale=1.1+random()*1.05;
   add('grove',x,z,t*6,scale,ground(x,z)-.38,scale*(.86+random()*.42));
  }
 }
 // Group trees into glades with open grass between the paths.
 for(let i=0;i<155;i++){
  const angle=random()*2*Math.PI,r=515*Math.sqrt(random());
  const x=PARK.x+r*Math.cos(angle),z=PARK.z+r*Math.sin(angle);
  for(let j=0;j<13;j++){
   const a=x+(random()-.5)*67,b=z+(random()-.5)*67;
   if(waterField(a,b)>-3||streetDistance(a,b)<7||roadClearance(a,b,28)<23)continue;
   const scale=.98+random()*.84;
   if(j%3===0){
    for(const part of ['trunk','leaves'])add(part,a,b,j,scale,-.16);
   }else add('grove',a,b,j,scale,-.25);
  }
 }
}

// Load once per asset. Instances are packed by distance, never one draw
// call per tree, traffic light or storefront. The same placement seed is
// used on every client, independent of the room and traffic seed.
export function buildStreets(scene,towers){
 const group=new THREE.Group();group.name='City streets';scene.add(group);
 const useTexture=pavement(group),phase={value:0};directions(group);
 const ground=buildRidge(group);
 const props=new Map(),sets=[],glows=[];
 const add=(key,x,z,yaw=0,scale=1,y=0,vertical=scale,depth=scale)=>{
  if(!props.has(key))props.set(key,[]);
  const matrix=new THREE.Matrix4().makeRotationY(yaw).scale(new THREE.Vector3(scale,vertical,depth)).setPosition(x,y,z);
  props.get(key).push({x,z,matrix});
 };
 for(const [x,z,yaw] of FUEL)add('fuel',x,z,yaw);
 const lots=planBlocks(towers);
 const proxyRanges={metro:{value:0},other:{value:0}};
 // Keep distant silhouettes in place while detailed facades stream in.
 for(const [key,range] of Object.entries(proxyRanges)){
  const boxes=lots.filter(l=>l.name!=='court'&&l.name.startsWith('metro')===(key==='metro')).map(l=>({
   x:l.x,z:l.z,rot:l.yaw,w:2*l.w,d:2*l.d,h:l.height*.955,seed:l.seed,lit:.29,tint:l.seed,
   style:l.height>45?1:l.seed>.5?2:3
  }));
  const mesh=buildingMesh(boxes,buildingMaterial(range));mesh.name='Distant blocks';group.add(mesh);
 }
 for(const b of lots)add(b.name,b.x,b.z,b.yaw,b.scale,-.04,b.sy);
 streetKit(add,ground);
 woods(add,ground);
 const loader=new GLTFLoader(),assets=['streetkit','metropolis','midrise','blocks','fuel','mountain','oak','maple','bush'];
 const ready=Promise.all(assets.map(async key=>{
  const gltf=await loader.loadAsync('./assets/city/'+key+'.glb');
  for(const node of gltf.scene.children){
   const name=node.userData.name||node.name,list=props.get(name);
   if(name==='mountain'){
    node.traverse(o=>{if(o.isMesh)mountains(group,o.geometry,o.material);});
    continue;
   }
   if(key==='streetkit'&&node.isMesh)useTexture(name,node.material.map);
   if(!list?.length)continue;
   const meshes=[];
   node.traverse(o=>{
    if(!o.isMesh)return;
    const m=o.material;
    if(key==='streetkit'){
     if(m.name==='Material.017')signalLenses(m,phase);
     if(m.name==='Emission')glows.push(m);
     if(flatPaint.has(name)){
      m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-1;
      if(m.map)m.map.anisotropy=4;
      if(m.name.startsWith('roadmarkings')){
       m.emissiveMap=m.map;m.emissive.set(0x737373);glows.push(m);
      }
     }
    }else if(m.emissiveMap||/glow/i.test(m.name))glows.push(m);
    else if(m.name==='Light'){m.emissive.set(0xffe3b6);glows.push(m);}
    else if(m.map&&m.emissive&&!['oak','maple','grove','bush'].includes(name)){
     m.emissiveMap=m.map;m.emissive.set(0x423d39);glows.push(m);
    }
    if(['oak','maple','bush','grove'].includes(name)){
     m.side=THREE.DoubleSide;
     if(m.alphaTest){
      m.alphaTest=.52;
      m.color.set(0xa2af82);
      if(m.map)m.map.anisotropy=4;
     }
    }
    const mesh=new THREE.InstancedMesh(o.geometry,m,list.length);
    mesh.name=name;mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow=!flatPaint.has(name)&&!['bush','grove'].includes(name);group.add(mesh);meshes.push(mesh);
   });
   const range=detailRange[name]||{grove:460,fuel:600,oak:165,maple:160,bush:105}[name]||(name.startsWith('metro')?310:510);
   const cells=new Map();
   for(const item of list){
    const key=Math.floor(item.x/200)*1000+Math.floor(item.z/200);
    if(!cells.has(key))cells.set(key,[]);
    cells.get(key).push(item);
   }
   sets.push({list,range,meshes,cells});
  }
 })).then(()=>{loaded=true;last.x=Infinity;}).catch(err=>console.error('Street scenery',err));
 const last=new THREE.Vector3(Infinity,0,0);
 let factor=1,lastSize=0,loaded=false;
 return {ready,group,sets,lots,
  quality(q){factor=q.lowCar ? .66:q.shadows>=2048?1.32:1;last.x=Infinity;},
  update(camera,night,cityTime){
   phase.value=cityTime%32;
   for(const m of glows)m.emissiveIntensity=.1+night*2.1;
   const p=camera.position;
   if(last.distanceToSquared(p)<64&&lastSize===sets.length)return;
   last.copy(p);lastSize=sets.length;
   if(loaded){
    proxyRanges.metro.value=310*factor-9;
    proxyRanges.other.value=510*factor-9;
   }
   for(const {cells,range,meshes} of sets){
    let n=0;const r=range*factor;
    for(let i=Math.floor((p.x-r)/200);i<=Math.floor((p.x+r)/200);i++)
    for(let j=Math.floor((p.z-r)/200);j<=Math.floor((p.z+r)/200);j++)
    for(const item of cells.get(i*1000+j)||[]){
     if((item.x-p.x)**2+(item.z-p.z)**2>r*r)continue;
     for(const mesh of meshes)mesh.setMatrixAt(n,item.matrix);
     n++;
    }
    for(const mesh of meshes){
     mesh.count=n;mesh.visible=n>0;
     if(!n)continue;
     mesh.instanceMatrix.clearUpdateRanges();
     mesh.instanceMatrix.addUpdateRange(0,n*16);
     mesh.instanceMatrix.needsUpdate=true;
    }
   }
  }
 };
}
