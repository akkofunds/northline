import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelay} from '../relay.mjs';
import {gp,gridStart} from '../public/course.js';
import {TrafficMotion} from '../public/traffic-motion.js';
import {CITY,deltaS,ROAD,wrapS} from '../public/track.js';

// Deliberately make a fresh handler for each call and serialize cache values.
// A function instance cannot rely on seeing its previous request in memory.
function setup(){
 let now=100000;
 const records=new Map();
 const store={
  get:async key=>JSON.parse(records.get(key)??'null'),
  set:async(key,value)=>records.set(key,JSON.stringify(value)),
  delete:async key=>records.delete(key)
 };
 const call=(op,args)=>createRelay(store,()=>now)(op,args);
 const state=(session,local={},views)=>call('state',{token:session.token,views,
  local:{speed:0,steer:0,heading:0,score:0,x:session.x,distance:session.distance,...local}});
 return {call,state,advance:ms=>now+=ms};
}

test('simultaneous hosted joins claim separate seats and cannot enter the wrong mode',async()=>{
 const {call}=setup(),room='gp-1',mode='gp';
 const drivers=await Promise.all(Array.from({length:6},()=>call('join',{room,mode})));
 assert.deepEqual(drivers.map(d=>d.slot).sort(),[0,1,2,3,4,5]);
 for(const d of drivers)assert.equal(d.x,gridStart(mode,d.slot).x);
 assert.equal((await call('join',{room,mode})).status,409);
 assert.equal((await call('join',{room,mode:'hesi'})).status,400);
 assert.equal((await call('rooms',{mode:'roam'})).status,400);
 assert.equal((await call('rooms',{mode}))[0].players,6);
 assert.equal((await call('join',{mode})).room,'gp-2');
 assert.equal((await call('rooms',{mode:'hesi'}))[0].players,0);
});

test('private invites authorize individual sessions and expire when drivers stop sending',async()=>{
 const {call,state,advance}=setup();
 const a=await call('join',{private:true,create:true});
 assert.match(a.room,/^[0-9a-f]{8}$/);
 assert.equal((await call('join',{private:true,room:a.room,mode:'gp'})).status,404);
 const b=await call('join',{private:true,room:a.room});
 assert.equal(a.seed,b.seed);
 assert.equal((await call('rooms'))[0].players,0);
 assert.equal((await call('leave',{token:a.token+'x'})).status,401);
 assert.equal((await state(a,{x:NaN})).status,400);
 assert.equal((await state(a)).owner,true);
 assert.equal((await state(b)).owner,false);
 await call('leave',{token:a.token});
 assert.equal((await state(b)).owner,true);
 advance(13000);
 assert.equal((await state(b)).status,401);
 assert.equal((await call('join',{private:true,room:a.room})).status,404);
});

test('only the traffic owner supplies a capped fleet near each guest',async()=>{
 const {state,call,advance}=setup();
 const a=await call('join',{}),b=await call('join',{}),c=await call('join',{});
 await state(a);await state(b);await state(c);
 const car=[482,67.12,31,4,0,1,1,0,.2,1];
 await state(a,{flash:1356},{[b.slot]:Array(200).fill(car),[c.slot]:[[1,2],null]});
 advance(240);
 const view=await state(b,{},{[c.slot]:[car]});
 assert.equal(view.fleet.length,144);
 assert.deepEqual(view.fleet[0],car);
 assert.equal(view.players[0].flash,1356);
 assert.equal(view.age,.24);
 assert.deepEqual((await state(c)).fleet,[]);
 advance(3000);
 assert.equal((await state(b)).owner,true);
});

test('the race clock survives a change of owner and keeps the same countdown',async()=>{
 const {state,call,advance}=setup(),mode='gp';
 const a=await call('join',{mode}),b=await call('join',{mode});
 const ready={ready:1};
 assert.equal((await state(a,ready)).heat.elapsed,null);
 await state(b,ready);
 assert.equal((await state(a,ready)).heat.elapsed,-4);
 advance(1500);
 assert.equal((await state(b,ready)).heat.elapsed,-2.5);
 await call('leave',{token:a.token});
 advance(3000);
 const out=await state(b,ready);
 assert.equal(out.heat.elapsed,.5);
 assert.equal(out.heat.rows.find(row=>row.id===a.id).retired,true);
 assert.equal(out.heat.closed,false);
});

