import assert from 'node:assert/strict';
import test from 'node:test';
import {CITY,CIRCUITS,GATES,JUNCTIONS,ROADS,ROAD,SAMPLES,deckPoint,frame,inCity,roadAt,transfer} from '../public/track.js';
import {STREETS,SEGMENTS,streetDistance,streetContacts,citySpawn,FUEL} from '../public/streets.js';
import {createCar,resolveContact,SPECS,stepCar} from '../public/car-physics.js';
import {routeStatus} from '../public/route-map.js';

test('the street grid, airport, stations and all ramp approaches form one continuous network',()=>{
 // Sample every few metres to catch intersections between long straight
 // segments. Require overlap wide enough for a two-metre car.
 const component=new Map(STREETS.map(r=>[r,r]));
 function root(r){while(component.get(r)!==r)r=component.get(r);return r;}
 const hit={};
 for(const e of SEGMENTS){
  const n=Math.ceil(e.l/4);
  for(let j=0;j<=n;j++){
   const d=streetDistance(e.x+e.dx*j/n,e.z+e.dz*j/n,hit,e.road);
   if(d<e.half-3)component.set(root(e.road),root(hit.edge.road));
  }
 }
 for(const r of STREETS)assert.equal(root(r),root(STREETS[0]),r.name+' is disconnected');
 assert.equal(GATES.filter(g=>g.on).length,5);
 assert.equal(GATES.filter(g=>!g.on).length,5);
 for(const [x,z] of FUEL)assert(streetDistance(x,z)<-10);
});

test('each freeway reaches the other two and returns to street level',()=>{
 for(const origin of CIRCUITS){
  const seen=new Set([origin.index]);
  for(const id of seen)for(const j of JUNCTIONS){
   if(j.type==='split'&&j.road===id)seen.add(j.ramp);
   if(j.type==='merge'&&j.ramp===id)seen.add(j.road);
  }
  for(const r of CIRCUITS)assert(seen.has(r.index),origin.name+' to '+r.name);
  for(const g of GATES.filter(g=>!g.on))assert(seen.has(g.r.index));
 }
});

test('all ten street transitions preserve pose and speed, including reversing',()=>{
 for(const g of GATES){
  const d=g.on?.08:-.08,offset=1.8;
  const street=t=>({x:g.x+g.sin*t+offset*g.cos,s:CITY-g.z+g.cos*t-offset*g.sin});
  const prev=street(-d),car={...street(d),u:23,v:1,psi:g.h+.03};
  assert(streetDistance(prev.x,CITY-prev.s)<-1);
  assert(transfer(car,prev.s,prev.x)?.rotated);
  assert.equal(roadAt(car.s),g.r);
  assert(Math.abs(car.psi-.03)<1e-6);
  const p=deckPoint(car.s,car.x),expected=street(d);
  assert(Math.hypot(p.x-expected.x,p.y,p.z+expected.s-CITY)<.01,g.r.name+' gate');
  const last=car.s;car.s=g.s-d;
  assert(transfer(car,last)?.rotated);assert(inCity(car.s));
  assert(Math.hypot(car.x-prev.x,car.s-prev.s)<1e-6);assert(Math.cos(car.psi-g.h-.03)>.999999);
  assert.equal(car.u,23);assert.equal(car.v,1);
  const wide={x:expected.x+7*g.cos,s:expected.s-7*g.sin,psi:g.h};
  assert.equal(transfer(wide,prev.s-7*g.sin,prev.x+7*g.cos),null);
 }
});

test('all twenty meet positions can drive straight into Westport with the tyre model',()=>{
 const positions=new Set();
 for(let i=0;i<20;i++){
  const spawn=citySpawn(i),car=createCar(spawn.distance,spawn.x,Object.values(SPECS)[i%3]);
  car.psi=spawn.heading;
  positions.add(spawn.distance+','+spawn.x);
  assert.match(routeStatus(car.s,car.x,car.psi).next,/↑ NO HESI/);
  for(let step=0;step<4200&&inCity(car.s);step++){
   const s=car.s,x=car.x;
   stepCar(car,{throttle:1},1/240,frame);
   transfer(car,s,x);
   if(inCity(car.s))assert.equal(streetContacts(car,resolveContact).length,0);
  }
  assert.equal(roadAt(car.s),ROAD.westport);
  assert(car.u>20&&Math.abs(car.psi)<.02);
 }
 assert.equal(positions.size,20);
});

test('a curb stops the car at the same edge shown on the street map',()=>{
 const car=createCar(CITY+1800,-4500+11.7);
 car.psi=Math.PI/2;car.u=8;
 assert(streetContacts(car,resolveContact).length>0);
 assert(car.x<=-4500+12-car.spec.length/2+.01);
 const pump=createCar(CITY+1496,-4156);
 pump.psi=Math.PI/2;pump.u=2;
 assert(streetContacts(pump,resolveContact).length>0);
});

test('street crossings have six metres of clearance from the freeways outside ramp mouths',()=>{
 const s=SAMPLES;
 for(let i=0;i<s.count;i++){
  if(Math.abs(s.y[i])>=6||streetDistance(s.x[i],s.z[i])>10)continue;
  const r=ROADS[s.road[i]];
  assert(GATES.some(g=>g.r===r&&Math.hypot(s.x[i]-g.x,s.z[i]-g.z)<22),r.name+' at '+s.local[i]);
 }
});
