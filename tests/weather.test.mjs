import test from 'node:test';
import assert from 'node:assert/strict';
import {volcanicRelief} from '../public/fuji.js';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {weather,weatherUniforms,forecast,exposure} from '../public/weather.js';
import {TUNNEL_IN,TUNNEL_OUT} from '../public/gp-path.js';
import {BORES,GALLERIES} from '../public/grand-loop.js';
import * as T from '../public/assets/three.module.js';


test('the forecast eases between states, wets quickly and dries gradually',()=>{
 const f=forecast();
 assert.equal(f.set('constructor',true),'changing');
 f.set('storm');
 f.update(1/60);
 assert(f.state.rain>0&&f.state.rain<.05);
 for(let i=0;i<300;i++)f.update(1/60);
 assert(f.state.rain>.99&&f.state.wet>.95);
 f.set('clear');
 for(let i=0;i<300;i++)f.update(1/60);
 assert(f.state.rain<.001&&f.state.wet>.65);
 f.set('snow',true);
 assert.equal(f.state.snow,1);
 f.set('changing',true);
 let rain=0,cloud=0;
 for(let i=0;i<480*4;i++){
  const s=f.update(.25);rain=Math.max(s.rain,rain);cloud=Math.max(s.cloud,cloud);
  for(const k of ['rain','cloud','snow','wet'])assert(s[k]>=0&&s[k]<=1);
 }
 assert(rain>.97&&cloud>.98&&f.state.rain<.01);
});

test('tunnels and galleries shelter both courses, including at the portals',()=>{
 for(const [a,b] of [...BORES,...GALLERIES,[TUNNEL_IN,TUNNEL_OUT]]){
  const gp=a===TUNNEL_IN;
  for(const s of [a,(a+b)/2,b])assert.equal(exposure(gp,s),0);
  for(const s of [a-12,b+12])assert.equal(exposure(gp,s),1);
  assert.equal(exposure(gp,a-6),.5);
 }
});

test('precipitation and wake reuse buffers and cannot fog the garage or compound the clock lighting',()=>{
 const scene=new T.Scene(),sun=new T.DirectionalLight(),hemi=new T.HemisphereLight();
 scene.fog=new T.FogExp2(0,.00033);scene.userData.fogDensity=scene.fog.density;
 hemi.userData.base=1.3;
 scene.add(hemi,sun);
 const car=new T.Vector3(),fwd=new T.Vector3(0,0,-1),sky={levels:{day:1},environment:.7,fog:new T.Color(),hemiSky:new T.Color()};
 const c=weather(scene,sun,{states:new Map()});
 const rain=scene.getObjectByName('Precipitation'),spray=scene.getObjectByName('Tyre spray');
 const seed=rain.geometry.attributes.seed,origin=spray.geometry.attributes.origin;
 assert(!rain.visible&&!spray.visible);
 c.set('rain',true);
 function drive(s,low=false){
  sun.intensity=3;
  c.update(.016,sky,low,fwd,28,true,s,car);
 }
 drive(0);
 const light=hemi.intensity,env=scene.environmentIntensity,density=scene.fog.density;
 const n=rain.geometry.instanceCount;
 assert(rain.visible&&spray.visible&&n>0);
 for(let i=0;i<120;i++)drive(0,true);
 assert.equal(hemi.intensity,light);assert.equal(scene.environmentIntensity,env);
 assert.equal(scene.fog.density,density);assert(rain.geometry.instanceCount<n);
 drive(TUNNEL_IN+12);assert(!rain.visible&&!spray.visible);
 assert.equal(weatherUniforms.roadExposure.value,0);
 c.set('clear',true);drive(0);
 assert.equal(scene.fog.density,.00033);assert.equal(sun.intensity,3);
 assert.equal(seed,rain.geometry.attributes.seed);assert.equal(origin,spray.geometry.attributes.origin);
});

test('Kaze uses the Fuji survey with a buried skirt and consistent triangle winding',async()=>{
 const path=new URL('../public/assets/alpine/fuji.png',import.meta.url);
 const pixels=await sharp(fileURLToPath(path)).ensureAlpha().raw().toBuffer();
 assert.equal(pixels.length,1024**2*4);
 const {positions,faces,survey}=volcanicRelief(pixels);
 let top=0;
 for(let i=0;i<positions.length;i+=3){
  const x=positions[i],z=positions[i+2],y=positions[i+1];
  assert(Number.isFinite(y));
  if(Math.hypot(x-5480,z+606)>3200)assert(y<0);
  top=Math.max(top,y);
 }
 assert(top>1240&&top<1430);
 assert.equal(survey.heights.length,1024*1024);
 for(let i=0;i<faces.length;i+=3){
  const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3;
  const area=(positions[b+2]-positions[a+2])*(positions[c]-positions[a])-(positions[b]-positions[a])*(positions[c+2]-positions[a+2]);
  assert(area>0);
 }
});
