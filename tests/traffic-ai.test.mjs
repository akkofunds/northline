import assert from 'node:assert/strict';
import {createCircuitTraffic,stepCircuitTraffic,FORWARD_TRAFFIC,TOTAL_TRAFFIC,LANES,laneX,CHANGING,SIGNALLING} from '../public/circuit-traffic.js';
import {TRAFFIC_CONFIG} from '../public/traffic-config.js';
import {wrapDistance,loopDelta} from '../public/route.js';
const fleet=createCircuitTraffic(735),preferred=fleet.map(t=>t.cruise);
assert.equal(FORWARD_TRAFFIC,450);assert.equal(TOTAL_TRAFFIC,900);assert.equal(LANES,3);

// Three lanes each way, every car on a lane centre or moving between two; faster drivers keep further left.
for(const direction of [1,-1]){
 const cars=fleet.filter(t=>t.direction===direction);assert.equal(cars.length,450);
 const counts=[0,1,2].map(l=>cars.filter(t=>t.lane===l).length);assert(counts.every(c=>c>90),`lane counts ${counts}`);
 for(const t of cars){assert(t.lane>=0&&t.lane<LANES);if(t.phase===CHANGING){const a=laneX(direction,t.lane),b=laneX(direction,t.toLane);assert(t.x>=Math.min(a,b)&&t.x<=Math.max(a,b));}else assert.equal(t.x,laneX(direction,t.lane));}
 const mean=l=>{const c=cars.filter(t=>t.lane===l);return c.reduce((s,t)=>s+t.cruise,0)/c.length;};assert(mean(0)>mean(2),'faster drivers start in the passing lane');
}
assert.deepEqual([laneX(1,0),laneX(1,1),laneX(1,2)],[-4,0,4]);assert.deepEqual([laneX(-1,0),laneX(-1,1),laneX(-1,2)],[-14.2,-18.2,-22.2]);
// Preferred speeds spread like a real motorway: some dawdlers, some quick drivers.
const kph=preferred.map(v=>v*3.6),avg=kph.reduce((a,b)=>a+b,0)/kph.length,sd=Math.sqrt(kph.reduce((a,b)=>a+(b-avg)**2,0)/kph.length);
assert(kph.every(v=>v>=TRAFFIC_CONFIG.minKph&&v<=TRAFFIC_CONFIG.maxKph));assert(avg>100&&avg<120&&sd>8&&sd<16,`preferred ${avg} ± ${sd} km/h`);assert(kph.some(v=>v<95)&&kph.some(v=>v>130));assert(new Set(preferred).size>850);

// Ten minutes: no two bodies ever overlap, lane changes happen and are always
// indicated first, and three cars never ride abreast for long.
const signalOn=new Map(fleet.filter(t=>t.signal).map(t=>[t.id,-10])),walls=new Map();let changes=0,unannounced=0,longest=0,slow=0,samples=0,speedSum=0,minimum=Infinity;const lanes=fleet.map(t=>t.lane),phases=fleet.map(t=>t.phase);
const occupied=t=>(t.phase===CHANGING?[t.lane,t.toLane]:[t.lane]).filter(l=>Math.abs(t.x-laneX(t.direction,l))<2.6).reduce((m,l)=>m|1<<l,0);
for(let frame=0;frame<12000;frame++){
 stepCircuitTraffic(fleet,[],.05);const now=frame*.05;
 for(const t of fleet){
  if(t.signal&&!signalOn.has(t.id))signalOn.set(t.id,now);if(!t.signal)signalOn.delete(t.id);
  if(t.phase===CHANGING&&phases[t.id]!==CHANGING&&(!t.signal||now-signalOn.get(t.id)<.9))unannounced++;phases[t.id]=t.phase;
  if(t.lane!==lanes[t.id]){changes++;lanes[t.id]=t.lane;}
  assert(Number.isFinite(t.speed)&&t.speed>=0&&t.acceleration>=-t.emergencyBrake-.001);
 }
 if(frame%20)continue;
 const seen=new Set();
 for(const direction of [1,-1]){
  const cars=fleet.filter(t=>t.direction===direction).map(t=>({t,p:wrapDistance(t.distance*direction),m:occupied(t)})).sort((a,b)=>a.p-b.p);
  for(let i=0;i<cars.length;i++){
   for(let j=1;j<4;j++){const o=cars[(i+j)%cars.length],dp=wrapDistance(o.p-cars[i].p);if(dp>=4.6)break;if(Math.abs(o.t.x-cars[i].t.x)<1.9)minimum=Math.min(minimum,dp-4.6);}
   let mask=0;const ids=[];for(let j=0;j<6;j++){const c=cars[(i+j)%cars.length];if(j&&wrapDistance(c.p-cars[i].p)>TRAFFIC_CONFIG.wallWindow)break;mask|=c.m;ids.push(c.t.id);if(mask===7){const key=ids.sort((a,b)=>a-b).join();seen.add(key);walls.set(key,(walls.get(key)||0)+1);longest=Math.max(longest,walls.get(key));break;}}
  }
 }
 for(const key of walls.keys())if(!seen.has(key))walls.delete(key);
 if(frame>=1200){samples++;for(const t of fleet){speedSum+=t.speed;if(t.speed<40/3.6)slow++;}}
}
assert.equal(minimum,Infinity,`cars overlapped by ${-minimum} m`);
assert.equal(unannounced,0,'every lane change is indicated first');
assert(changes>900*.15*10,`lane changes: ${changes}`);
assert(longest<=20,`a three-abreast wall lasted ${longest} s`);
const meanKph=speedSum/samples/TOTAL_TRAFFIC*3.6;assert(meanKph>78&&meanKph<110,`mean ${meanKph} km/h`);assert(slow/samples<TOTAL_TRAFFIC*.02,'no stop-and-go jams');
assert.deepEqual(fleet.map(t=>t.cruise),preferred,'drivers keep their own preferred speed');

// Fixed-step simulation: 30 Hz and 120 Hz callers see identical traffic.
const a=createCircuitTraffic(82),b=createCircuitTraffic(82);for(let i=0;i<600;i++)stepCircuitTraffic(a,[],1/30);for(let i=0;i<2400;i++)stepCircuitTraffic(b,[],1/120);
for(let i=0;i<a.length;i++){assert(Math.abs(a[i].distance-b[i].distance)<1e-7);assert.equal(a[i].lane,b[i].lane);assert.equal(a[i].x,b[i].x);}

// A stopped player ahead: the car behind brakes; traffic far away is untouched.
const c=createCircuitTraffic(19),d=createCircuitTraffic(19),car=c[0],blocker={x:car.x,distance:wrapDistance(car.distance+65),speed:0,heading:0};
const far=c.filter(t=>t.direction===car.direction).reduce((best,t)=>Math.abs(loopDelta(car.distance,t.distance))>Math.abs(loopDelta(car.distance,best.distance))?t:best);
let brakes=false;for(let i=0;i<180;i++){stepCircuitTraffic(c,[blocker],1/30);stepCircuitTraffic(d,[],1/30);brakes||=c[0].braking;}
assert(brakes);assert(c[0].speed<d[0].speed||c[0].lane!==d[0].lane||c[0].phase===SIGNALLING);assert.equal(c[far.id].speed,d[far.id].speed);
console.log(`PASS 3 lanes, 450 cars per direction, 10 minutes without overlaps, ${(changes/900/10).toFixed(2)} indicated lane changes per car-minute, longest wall ${longest} s, mean ${meanKph.toFixed(0)} km/h, player reaction and 30/120 Hz equivalence`);
