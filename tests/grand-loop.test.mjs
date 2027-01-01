import test from 'node:test';
import assert from 'node:assert/strict';
import {GRAND,ROAD_SAMPLES,frame,wrapS,deltaS,JUNCTIONS,EDGE,LANES,LANE_WIDTH,inTunnel,district} from '../public/track.js';
import {BORES,CROSSINGS,SECTORS,GALLERIES,ICE_SPAN,LAKE_SPAN,RESERVOIR,uphill} from '../public/grand-loop.js';
import {gridStart} from '../public/course.js';
import {createLoopTraffic,stepCircuitTraffic,nearbyTraffic} from '../public/circuit-traffic.js';
import {createRooms} from '../rooms.mjs';
import {unpackFleet} from '../public/traffic-snapshot.js';

const {length,start,index}=GRAND;
test('No Hesi is one continuous 40 mile drive with no forks or jump at the seam',()=>{
 assert.equal(GRAND.closed,true);
 assert(!JUNCTIONS.some(j=>j.road===index||j.ramp===index));
 const samples=ROAD_SAMPLES[index];
 let metres=0,highest=0,changes=0,direction=0,tightest=Infinity;
 for(let i=0;i<samples.count;i++){
  const j=(i+1)%samples.count;
  const ds=Math.hypot(samples.x[i]-samples.x[j],samples.z[i]-samples.z[j]);
  metres+=Math.hypot(ds,samples.y[i]-samples.y[j]);
  assert(Math.abs(ds-samples.step)<.01);
  assert(Math.abs(samples.y[i]-samples.y[j])<.065*ds);
  tightest=Math.min(tightest,1/Math.abs(samples.k[i]));
  highest=Math.max(highest,samples.y[i]);
  if(Math.abs(samples.k[i])>.0007&&direction!==Math.sign(samples.k[i])){
   direction=Math.sign(samples.k[i]);changes++;
  }
 }
 assert(Math.abs(metres-40*1609.344)<.1);
 assert(highest>750&&changes>=30);
 assert(tightest>105&&tightest<125);
 const a=frame(start+length-.1),b=frame(start+.1);
 assert(Math.cos(a.h-b.h)>.99999);
 assert(Math.abs(deltaS(start+1,start+length-1)-2)<.001);
 assert(Math.abs(wrapS(start+length+1)-start-1)<.001);
 assert(Math.abs(wrapS(start-1)-start-length+1)<.001);
});

test('tunnels and bridges are disjoint and all twelve areas resolve along the drive',()=>{
 const spans=[...BORES,...CROSSINGS].sort((a,b)=>a[0]-b[0]);
 assert.equal(BORES.length,8);assert.equal(CROSSINGS.length,5);
 for(const [i,[a,b]] of spans.entries()){
  assert(a>(i?spans[i-1][1]:0)&&b>a&&b<length);
  assert.equal(inTunnel(index,(a+b)/2),BORES.some(t=>t[0]===a));
 }
 assert.equal(SECTORS.length,12);
 for(const area of SECTORS)assert.equal(district(start+area.start+1).name,area.name);
});

test('both spans fit their crossings and the gallery roof stays on the uphill side',()=>{
 for(const [s,half] of [[LAKE_SPAN,288],[ICE_SPAN,112]]){
  assert(CROSSINGS.some(([a,b])=>a<=s-half&&b>=s+half));
 }
 assert(LAKE_SPAN>RESERVOIR.from&&LAKE_SPAN<RESERVOIR.to);
 for(const [a,b] of GALLERIES){
  assert.equal((b-a)%8,0);
  assert(![...BORES,...CROSSINGS].some(([x,y])=>a<y&&b>x));
  const side=Math.sign(uphill(a));
  for(let s=a;s<=b;s+=8){
   assert.equal(Math.sign(uphill(s)),side);
   const p=frame(start+s),q=frame(start+s+8);
   // No chord between uprights may lean into the driveable corridor.
   assert(Math.abs(p.k)*8*8/8<.15);
   assert(Math.abs(q.y-p.y)<.6);
  }
 }
});

test('twenty shoulder starts clear the live lanes and the concrete parapet',()=>{
 let prev=Infinity;
 for(let slot=0;slot<20;slot++){
  const {distance,x}=gridStart('hesi',slot);
  assert(distance>start&&prev-distance>=8);
  assert(x-1.05>LANES*LANE_WIDTH/2&&x+1.05<EDGE.right);
  assert.equal(frame(distance).road,index);
  prev=distance;
 }
});

test('the full fleet uses Alpenpass, including cars either side of mile zero',()=>{
 const fleet=createLoopTraffic(38127);
 assert.equal(fleet.length,2800);
 for(let i=0;i<25;i++)stepCircuitTraffic(fleet,[],.05);
 assert(fleet.every(t=>t.road===index&&t.distance>=start&&t.distance<start+length&&Number.isFinite(t.speed)));
 const visible=nearbyTraffic(fleet,start,200);
 assert(visible.some(t=>t.distance>start+length-400));
 assert(visible.some(t=>t.distance<start+400));
});

test('two joined clients receive the same live loop traffic even after a legacy join',()=>{
 const rooms=createRooms(()=>0),id='northline-1';
 const legacy=rooms.join(id,'older client');rooms.leave(legacy.token);
 const a=rooms.join(id,'first','hesi'),b=rooms.join(id,'second','hesi');
 assert.equal(a.distance,gridStart('hesi',0).distance);
 assert.equal(b.distance,gridStart('hesi',1).distance);
 const state={distance:a.distance,x:a.x,speed:22,heading:0,steer:0,score:0};
 const first=rooms.state(a.token,state);
 assert.equal(first.players[0].distance,b.distance);
 assert(first.fleet.length>10);
 assert(unpackFleet(first.fleet).every(t=>frame(t.distance).road===index));
 assert.deepEqual(rooms.state(b.token,state).fleet,first.fleet);
 rooms.step(.1);
 assert.notDeepEqual(rooms.state(b.token,state).fleet,first.fleet);
});