test('display motion advances through missed updates, a loop seam and late samples',()=>{
 const motion=new TrafficMotion(),road=ROAD.skyline;
 const car={id:9,distance:road.start+road.length-3,speed:30,x:0,vx:2};
 motion.sample([car]);
 let last=car.distance;
 for(let i=0;i<90;i++){
  if(i===50)motion.sample([{...car,distance:wrapS(last-8),vx:0}],.1);
  const [t]=motion.step(1/60),ds=deltaS(t.distance,last);
  assert.ok(ds>.33&&ds<.67,'no freeze, teleport or backward correction');
  assert.ok(t.x<=.561,'lateral prediction stops when a lane update goes missing');
  last=t.distance;
 }
 motion.sample([]);
 assert.equal(motion.step(1/60).length,0);
});

test('two drivers finish through dropped polls and start another round in the same room',async()=>{
 const {state,call,advance}=setup();
 const a=await call('join',{mode:'gp'}),b=await call('join',{mode:'gp'});
 const sample=(p,s)=>{
  const point=gp.sample(s);
  return state(p,{ready:1,entrant:p===a?'aaaaaaaa':'bbbbbbbb',sentAt:100+s*20,x:point.x,distance:CITY-point.z,speed:50});
 };
 await state(b,{ready:1,entrant:'bbbbbbbb'});await state(a,{ready:1,entrant:'aaaaaaaa'});advance(4500);
 let heat;
 for(let s=0;s<=2*gp.length+240;s+=25){
  if(s>3900&&s<4250){advance(500);continue;}
  await sample(b,s-50);
  if(Math.abs(s-2*gp.length)>85)heat=(await sample(a,s)).heat;
  advance(500);
 }
 assert.ok(heat.closed);
 const [first,second]=heat.rows;
 assert.equal(first.id,a.id);assert.equal(second.id,b.id);
 assert.deepEqual(heat.rows.map(r=>r.prize),[1250,1100]);
 assert.ok(heat.event);
 assert.ok(Math.abs(first.finish-(.5+2*gp.length/50))<.001);
 assert.ok(Math.abs(second.finish-first.finish-1)<.001);
 assert.deepEqual((await state(b,{ready:2})).heat.rows.map(r=>r.finish),[first.finish,second.finish]);
 const next=(await state(a,{ready:2})).heat;
 assert.equal(next.round,2);assert.equal(next.elapsed,-4);
 assert.notEqual(next.event,heat.event);
});

test('friends see a purchased car with its paint and plate while garage balances stay local',async()=>{
 const {state,call}=setup();
 const a=await call('join',{mode:'gp'}),b=await call('join',{mode:'gp'});
 for(const car of ['aventador','p1','bmw']){
  const outfit={car,paint:'#fe451a',plate:'RACE25',plateStyle:'black'};
  await state(a,{...outfit,coins:9999,owned:[car],profile:'local-only'});
  const friend=(await state(b)).players.find(p=>p.id===a.id);
  for(const [key,value] of Object.entries(outfit))assert.equal(friend[key],value);
  for(const key of ['coins','profile','owned'])assert.equal(key in friend,false);
 }
});

test('relay keeps sky and epoch after the first driver leaves and a new worker takes over',async()=>{
 const {call,state,advance}=setup();
 const req={room:'gp-2',mode:'gp'};
 const a=await call('join',{...req,sky:{weather:'rain',time:'night'}});
 advance(1500);
 const b=await call('join',{...req,sky:{weather:'clear',time:'day'}});
 assert.deepEqual(b.sky,{weather:'rain',time:'night',since:a.now});
 await call('leave',{token:a.token});
 advance(3000);
 const frame=await state(b);
 assert.deepEqual(frame.sky,a.sky);
 assert.equal(frame.now-a.now,4500);
 const c=await call('join',req);
 assert.deepEqual(c.sky,a.sky);
});
