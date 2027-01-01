import test from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import * as T from '../public/assets/three.module.js';
import {weatherUniforms} from '../public/weather.js';
import {forestView,groundLight,startWoodland,updateWoodLight} from '../public/forest-light.js';
import {patched} from '../public/material-patch.js';
register('./three-hooks.mjs',import.meta.url);
const {wetLamps,trafficSpill}=await import('../public/vehicle-light.js');
const {RoadReflections}=await import('../public/road-reflections.js');

test('following headlights fade as a car passes and reject the other deck',()=>{
 const spill=trafficSpill(),player=new T.Matrix4();
 const light=(x,y,z)=>spill.add(player,new T.Matrix4().setPosition(x,y,z));
 light(0,0,-10);light(7,0,6);light(0,7,18);
 spill.finish(1,1);
 assert.equal(spill.beam.value.length(),0);
 light(0,0,7);spill.finish(.1,1);
 const z=spill.beam.value.z;
 assert(z>.7&&z<1);
 spill.finish(.1,1);
 assert(spill.beam.value.z>0&&spill.beam.value.z<z);
 light(0,0,8);spill.finish(1,0);
 assert.equal(spill.beam.value.length(),0);
});

test('wet highlights use a bounded pool, the banked road plane and the actual lamp direction',()=>{
 const {mesh,add,finish,reset}=wetLamps(new T.Scene(),1);
 const g=mesh.geometry,a=g.attributes,texture=new T.Texture();
 const pose=new T.Matrix4().makeRotationZ(Math.PI/2).setPosition(10,3,5);
 const film=weatherUniforms.waterFilm,previous=film.value;
 try{
  film.value=0;
  add(pose.elements,1,.75,2,-1,1,.2,.1);
  finish(texture,.001);
  assert(!mesh.visible);
  assert.equal(a.source.version,0);
  film.value=.88;
  finish(null,.001);
  assert(!mesh.visible);
  add(pose.elements,0,0,0,1,0,0,0);
  finish(texture,.001);
  assert(mesh.visible);
  assert.equal(g.instanceCount,1);
  assert.deepEqual([...a.source.array],[10,4,7]);
  assert.equal(a.upHeight.getX(0),-1);
  assert.equal(a.upHeight.getW(0),.75);
  assert.equal(a.face.getZ(0),-1);
  assert.equal(a.source.updateRanges[0].count,3);
  reset();finish(texture,.001);
  assert(!mesh.visible);
  assert.equal(g.instanceCount,0);
  assert.equal(a.source.version,1);
 }finally{film.value=previous;}
});

test('vehicle reflections switch with the renderer and leave cockpit, former car and garage alone',()=>{
 const root=new T.Group(),pass=new RoadReflections({finishTime:{value:1}});
 const paint=new T.MeshPhysicalMaterial(),window=new T.MeshStandardMaterial({name:'Window'});
 const inside=new T.MeshStandardMaterial({name:'Window'});
 const car={paints:[paint],cabin:{glazing:[{inside,outside:window}]}};
 const compile=m=>{
  const s={...T.ShaderLib.standard,uniforms:{}};
  m.onBeforeCompile(s);return s;
 };
 pass.configure(root,{reflections:128},car);
 assert(!pass.camera);
 assert(patched(paint,'paint-horizon'));
 assert(patched(window,'glass-horizon'));
 assert(!patched(inside,'glass-horizon'));
 assert.equal(compile(paint).uniforms.canopyMap,forestView.canopyMap);
 assert.equal(compile(window).uniforms.beadWet,weatherUniforms.waterFilm);
 pass.render(null,null,null,{paints:[]});
 assert(!patched(paint,'paint-horizon'));
 assert(!patched(window,'glass-horizon'));
 pass.configure(root,{reflections:256},car);
 assert(pass.camera);
 assert(!patched(window,'glass-horizon'));
 assert.equal(compile(paint).uniforms.roadView.value,pass.target.texture);
 assert.equal(compile(window).uniforms.beadWet,weatherUniforms.waterFilm);
 pass.configure(null,{reflections:256},car);
 assert(!pass.camera);
 assert(!patched(paint,'road-reflection'));
 assert(!patched(window,'window-reflection'));
});

test('nearby tree imprints follow the driver, refresh independently and reset between courses',()=>{
 const previous=globalThis.document,images=[];
 globalThis.document={createElement:()=>({getContext:()=>({
  canvas:{},drawImage(...args){images.push(args);},
  fillRect(){},clearRect(){},setTransform(){},scale(){},createRadialGradient(){return {addColorStop(){}};}
 })})};
 try{
  const plant=startWoodland({image:{width:340,height:100}});
  const shader={uniforms:{},vertexShader:'',fragmentShader:''};groundLight(shader);
  const at=new T.Vector3(-92,8,0),sun=new T.Vector3(0,1,0);
  plant(-102,0,12,8,true);
  updateWoodLight(at,sun,true);
  const shade=shader.uniforms.woodShade.value,view=forestView.canopyMap.value;
  assert(forestView.hasCanopy.value);
  assert(shade.isCanvasTexture);
  assert(images.some(call=>call.length===9&&call[1]>=120));
  const v=view.version,s=shade.version;
  at.x+=1;updateWoodLight(at,sun,true);
  assert.equal(view.version,v);
  at.x+=3;updateWoodLight(at,sun,true);
  assert.equal(view.version,v+1);
  assert.equal(shade.version,s);
  updateWoodLight(at,sun,false);
  assert(shader.uniforms.woodShade.value.isDataTexture);
  let freed=0;
  for(const t of [shade,view])t.addEventListener('dispose',()=>freed++);
  startWoodland();
  assert.equal(freed,2);
  assert(!forestView.hasCanopy.value);
  assert.equal(forestView.canopyMap.value,null);
 }finally{
  startWoodland();
  if(previous===undefined)delete globalThis.document;else globalThis.document=previous;
 }
});
