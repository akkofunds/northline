import test from 'node:test';
import assert from 'node:assert/strict';
import {CITY} from '../public/track.js';
import {gp,oval,gridStart} from '../public/course.js';
import {gpBox} from '../public/gp-path.js';
import {Heat} from '../public/heat.js';
import {createRelay} from '../relay.mjs';

test('Kaze GP is a continuous banked circuit with a flat staggered grid',()=>{
 assert.ok(gp.length>6500&&gp.length<6510&&gp.length>3*oval.length);
 const grid=new Set();
 for(let i=0;i<20;i++){
  const [stripe,z]=gpBox(i),p=gridStart('gp',i);
  assert.ok(Math.abs(stripe-(p.x+4.79/2)-.44)<.001);
  assert.ok(Math.abs(CITY-p.distance-z)<1e-6);
  assert.equal(gp.height(p.x,z),0);grid.add(p.x);
 }
 assert.equal(grid.size,20);
 let high=0,left=0,right=0;
 for(let s=0;s<gp.length;s+=2){
  const p=gp.sample(s),q=gp.sample(s+2),h={};
  assert.ok(gp.near(p.x,p.z,h)<-8.7);
  assert.ok(Math.abs(h.s-s)<.01,'no route ambiguity at '+s);
  assert.ok(Math.abs(p.y-q.y)<.27);
  assert.ok(Math.abs(p.bank)<.09);
  const k=gp.curvature(s);high=Math.max(high,p.y);
  if(k>.008)right++;if(k<-.008)left++;
 }
 assert.ok(high>30&&left>50&&right>50);
});

test('one full GP lap, including a slow ridge sector, finishes at the stripe',()=>{
 const heat=new Heat('gp'),driver={id:'a',ready:1,...gridStart('gp')};
 assert.equal(heat.update(0,[driver]).elapsed,-4);
 for(let s=0;s<gp.length+10;s+=5){
  const p=gp.sample(s);driver.x=p.x;driver.distance=CITY-p.z;
  const data=heat.update(4.4+s/25,[driver]);
  if(s<gp.length)assert.ok(!data.closed);
  else {assert.ok(data.closed&&data.rows[0].finish>250);return;}
 }
 assert.fail('no finish');
});

test('public and private GP sessions cannot mix with Seiran',async()=>{
 const relay=createRelay(new Map());
 const rooms=await relay('rooms',{mode:'gp'});
 assert.equal(rooms[0].id,'gp-1');
 assert.equal((await relay('join',{mode:'racing',room:'gp-1'})).status,400);
 const session=await relay('join',{mode:'gp',private:true,create:true});
 assert.equal((await relay('join',{mode:'racing',private:true,room:session.room})).status,404);
 const state=await relay('state',{token:session.token,local:{...gridStart('gp'),speed:0,steer:0,score:0,ready:1}});
 assert.equal(state.heat.elapsed,-4);assert.equal(state.fleet,null);
});
