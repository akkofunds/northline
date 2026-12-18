import test from 'node:test';
import assert from 'node:assert/strict';
import {CITY} from '../public/track.js';
import {gp,gridStart} from '../public/course.js';
import {gpBox,gpTurns} from '../public/gp-path.js';
import {Heat} from '../public/heat.js';
import {createRelay} from '../relay.mjs';

test('Kaze GP is a continuous flat circuit with a staggered grid',()=>{
 assert.ok(gp.length>16180&&gp.length<16200);
 let end=0;
 for(const turn of gpTurns){
  assert.ok(turn.entry-end>=59.99,'space to straighten between bends');
  assert.ok(Math.abs(turn.angle)<=110*Math.PI/180);
  assert.ok(turn.radius>=90);
  end=turn.exit;
 }
 const grid=new Set();
 for(let i=0;i<20;i++){
  const [stripe,z]=gpBox(i),p=gridStart('gp',i);
  assert.ok(Math.abs(stripe-(p.x+4.79/2)-.44)<.001);
  assert.ok(Math.abs(CITY-p.distance-z)<1e-6);
  assert.equal(gp.height(p.x,z),0);grid.add(p.x);
 }
 assert.equal(grid.size,20);
 let left=0,right=0;
 for(let s=0;s<gp.length;s+=2){
  const p=gp.sample(s),h={};
  assert.ok(gp.near(p.x,p.z,h)<-8.7);
  assert.ok(Math.abs(h.s-s)<.01,'no route ambiguity at '+s);
  assert.equal(p.y,0);assert.equal(p.bank,0);
  for(const x of [-13,0,13])assert.equal(gp.height(p.x-p.uz*x,p.z+p.ux*x),0);
  const k=gp.curvature(s);
  if(k>.008)right++;if(k<-.008)left++;
 }
 assert.ok(left>50&&right>50);
});

test('two full laps with a first-lap split and a second-lap finish',()=>{
 const heat=new Heat(),driver={id:'a',ready:1,...gridStart('gp')};
 assert.equal(heat.update(0,[driver]).elapsed,-4);
 for(let s=0;s<2*gp.length+10;s+=5){
  const p=gp.sample(s);driver.x=p.x;driver.distance=CITY-p.z;
  const data=heat.update(4.4+s/25,[driver]);
  const row=data.rows[0];
  if(s<gp.length)assert.equal(row.split,0);
  else assert.ok(Math.abs(row.split-.4-gp.length/25)<1e-5);
  if(s<2*gp.length)assert.ok(!data.closed&&!row.finish);
  else {assert.ok(data.closed&&Math.abs(row.finish-.4-2*gp.length/25)<1e-5);return;}
 }
 assert.fail('no finish');
});

test('public and private GP sessions cannot mix with No Hesi',async()=>{
 const relay=createRelay(new Map());
 const rooms=await relay('rooms',{mode:'gp'});
 assert.equal(rooms[0].id,'gp-1');
 assert.equal((await relay('join',{mode:'hesi',room:'gp-1'})).status,400);
 const session=await relay('join',{mode:'gp',private:true,create:true});
 assert.equal((await relay('join',{mode:'hesi',private:true,room:session.room})).status,404);
 const state=await relay('state',{token:session.token,local:{...gridStart('gp'),speed:0,steer:0,score:0,ready:1}});
 assert.equal(state.heat.elapsed,-4);assert.equal(state.fleet,null);
});

test('solo races can exceed thirty minutes and an exact stripe hit records the time once',()=>{
 const heat=new Heat({solo:true}),driver={id:'me',ready:1,...gridStart('gp')};
 heat.update(0,[driver]);
 function sample(s){
  const p=gp.sample(s);
  driver.x=p.x;driver.distance=CITY-p.z;
  return heat.update(5+s/10,[driver]);
 }
 for(let s=0;s<2*gp.length-1;s+=10)assert.equal(sample(s).closed,false);
 assert.equal(sample(2*gp.length-.01).closed,false);
 const end=sample(2*gp.length);
 assert.equal(end.closed,true);
 assert.ok(Math.abs(end.rows[0].finish-1-2*gp.length/10)<1e-6);
 assert.equal(sample(2*gp.length+3).rows[0].finish,end.rows[0].finish);
});
