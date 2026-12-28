import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readModel,modelGeometry} from './model-fixture.mjs';
import {gp} from '../public/course.js';
import {GRAND,frame,EDGE} from '../public/track.js';
import {GP_WALL} from '../public/gp-path.js';
import * as T from '../public/assets/three.module.js';

register('./three-hooks.mjs',import.meta.url);
const {outcropField}=await import('../public/landscape.js');
const {sunThroughClouds}=await import('../public/sunlight.js');
const url=new URL('../public/assets/landscape.glb',import.meta.url);
const kit=Object.fromEntries(modelGeometry(url).children.map(p=>[p.name,p.children[0].geometry]));

const kits={
 landscape:['Glazing','Gondola','Sheaves','Tyres','RoofTruss','Gneiss0','Gneiss1','Gneiss2','Gneiss3'],
 forest:['FirWood','FirLeaves','SilverWood','SilverLeaves','OakWood','OakLeaves','AshWood','AshLeaves']
};
for(const [file,names] of Object.entries(kits))test('packed '+file+' retains Blender details and vertex shading',async()=>{
 const meshes=async folder=>{
  const doc=await readModel(new URL('../'+folder+'/'+file+'.glb',import.meta.url));
  return new Map(doc.getRoot().listMeshes().map(m=>[m.getName(),m.listPrimitives()[0]]));
 };
 const raw=await meshes('models'),packed=await meshes('public/assets');
 for(const name of names){
  const p=packed.get(name);
  assert(p?.getAttribute('COLOR_0'),name);
  assert(p.getAttribute('NORMAL'),name);
  assert.equal(p.getAttribute('POSITION').getCount(),raw.get(name).getAttribute('POSITION').getCount(),name);
  assert.equal(p.getIndices().getCount(),raw.get(name).getIndices().getCount(),name);
  if(file==='forest')assert(p.getAttribute('TEXCOORD_0'),name);
 }
});

for(const course of [null,gp])test((course?'Kaze':'Alpenpass')+' rock faces clear the rail on both presets',()=>{
 const length=(course||GRAND).length;
 const root=new T.Group(),refresh=outcropField(root,kit,course);
 const key=(x,z)=>Math.floor(x/24)*10000+Math.floor(z/24);
 const bins=new Map();
 for(let s=0;s<length;s+=2){
  const p=course?gp.section(s):frame(GRAND.start+s);
  const k=key(p.x,p.z);
  if(!bins.has(k))bins.set(k,[]);
  bins.get(k).push([s,p.x,p.z,course?-p.uz:Math.cos(p.h),course?p.ux:Math.sin(p.h)]);
 }
 const mat=new T.Matrix4(),v=new T.Vector3(),found=new Set();
 const buffers=root.children.map(m=>m.instanceMatrix.array);
 let full=0,low=0;
 for(const lean of [false,true]){
  for(let s=-1;s<length+82;s+=73){
   refresh(s,lean);
   root.children.forEach((m,i)=>{
    assert.equal(m.instanceMatrix.array,buffers[i]);
    assert(m.count<=m.instanceMatrix.count);
    if(lean)low+=m.count;else full+=m.count;
    for(let j=0;j<m.count;j++){
     m.getMatrixAt(j,mat);
     assert(mat.determinant()>0);
     const x=mat.elements[12],z=mat.elements[14],id=x+','+z;
     if(found.has(id))continue;
     found.add(id);
     let best=Infinity,foot;
     for(let u=-24;u<=24;u+=24)for(let w=-24;w<=24;w+=24){
      const list=bins.get(key(x+u,z+w));
      if(!list)continue;
      for(const row of list){
       const d=(row[1]-x)**2+(row[2]-z)**2;
       if(d<best){best=d;foot=row;}
      }
     }
     assert(foot);
     const [at,px,pz,rx,rz]=foot;
     const side=Math.sign((x-px)*rx+(z-pz)*rz);
     const limit=course?GP_WALL:side<0?-EDGE.left:EDGE.right;
     const positions=m.geometry.attributes.position;
     let clear=Infinity;
     for(let a=0;a<positions.count;a++){
      v.fromBufferAttribute(positions,a).applyMatrix4(mat);
      clear=Math.min(clear,side*((v.x-px)*rx+(v.z-pz)*rz)-limit);
     }
     assert(clear>.1,'Rock at '+at+' m has '+clear.toFixed(2)+' m rail clearance');
    }
   });
  }
 }
 assert(found.size>1000&&full>low&&low>0);
});

test('sunlight follows the car, does not accumulate, and leaves the moon alone',()=>{
 const light={userData:{base:4}},state={lightDir:new T.Vector3(.2,.71,.64),levels:{day:1}};
 const p=new T.Vector3(0,0,0);
 let min=Infinity,max=0;
 for(p.x=0;p.x<2500;p.x+=19){
  sunThroughClouds(light,p,state,12);
  const value=light.intensity;
  min=Math.min(min,value);max=Math.max(max,value);
  sunThroughClouds(light,p,state,12);
  assert.equal(light.intensity,value);
 }
 assert(min>1.7&&min<2&&max===4);
 state.levels.day=0;
 sunThroughClouds(light,p,state,12);
 assert.equal(light.intensity,4);
});

test('road hatch paint covers the rally stripe without touching glass and lamp islands',async()=>{
 const {rallyBodyUV}=await import('../public/traffic-paint.js');
 for(const [x,y] of [[440,714],[455,1050],[610,1201],[775,1434],[616,1624],[754,1836]]){
  assert(rallyBodyUV(x/2048,y/2048));
 }
 for(const [x,y] of [[662,1462],[650,1861],[748,850],[1528,976],[398,852]]){
  assert(!rallyBodyUV(x/2048,y/2048));
 }
});
