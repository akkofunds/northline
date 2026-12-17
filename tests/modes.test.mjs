import test from 'node:test';
import assert from 'node:assert/strict';
import {createRooms} from '../rooms.mjs';
import {CITY} from '../public/track.js';
import {gridStart,gp} from '../public/course.js';
import {gpBox} from '../public/gp-path.js';
const lapLength=gp.length;
import {Heat} from '../public/heat.js';
import {SPECS} from '../public/car-physics.js';

test('all 20 starting boxes use the painted stagger and have front bumper clearance',()=>{
 const boxes=Array.from({length:20},(_,i)=>gpBox(i));
 for(const spec of Object.values(SPECS)){
  for(const [i,[bar,z]] of boxes.entries()){
   const p=gridStart('gp',i,spec.length);
   assert.ok(Math.abs(CITY-p.distance-z)<.001);
   assert.ok(Math.abs(p.x+spec.length/2-(bar-.44))<.001);
   assert.ok(gp.near(p.x,z)<-spec.width/2);
  }
 }
});
test('only the selected game mode can join a room and receive its state',()=>{
 let now=0;const rooms=createRooms(()=>now);
 assert.deepEqual(rooms.list('roam'),[]);
 const drive={speed:0,heading:0,steer:0,score:0};
 const mode='gp';
 const id=rooms.list(mode)[0].id;
 assert.equal(rooms.join(id,'Driver','hesi').status,404);
 const session=rooms.join(id,'Driver',mode);
 now+=16000;
 const result=rooms.state(session.token,{...drive,...gridStart(mode)});
 assert.deepEqual(result.fleet,[]);
 assert.ok(result.heat);
 now+=11000;assert.equal(rooms.state(session.token,drive).status,401);
});

const player=(id,i)=>({id,...gridStart('gp',i),ready:1});
function move(p,s){
 const t=(s%lapLength+lapLength)%lapLength;
 const e=gp.edges.find(e=>e.along+e.l>=t);
 p.x=e.x+(t-e.along)*e.ux;p.distance=CITY-e.z-(t-e.along)*e.uz;
}

test('two drivers must ready, complete the circuit, finish in order and vote for rematch',()=>{
 const heat=new Heat(),a=player('a',0),b=player('b',1);
 b.ready=0;
 const tick=t=>heat.update(t,[a,b]);
 assert.equal(tick(0).elapsed,null);
 b.ready=1;assert.equal(tick(1).elapsed,-4);
 let r;
 for(let i=0;i*4<2*lapLength+30;i++){
  move(a,i*4-9);move(b,i*4-14);r=tick(5+i/10);
  if(r.closed)break;
 }
 assert.ok(r.closed);assert.ok(r.rows[0].finish>800);
 assert.ok(r.rows[0].finish<r.rows[1].finish);
 Object.assign(a,gridStart('gp',0),{ready:2});assert.equal(tick(830).rematch,1);
 Object.assign(b,gridStart('gp',1),{ready:2});
 r=tick(831);assert.equal(r.round,2);assert.equal(r.elapsed,-4);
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
