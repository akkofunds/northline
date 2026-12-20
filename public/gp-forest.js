import * as T from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {assetURL} from './load-screen.js';
import {gpTurns,forestPass,TUNNEL_IN,TUNNEL_OUT} from './gp-path.js';
import {gp} from './course.js';

// The packed oak contains a second, low-detail mesh for the forest canopy.
// Only rebuild the visible sets as the car crosses the next 10 m of track.
export async function forest(root){
 // Partition by world position once. A tight bend can show two different
 // parts of the circuit at once, so distance along the centreline isn't enough.
 const loader=new GLTFLoader(),cells=new Map(),meshes=new Map();
 const tile=128;
 const key=(ix,iz)=>ix+iz*1024;
 await Promise.all(['oak','maple','bush'].map(async name=>{
  const file=await loader.loadAsync(assetURL('./assets/city/'+name+'.glb'));
  for(const node of file.scene.children){
   const kind=node.userData.name||node.name,list=[];
   node.traverse(o=>{
    if(!o.isMesh)return;
    // The maple was packed for a night scene with a bright emissive leaf
    // texture. Light it from the circuit sky so the edges don't glow.
    const leaf=!!o.material.alphaTest;
    const m=new T.MeshLambertMaterial({map:o.material.map,side:T.DoubleSide,alphaTest:leaf?.54:0,alphaToCoverage:leaf});
    if(leaf&&m.map)m.map.anisotropy=2;
    const mesh=new T.InstancedMesh(o.geometry,m,kind==='grove'?1200:360);
    mesh.castShadow=kind!=='grove';mesh.name='Kaze '+kind;mesh.frustumCulled=false;mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if(leaf)mesh.setColorAt(0,new T.Color());
    root.add(mesh);list.push({mesh,leaf});
   });
   meshes.set(kind,list);
  }
 }));
 let seed=91277;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const summer=[0x87a75c,0x99b46a,0x63855a,0x7ba460],autumn=[0xff8a39,0xff5322,0xffbf4e,0xee4123];
 function plant(p,offset,h,kind,fall){
  const x=p.x-offset*p.uz,z=p.z+offset*p.ux,d=Math.abs(offset);
  if(d>26&&gp.near(x,z)<13)return;
  const surface=p.y+p.bank*offset-3.5*Math.max(0,d-20)/23;
  const y=Math.max(d<43?surface:-Infinity,-3);
  const bush=kind==='bush',width=h*(.88+random()*.4);
  const matrix=new T.Matrix4().makeRotationY(random()*Math.PI*2)
   .scale(new T.Vector3(width,h,width)).setPosition(x,y-(bush?.22:.55),z);
  const palette=fall?autumn:summer;
  const color=new T.Color(palette[Math.floor(random()*palette.length)]).multiplyScalar(.86+random()*.4);
  const cell=key(Math.floor(x/tile),Math.floor(z/tile));
  if(!cells.has(cell))cells.set(cell,[]);
  cells.get(cell).push({x,z,matrix,kind,color});
 }
 for(let s=0;s<gp.length;s+=5+random()*4){
  if(s<370||s>gp.length-230||s>TUNNEL_IN-12&&s<TUNNEL_OUT+12)continue;
  const p=gp.section(s),ridge=s>5530&&s<11110;
  for(const side of [-1,1]){
   if(forestPass(s)){
    // Leave clear sightlines to brake markers and occasional gaps for rock faces.
    const marker=gpTurns.some(t=>Math.sign(t.angle)===-side&&Math.abs(t.angle)>=1.08&&t.entry-s>42&&t.entry-s<170);
    if(!marker&&Math.sin(.013*s)*side<.72)plant(p,side*(19+random()*1.7),1.56+random()*.73,'oak',false);
    plant(p,side*(28+random()*7),2.25+random()*.83,'grove',false);
    plant(p,side*(42+random()*18),2.5+random(),'grove',false);
    for(let j=0;j<3;j++)plant(gp.section(s+2.1*j),side*(16.4+random()*1.8),marker?.72:1.18+random()*1.25,'bush',false);
    continue;
   }
   const view=side>0&&s>7360&&s<8120;
   if(!view){
    const fall=ridge&&random()<.72||random()<.18;
    if(random()<.85)plant(p,side*(23+random()*12),1.05+random()*.77,fall?'maple':'oak',fall);
    plant(p,side*(40+random()*40),1.3+random()*1.1,'grove',ridge&&random()<.34);
   }
   if(random()<.64)for(let k=0;k<3;k++)plant(gp.section(s+k*1.65),side*(16+random()*3.6),1.04+random()*1.08,'bush',false);
  }
 }
 let cx=Infinity,cz=Infinity,low;
 function add(tree,kind){
  for(const {mesh,leaf} of meshes.get(kind)){
   if(mesh.count===mesh.instanceMatrix.count)continue;
   mesh.setMatrixAt(mesh.count,tree.matrix);
   if(leaf)mesh.setColorAt(mesh.count,tree.color);
   mesh.count++;
  }
 }
 return (camera,lightweight)=>{
  const {x,z}=camera.position;
  if(low===lightweight&&(cx-x)**2+(cz-z)**2<100)return;
  cx=x;cz=z;low=lightweight;
  for(const list of meshes.values())for(const {mesh} of list)mesh.count=0;
  const close=low?73:145,far=low?230:430,bush=low?65:124;
  const endX=Math.floor((x+far)/tile),endZ=Math.floor((z+far)/tile);
  for(let iz=Math.floor((z-far)/tile);iz<=endZ;iz++){
   for(let ix=Math.floor((x-far)/tile);ix<=endX;ix++){
    const cell=cells.get(key(ix,iz));
    if(!cell)continue;
    for(const t of cell){
     const d=(t.x-x)**2+(t.z-z)**2;
     if(t.kind==='bush'){
      if(d<bush*bush)add(t,t.kind);
     }else if(d<far*far)add(t,d<close*close?t.kind:'grove');
    }
   }
  }
  for(const list of meshes.values())for(const {mesh} of list){
   mesh.instanceMatrix.needsUpdate=true;
   if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
 };
}
