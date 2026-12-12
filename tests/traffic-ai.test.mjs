import assert from 'node:assert/strict';
import {createCircuitTraffic,stepCircuitTraffic,nearbyTraffic,advisorySpeed,TOTAL_TRAFFIC,LANES,laneX,CHANGING,SIGNALLING,KIND} from '../public/circuit-traffic.js';
import {TRAFFIC_CONFIG,LENGTHS} from '../public/traffic-config.js';
import {ROADS,CIRCUITS,BAYSHORE,wrapS,deltaS,sOnA,SAMPLES,PARTS,frame,roadIndex,sampleIndex} from '../public/track.js';
const fleet=createCircuitTraffic(735),preferred=fleet.map(t=>t.cruise);
assert.equal(TOTAL_TRAFFIC,1900);assert.equal(LANES,3);assert.equal(fleet.length,TOTAL_TRAFFIC);

// Three lanes, every vehicle on a lane centre or moving between two; faster
// drivers start further left; semis never use the fast lane.
const counts=[0,1,2].map(l=>fleet.filter(t=>t.lane===l).length);assert(counts.every(c=>c>200),`lane counts ${counts}`);
for(const t of fleet){assert(t.lane>=0&&t.lane<LANES);assert.equal(t.length,LENGTHS[t.kind]);if(t.phase===CHANGING){const a=laneX(t.lane),b=laneX(t.toLane);assert(t.x>=Math.min(a,b)&&t.x<=Math.max(a,b));}else assert.equal(t.x,laneX(t.lane));}
const cars=fleet.filter(t=>t.kind!==KIND.semi),mean=l=>{const c=cars.filter(t=>t.lane===l);return c.reduce((s,t)=>s+t.cruise,0)/c.length;};assert(mean(0)>mean(2),'faster drivers start in the passing lane');
assert.deepEqual([laneX(0),laneX(1),laneX(2)],[-3.7,0,3.7]);
const kinds=[0,1,2,3].map(k=>fleet.filter(t=>t.kind===k).length);assert(kinds[KIND.semi]>40&&kinds[KIND.pickup]>70&&kinds[KIND.hatch]>kinds[KIND.bmw],`kinds ${kinds}`);
// Preferred speeds spread like a real expressway: some dawdlers, some quick drivers; semis slower.
const kph=cars.map(t=>t.cruise*3.6),avg=kph.reduce((a,b)=>a+b,0)/kph.length,sd=Math.sqrt(kph.reduce((a,b)=>a+(b-avg)**2,0)/kph.length);
assert(preferred.every(v=>v*3.6>=TRAFFIC_CONFIG.minKph&&v*3.6<=TRAFFIC_CONFIG.maxKph));assert(avg>100&&avg<120&&sd>8&&sd<16,`preferred ${avg} ± ${sd} km/h`);assert(kph.some(v=>v<95)&&kph.some(v=>v>130));assert(new Set(preferred).size>TOTAL_TRAFFIC*.95);
assert(fleet.filter(t=>t.kind===KIND.semi).every(t=>t.cruise*3.6<=98));
// Drivers lift for the loops at each end (the quick ones, on a 320 m
// radius), and semis more than cars.
const loopMiddle=(PARTS.westLoop+ROADS[0].length)/2;assert(advisorySpeed(loopMiddle)*3.6<125&&advisorySpeed(loopMiddle,KIND.semi)<advisorySpeed(loopMiddle));assert(advisorySpeed(sOnA(7000))*3.6>140);

