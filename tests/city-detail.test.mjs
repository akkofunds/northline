import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {CITY,TRACK_LENGTH,basis,deckPoint} from '../public/track.js';
import {CROSSINGS,SEGMENTS,approaches,streetDistance,lanesPerSide,STREET_LENGTH,citySpawn} from '../public/streets.js';
import {streetKit} from '../public/street-kit.js';
import {planBlocks} from '../public/blocks.js';
import {PEAKS,streetHeight} from '../public/elevation.js';
import {ROUTES,PARKED,streetPose,localTraffic} from '../public/local-traffic.js';
import {WIDTHS} from '../public/traffic-config.js';

test('both supplied kits retain attribution and the street meshes keep their texture sheets',()=>{
 for(const [file,author,license] of [
  ['metropolis','ModelMaker','CC-BY-NC-4.0'],['streetkit','ModelMaker','CC-BY-NC-4.0'],['midrise','smooth998','CC-BY-4.0']
 ]){
  const b=readFileSync(new URL('../public/assets/city/'+file+'.glb',import.meta.url));
  const data=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
  const meta=data.scenes[0].extras;
  assert(meta.author.startsWith(author)&&meta.license.startsWith(license));
  assert(meta.source.startsWith('https://sketchfab.com/')&&meta.changes);
  if(file!=='streetkit')continue;
  for(const name of ['asphalt','strip','paving','zebra','turn','straight','shelter','leaves']){
   const mesh=data.meshes.find(m=>m.name===name);
   assert(mesh&&mesh.primitives.some(p=>data.materials[p.material].pbrMetallicRoughness.baseColorTexture),name);
  }
  assert(data.meshes.find(m=>m.name==='mast').primitives.length>=4);
 }
});

test('approach paint matches the available lanes, including 4 to 6 lane transitions',()=>{
 assert(STREET_LENGTH+TRACK_LENGTH>440000);
 assert(CROSSINGS.length>600);
 const widths=new Set();
 for(const {x,z,ux,uz,across,width,turn,reach} of approaches()){
  const lanes=lanesPerSide(across);
  assert(3.5*lanes+.65<=across);
  assert(reach>width+8);
  assert(streetDistance(x+ux*(width+8),z+uz*(width+8))<=-across+.01);
  if(turn)assert(streetDistance(x+uz*15,z-ux*15)<0);
  widths.add(lanes);
 }
 assert.deepEqual([...widths].sort(),[1,2,3]);
 const c=CROSSINGS.find(c=>c.x===-3990&&c.z===-1260);
 assert.equal(lanesPerSide(c.arms.west),2);
 assert.equal(lanesPerSide(c.arms.east),3);
});

test('the Westport on-ramp has a visible signal and lane arrows facing the meet',()=>{
 let lamps=0,arrows=0;
 const solid=new Set(['post','mast','trunk','box','bench','shelter','bollard']);
 streetKit((name,x,z,yaw)=>{
  if(solid.has(name))assert(streetDistance(x,z)>.15,name+' in a travel lane');
  if(name==='mast'&&x>-3990&&x<-3970&&z<-1594&&z>-1612&&Math.cos(yaw)>.99)lamps++;
  if(name==='straight'&&x<-4000&&x>-4020&&z>-1594&&z<-1583&&Math.cos(yaw)>.99)arrows++;
 },streetHeight);
 assert.equal(lamps,1);
 assert.equal(arrows,2);
});

test('parcel placement keeps street edges clear and uses all the new building designs',()=>{
 const lots=planBlocks(),models=new Set(lots.map(b=>b.name));
 assert(lots.length>14000);
 assert.equal([...models].filter(n=>n.startsWith('metro')).length,6);
 assert.equal([...models].filter(n=>n.startsWith('mid')).length,17);
 for(const {x,z,w,d,ux,uz} of lots)for(const a of [-w,w])for(const b of [-d,d])
  assert(streetDistance(x+ux*a-uz*b,z+uz*a+ux*b)>=3.64);
});

test('ridge cars sit on the surface and mountain footprints clear the road',()=>{
 let high=0;
 for(const {x,z,dx,dz,l,half} of SEGMENTS){
  if(half!==4.65)continue;
  const s=CITY-z,p=deckPoint(s,x),{f,u,r}=basis(s,undefined,x);
  high=Math.max(high,p.y);
  assert(Math.abs(p.y-streetHeight(x,z))<1e-6);
  assert(u[1]>.99);
  for(const v of [f,u,r])assert(Math.abs(Math.hypot(...v)-1)<1e-8);
  for(const v of [f,r])assert(Math.abs(v.reduce((sum,c,i)=>sum+c*u[i],0))<1e-8);
  for(let t=0;t<=l;t+=10)for(const [a,b,radius] of PEAKS)
   assert(Math.max(Math.abs(x+t*dx/l-a),Math.abs(z+t*dz/l-b))>radius+half);
 }
 assert(high>50);
});

test('local drivers stay in their lanes, turn continuously and stop before the next crossing',()=>{
 assert(ROUTES.length>=90);
 for(const route of ROUTES){
  let prev=null;
  for(let i=0;i<=1920;i++){
   const t=i/10,car=streetPose(route,{offset:0},t);
   assert(streetDistance(car.x,CITY-car.distance)<-Math.max(...WIDTHS.slice(0,3))/2);
   if(prev)assert(Math.hypot(prev.x-car.x,prev.distance-car.distance)<1.45);
   assert(car.speed>=0&&car.speed<=14);
   if(t%48===47)assert(car.braking&&car.speed===0);
   prev=car;
  }
 }
 for(const c of PARKED)assert(streetDistance(c.x,CITY-c.distance)<-3);
 const {x,distance}=citySpawn();
 for(let t=0;t<32;t+=.5){
  const cars=localTraffic([],t,x,distance);
  assert(cars.length>PARKED.length);
  for(const car of cars)assert(Math.abs(car.distance-distance)>5||Math.abs(car.x-x)>10);
 }
 assert.deepEqual(localTraffic([],0,0,0),[]);
});
