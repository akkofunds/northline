import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {createRooms} from '../rooms.mjs';
import {CITY} from '../public/track.js';
import {gridStart,oval,lapLength} from '../public/course.js';
import {tokyo} from '../public/tokyo-layout.js';
import {BRACKETS} from '../public/oval-path.js';
import {Heat} from '../public/heat.js';
import {SPECS} from '../public/car-physics.js';

test('packed racing map reconstructs the exact source GLB',()=>{
 const read=file=>readFileSync(new URL('../public/assets/oval/'+file,import.meta.url));
 const {parts,bytes,sha256}=JSON.parse(read('manifest.json'));
 const hash=createHash('sha256');let size=0;
 for(const [index,files] of parts.entries())for(const file of files){
  const data=index?read(file):gunzipSync(read(file));
  hash.update(data);size+=data.length;
 }
 assert.equal(size,bytes);assert.equal(size,320685440);
 assert.equal(hash.digest('hex'),sha256);
 assert.equal(sha256,'36190cd01bfec95687540bb369bae7f1aafa984645b3b193c46c30857f1546b4');
});

test('all 20 starting boxes use the painted stagger and have front bumper clearance',()=>{
 assert.equal(BRACKETS.length,20);
 for(const spec of Object.values(SPECS)){
  for(const [i,[bar,z]] of BRACKETS.entries()){
   const p=gridStart('racing',i,spec.length);
   assert.ok(Math.abs(CITY-p.distance-z)<.001);
   assert.ok(Math.abs(p.x+spec.length/2-(bar-.44))<.001);
   assert.ok(oval.near(p.x,z)<-spec.width/2);
   if(i)assert.ok(Math.abs(bar-BRACKETS[i-1][0]+4)<.08);
  }
 }
});
test('Tokyo streets connect and every approach has finite elevation',()=>{
 assert.ok(tokyo.length>78000);
 for(const line of tokyo.lines){
  for(const point of [line.points[0],line.points.at(-1)]){
   const loop=line.points.slice(1,-1).some(p=>Math.hypot(p[0]-point[0],p[1]-point[1])<.01);
   assert.ok(loop||tokyo.near(...point,{},line)<0,line.name);
  }
  assert.ok(line.points.every(p=>Number.isFinite(tokyo.height(...p))));
 }
});
test('only the selected game mode can join a room and receive its state',()=>{
 let now=0;const rooms=createRooms(()=>now);
 const drive={speed:0,heading:0,steer:0,score:0};
 for(const mode of ['roam','racing']){
  const id=rooms.list(mode)[0].id;
  assert.equal(rooms.join(id,'Driver','hesi').status,404);
  const session=rooms.join(id,'Driver',mode);
  now+=16000;
  const result=rooms.state(session.token,{...drive,...gridStart(mode)});
  assert.deepEqual(result.fleet,[]);
  assert.equal(!!result.heat,mode==='racing');
  now+=11000;assert.equal(rooms.state(session.token,drive).status,401);
 }
});

const player=(id,i)=>({id,...gridStart('racing',i),ready:1});
function move(p,s){
 const t=(s%lapLength+lapLength)%lapLength;
 const e=oval.edges.find(e=>e.along+e.l>=t);
 p.x=e.x+(t-e.along)*e.ux;p.distance=CITY-e.z-(t-e.along)*e.uz;
}

test('cone route includes the bank, hairpins and elevation, excludes the blocked oval',()=>{
 assert.ok(lapLength>1944&&lapLength<1946);
 for(const [x,z] of [[282,-161],[40,-250],[-141,-200],[-84,-134],[38,-207],[187,-208],[85,-65],[-135,-39]]){
  assert.ok(oval.near(x,z)<0,[x,z].join(','));
 }
 assert.ok(oval.near(-280,-161)>0);assert.ok(oval.near(0,-293)>0);
 assert.ok(oval.height(-93,-135)<-4);
 assert.ok(oval.height(0,-207)>3);
 assert.ok(oval.edges.every(e=>e.l<9));
});
test('two drivers must ready, complete the infield, finish in order and vote for rematch',()=>{
 const heat=new Heat(),a=player('a',0),b=player('b',1);
 b.ready=0;
 const tick=t=>heat.update(t,[a,b]);
 assert.equal(tick(0).elapsed,null);
 b.ready=1;assert.equal(tick(1).elapsed,-4);
 let r;
 for(let i=0;i<=500;i++){
  move(a,i*4-9);move(b,i*4-14);r=tick(5+i/10);
  if(r.closed)break;
 }
 assert.ok(r.closed);assert.ok(r.rows[0].finish>48);
 assert.ok(r.rows[0].finish<r.rows[1].finish);
 Object.assign(a,gridStart('racing',0),{ready:2});assert.ok(tick(60).closed);
 Object.assign(b,gridStart('racing',1),{ready:2});
 r=tick(61);assert.equal(r.round,2);assert.equal(r.elapsed,-4);
});
test('a reverse stripe crossing or a jump to the finish cannot win',()=>{
 const heat=new Heat(),a=player('a',0);heat.update(0,[a]);
 for(let i=0;i<80;i++){
  move(a,-9-4*i);
  const r=heat.update(4+i/10,[a]);
  assert.ok(r.rows[0].progress<0);
 }
 move(a,2);assert.ok(heat.update(14,[a]).rows[0].progress<-300);
});