// Ten minutes: no two bodies ever overlap, lane changes happen and are always
// indicated first, semis stay out of the fast lane, and three vehicles never
// ride abreast for long. The loops at the ends are slow zones where
// everyone queues through at the same speed (the shoulder stays open), so
// walls are only counted on the expressway itself.
const open=s=>{const i=sampleIndex(s);if(SAMPLES.road[i]!==0)return true;const u=SAMPLES.u[i];return SAMPLES.part[i]<2&&u>300&&u<BAYSHORE.U-300;};
// How far b is ahead of a round a circuit of length L.
const ahead=(a,b,L)=>((b-a)%L+L)%L;
const signalOn=new Map(fleet.filter(t=>t.signal).map(t=>[t.id,-10])),walls=new Map();let changes=0,unannounced=0,longest=0,slow=0,samples=0,speedSum=0,minimum=Infinity,semiFast=0;const lanes=fleet.map(t=>t.lane),phases=fleet.map(t=>t.phase);
const occupied=t=>(t.phase===CHANGING?[t.lane,t.toLane]:[t.lane]).filter(l=>Math.abs(t.x-laneX(l))<2.6).reduce((m,l)=>m|1<<l,0);
for(let frame=0;frame<12000;frame++){
 stepCircuitTraffic(fleet,[],.05);const now=frame*.05;
 for(const t of fleet){
  if(t.signal&&!signalOn.has(t.id))signalOn.set(t.id,now);if(!t.signal)signalOn.delete(t.id);
  if(t.phase===CHANGING&&phases[t.id]!==CHANGING&&(!t.signal||now-signalOn.get(t.id)<.9))unannounced++;phases[t.id]=t.phase;
  if(t.lane!==lanes[t.id]){changes++;lanes[t.id]=t.lane;}
  if(t.kind===KIND.semi&&(t.lane===0||t.toLane===0))semiFast++;
  assert(Number.isFinite(t.speed)&&t.speed>=0&&t.acceleration>=-t.emergencyBrake-.001);
 }
 if(frame%20)continue;
 const seen=new Set();
 for(const road of CIRCUITS){const L=road.length,list=fleet.filter(t=>roadIndex(t.distance)===road.index).map(t=>({t,p:t.distance,m:occupied(t),r:Math.max(0,(t.length-4.6)/2)})).sort((a,b)=>a.p-b.p);
 for(let i=0;i<list.length;i++){
  for(let j=1;j<6;j++){const o=list[(i+j)%list.length],dp=ahead(list[i].p,o.p,L),need=(o.t.length+list[i].t.length)/2;if(dp>=10)break;if(dp<need&&Math.abs(o.t.x-list[i].t.x)<1.9)minimum=Math.min(minimum,dp-need);}
  let mask=0;const ids=[];for(let j=0;j<8;j++){const c=list[(i+j)%list.length];if(j&&ahead(list[i].p,c.p,L)-c.r-list[i].r>TRAFFIC_CONFIG.wallWindow)break;mask|=c.m;ids.push(c.t.id);if(mask===7&&open(list[i].p)){const key=ids.sort((a,b)=>a-b).join();seen.add(key);walls.set(key,(walls.get(key)||0)+1);longest=Math.max(longest,walls.get(key));break;}}
 }}
 for(const key of walls.keys())if(!seen.has(key))walls.delete(key);
 if(frame>=1200){samples++;for(const t of fleet){speedSum+=t.speed;if(t.speed<40/3.6)slow++;}}
}
assert.equal(minimum,Infinity,`vehicles overlapped by ${-minimum} m`);
assert.equal(unannounced,0,'every lane change is indicated first');
assert.equal(semiFast,0,'semis keep out of the fast lane');
assert(changes>TOTAL_TRAFFIC*.15*10,`lane changes: ${changes}`);
assert(longest<=20,`a three-abreast wall lasted ${longest} s`);
const meanKph=speedSum/samples/TOTAL_TRAFFIC*3.6;assert(meanKph>78&&meanKph<110,`mean ${meanKph} km/h`);assert(slow/samples<TOTAL_TRAFFIC*.02,'no stop-and-go jams');
assert.deepEqual(fleet.map(t=>t.cruise),preferred,'drivers keep their own preferred speed');

// Fixed-step simulation: 30 Hz and 120 Hz callers see identical traffic.
const a=createCircuitTraffic(82),b=createCircuitTraffic(82);for(let i=0;i<600;i++)stepCircuitTraffic(a,[],1/30);for(let i=0;i<2400;i++)stepCircuitTraffic(b,[],1/120);
for(let i=0;i<a.length;i++){assert(Math.abs(a[i].distance-b[i].distance)<1e-7);assert.equal(a[i].lane,b[i].lane);assert.equal(a[i].x,b[i].x);}

// A stopped player ahead: the car behind brakes; traffic far away is untouched.
const c=createCircuitTraffic(19),d=createCircuitTraffic(19),car=c.find(t=>t.kind!==KIND.semi&&t.speed>20),blocker={x:car.x,distance:wrapS(car.distance+65),speed:0,heading:0};
const far=c.reduce((best,t)=>Math.abs(deltaS(car.distance,t.distance))>Math.abs(deltaS(car.distance,best.distance))?t:best);
let brakes=false;for(let i=0;i<180;i++){stepCircuitTraffic(c,[blocker],1/30);stepCircuitTraffic(d,[],1/30);brakes||=c[car.id].braking;}
assert(brakes);assert(c[car.id].speed<d[car.id].speed||c[car.id].lane!==d[car.id].lane||c[car.id].phase===SIGNALLING);assert.equal(c[far.id].speed,d[far.id].speed);

// Drawing picks vehicles by where they are in the world: beside A the
// westbound carriageway B is right there, though half a lap away round the loop.
const viewer=sOnA(3800),near=nearbyTraffic(fleet,viewer,150,0);
assert(near.length>60&&near.length<=150);assert(near.some(t=>frame(t.distance).part===1),'the other carriageway is drawn');assert(near.every(t=>Number.isFinite(t.z)&&LENGTHS[t.kind]===t.length));
console.log(`PASS 3 lanes, ${TOTAL_TRAFFIC} vehicles (${kinds.join('/')} hatch/BMW/pickup/semi), 10 minutes without overlaps, ${(changes/TOTAL_TRAFFIC/10).toFixed(2)} indicated lane changes per vehicle-minute, longest wall ${longest} s, mean ${meanKph.toFixed(0)} km/h, player reaction and 30/120 Hz equivalence`);
