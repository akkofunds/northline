import {LOOP_LENGTH,wrapDistance,loopDelta} from './route.js';
import {TRAFFIC_CONFIG,driverProfile,laneX} from './traffic-config.js';
export {laneX};
export const FORWARD_TRAFFIC=TRAFFIC_CONFIG.vehiclesPerDirection,ONCOMING_TRAFFIC=FORWARD_TRAFFIC,TOTAL_TRAFFIC=FORWARD_TRAFFIC+ONCOMING_TRAFFIC,LANES=TRAFFIC_CONFIG.lanesPerDirection;
// Lane-change phases: cruising, indicating, moving across, indicator off.
export const CRUISING=0,SIGNALLING=1,CHANGING=2,SETTLING=3;
const LENGTH=TRAFFIC_CONFIG.length,WALL=TRAFFIC_CONFIG.wallWindow,HALF=LOOP_LENGTH/2,OVERLAP=2.6,LOOK=90,WALL_BRAKE=.8,WALL_SPEED=14,WARM_UP=400;
// Starting lane of an id (also used for old snapshots that carried no lane).
export function trafficLane(id){const direction=id<FORWARD_TRAFFIC?1:-1,lane=(direction>0?id:id-FORWARD_TRAFFIC)%LANES;return {lane,direction,x:laneX(direction,lane)};}
function seeded(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
// Each driver has their own random stream, so the host, the server and the
// tests replay the same decisions at any frame rate.
function chance(t){t.rng=(Math.imul(t.rng,1664525)+1013904223)>>>0;return t.rng/4294967296;}
const ease=u=>u*u*(3-2*u),easeRate=u=>6*u*(1-u);
// Intelligent Driver Model: free-road term and gap term. The defaults follow
// a real car; the wall check passes its own, shorter standstill and headway.
// After someone pulls in close in front, a driver accepts the shorter gap and
// lets it grow back over a few seconds (relax) instead of braking hard.
function idm(t,gap,leadSpeed,minimumGap=t.minimumGap,headway=t.headway*t.relax){
 const v=t.speed,desired=minimumGap+Math.max(0,v*headway+v*(v-leadSpeed)/(2*Math.sqrt(t.accelerationStrength*t.comfortableBrake)));
 return t.accelerationStrength*(1-Math.pow(v/Math.max(1,t.cruise),4)-Math.pow(desired/Math.max(.5,gap),2));
}

// Each carriageway keeps its cars ordered by position along the direction of
// travel, and one ordered list per lane. A car moving across is in both lanes.
const groupCache=new WeakMap();
function groups(fleet){let g=groupCache.get(fleet);if(!g){g=[1,-1].map(direction=>({direction,cars:fleet.filter(t=>t.direction===direction),lanes:Array.from({length:LANES},()=>[]),intent:Array.from({length:LANES},()=>[])}));groupCache.set(fleet,g);}return g;}
function order(g){
 const cars=g.cars;for(const t of cars)t.p=wrapDistance(t.distance*t.direction);
 for(let i=1;i<cars.length;i++){const t=cars[i];let j=i-1;while(j>=0&&cars[j].p>t.p){cars[j+1]=cars[j];j--;}cars[j+1]=t;}
 for(const lane of g.lanes)lane.length=0;for(const lane of g.intent)lane.length=0;
 // A car moving across counts in the lane it is entering from the moment it
 // starts (the drivers there see it coming) and in the lane it is leaving
 // while its body still overlaps it. Cars indicating or moving into a lane
 // are also listed as heading for it.
 for(const t of cars){t.slot=t.slot2=-1;if(t.phase===SIGNALLING||t.phase===CHANGING)g.intent[t.toLane].push(t);
  if(t.phase!==CHANGING){t.slot=g.lanes[t.lane].push(t)-1;continue;}
  if(Math.abs(t.x-laneX(t.direction,t.lane))<OVERLAP)t.slot=g.lanes[t.lane].push(t)-1;
  t.slot2=g.lanes[t.toLane].push(t)-1;}
}
const occupies=t=>(t.slot>=0?1<<t.lane:0)|(t.slot2>=0?1<<t.toLane:0);
// The nearest cars ahead and behind position p in an ordered lane (cyclic),
// left in aheadCar and behindCar. Results go in module variables so the
// per-car loops allocate nothing (no garbage-collection pauses mid-drive).
let aheadCar=null,behindCar=null;
function around(list,p,self){
 const n=list.length;aheadCar=behindCar=null;if(!n)return;let lo=0,hi=n;while(lo<hi){const m=(lo+hi)>>1;if(list[m].p<=p)lo=m+1;else hi=m;}
 aheadCar=list[lo%n];behindCar=list[(lo-1+n)%n];
 if(behindCar===self)behindCar=n>1?list[(lo-2+n)%n]:null;if(aheadCar===self)aheadCar=n>1?list[(lo+1)%n]:null;
}
// The car in front in an ordered lane: leaderCar, the gap to it (leadGap)
// and its speed (leadAt).
let leaderCar=null,leadGap=Infinity,leadAt=0;
function leaderIn(list,slot,t){const n=list.length;if(n<2){leaderCar=null;leadGap=Infinity;leadAt=t.cruise;return;}const lead=leaderCar=list[(slot+1)%n];leadGap=wrapDistance(lead.p-t.p)-LENGTH;leadAt=lead.speed;}
const playerSpeed=(p,t)=>Math.max(0,(p.speed||0)*Math.cos(p.heading||0)*t.direction);

// Never three abreast: would this car, in the target lane, sit within one
// short window together with a car in each of the other lanes?
// Offsets (ahead positive, behind negative) of the nearest car within WALL in
// each of the two other lanes; NaN where there is none.
function wallAfter(g,t,target){
 let a0=NaN,b0=NaN,a1=NaN,b1=NaN,k=0;
 for(let lane=0;lane<LANES;lane++){if(lane===target)continue;around(g.lanes[lane],t.p,t);let a=NaN,b=NaN;
  if(aheadCar&&aheadCar!==t){const d=wrapDistance(aheadCar.p-t.p);if(d<WALL)a=d;}
  if(behindCar&&behindCar!==t){const d=wrapDistance(t.p-behindCar.p);if(d<WALL)b=-d;}
  if(a!==a&&b!==b)return false;
  if(k===0){a0=a;b0=b;}else if(k===1){a1=a;b1=b;}k++;}
 return abreast(a0,a1)||abreast(a0,b1)||abreast(b0,a1)||abreast(b0,b1);
}
const abreast=(a,b)=>a===a&&b===b&&Math.max(0,a,b)-Math.min(0,a,b)<WALL;
// The first index in an ordered lane strictly ahead of position p.
function firstAhead(list,p){let lo=0,hi=list.length;while(lo<hi){const m=(lo+hi)>>1;if(list[m].p<=p)lo=m+1;else hi=m;}return lo;}
// Never three abreast. Walking ahead through the lanes this car is not in,
// every close pair (one car per lane, within WALL of each other) closes the
// road from WALL behind its front car: the car behind both holds back there,
// and if a wall has formed anyway, the rearmost car is the one that drops
// back. Returns the distance to that point (negative inside a wall) and sets
// wallSpeed to the speed of the car that sets it; Infinity when clear.
let wallSpeed=0;
function wallAhead(g,t,mask,range=LOOK){
 let A=null,B=null;for(let lane=0;lane<LANES;lane++)if(!(mask>>lane&1)){if(A)B=g.lanes[lane];else A=g.lanes[lane];}
 if(!A||!A.length)return Infinity;
 if(!B){const c=A[firstAhead(A,t.p)%A.length],d=wrapDistance(c.p-t.p);if(c===t||d>range)return Infinity;wallSpeed=c.speed;return d-WALL;}
 if(!B.length)return Infinity;
 const i=firstAhead(A,t.p),j=firstAhead(B,t.p);let a=0,b=0,lastA=-Infinity,lastB=-Infinity;
 while(a<A.length||b<B.length){
  const ca=a<A.length?A[(i+a)%A.length]:null,cb=b<B.length?B[(j+b)%B.length]:null,da=ca?wrapDistance(ca.p-t.p):Infinity,db=cb?wrapDistance(cb.p-t.p):Infinity;
  if(Math.min(da,db)>range)return Infinity;
  if(da<=db){if(ca!==t){if(da-lastB<WALL){wallSpeed=ca.speed;return da-WALL;}lastA=da;}a++;}
  else{if(cb!==t){if(db-lastA<WALL){wallSpeed=cb.speed;return db-WALL;}lastB=db;}b++;}
 }
 return Infinity;
}
// Acceleration towards the point where a wall would start. The window already
// keeps the cars apart, so there is no standstill gap and only a short
// headway; inside a wall the rearmost car just lifts off gently, so dropping
// back never sends a shock wave down its lane. Queues (slow traffic) are left
// alone: there the cars are bunched anyway and holding back would only cut
// how fast a queue drains.
function wallAcceleration(t,gap,speed){
 if(t.speed<WALL_SPEED||speed<WALL_SPEED)return Infinity;
 return gap<=0?-WALL_BRAKE:Math.max(-WALL_BRAKE,idm(t,gap,speed,0,.15));
}

// Braking needed to stop closing on a car ahead before the gap is down to 2 m.
const brakeNeeded=(closing,gap)=>closing<=0?0:closing*closing/(2*Math.max(.1,gap-2));
// MOBIL-style lane choice: the gain in this driver's acceleration, part of the
// gain or loss of the car they would pull in front of, and a keep-right bias.
// -Infinity when unsafe. Like real drivers, they take about half a second of
// space ahead and behind, as long as nobody has to brake hard for it; never
// with a player closing fast, and never into the last gap through.
function laneAdvantage(g,t,target,players,accNow,freed=0){
 // Someone from the far side is already indicating into or entering this lane here.
 for(const o of g.intent[target])if(o!==t&&o.lane!==t.lane&&Math.abs(loopDelta(o.p,t.p))<28)return -Infinity;
 around(g.lanes[target],t.p,t);const ahead=aheadCar,behind=behindCar,x=laneX(t.direction,target);
 let gap=ahead?wrapDistance(ahead.p-t.p)-LENGTH:Infinity,leadSpeed=ahead?ahead.speed:t.cruise;
 for(const p of players){if(Math.abs(p.x-x)>2.6)continue;const d=wrapDistance((p.distance-t.distance)*t.direction),ps=playerSpeed(p,t);
  if(d<HALF){if(d-LENGTH<gap){gap=d-LENGTH;leadSpeed=ps;}}else if(LOOP_LENGTH-d-LENGTH<8+Math.max(0,ps-t.speed)*3)return -Infinity;}
 if(gap<2+t.speed*.45||brakeNeeded(t.speed-leadSpeed,gap)>2)return -Infinity;
 // The speed this car will be doing a couple of seconds from now if it is
 // slowing: nobody pulls in front of someone and then brakes hard on them.
 const soon=Math.max(0,t.speed+Math.min(0,t.acceleration)*2);
 let polite=0;
 if(behind){const back=wrapDistance(t.p-behind.p)-LENGTH;if(back<2+behind.speed*.4||brakeNeeded(behind.speed-soon,back)>2)return -Infinity;
  polite=Math.max(-4,idm(behind,back,t.speed))-idm(behind,behind.gap,behind.leadSpeed);}
 if(wallAfter(g,t,target))return -Infinity;
 let acc=idm(t,gap,leadSpeed);const wall=wallAhead(g,t,1<<target);if(wall<Infinity)acc=Math.min(acc,wallAcceleration(t,wall,wallSpeed));
 return acc-accNow+t.politeness*(polite+freed)+(target>t.lane?t.keepRight:-t.keepRight);
}

// Seeded starting layout. Each driver picks a lane at random, weighted so
// faster drivers tend to start further left; then every lane gets its own
// irregular spacing (at least 26 m apart, bunched into groups with open
// stretches between), so the lanes are not in step with each other.
function place(cars,rnd){
 const lanes=Array.from({length:LANES},()=>[]);
 for(const car of cars){
  const q=Math.max(0,Math.min(1,(car.cruise*3.6-TRAFFIC_CONFIG.minKph)/(TRAFFIC_CONFIG.maxKph-TRAFFIC_CONFIG.minKph))),want=[.12+.6*q,.36,.52-.4*q];
  let r=rnd()*(want[0]+want[1]+want[2]),lane=0;while(lane<LANES-1&&r>want[lane]){r-=want[lane];lane++;}lanes[lane].push(car);
 }
 lanes.forEach((list,lane)=>{
  const minimum=26,weights=list.map(()=>{const r=rnd();return r<.3?rnd()*.4:r<.75?.4+rnd():1.4+rnd()*3;}),sum=weights.reduce((a,b)=>a+b,0),spare=LOOP_LENGTH-minimum*list.length;
  let s=rnd()*LOOP_LENGTH;
  list.forEach((car,i)=>{car.lane=lane;car.x=laneX(car.direction,lane);car.distance=wrapDistance(s*car.direction);s+=minimum+weights[i]/sum*spare;});
 });
}
export function createCircuitTraffic(seed=1){
 const rnd=seeded(seed);
 const fleet=Array.from({length:TOTAL_TRAFFIC},(_,id)=>{const direction=id<FORWARD_TRAFFIC?1:-1,color=rnd()<.8?Math.floor(rnd()*4):4+Math.floor(rnd()*4),model=rnd()<.2?1:0;
  return {id,direction,lane:0,x:0,vx:0,toLane:-1,laneT:0,phase:CRUISING,phaseClock:0,signal:0,decisionClock:rnd()*2,cooldown:rnd()*3,distance:0,speed:0,acceleration:0,targetAcceleration:0,reactionClock:rnd()*.5,wallGap:Infinity,followAcceleration:0,relax:1,leader:-1,age:0,travel:0,generation:0,color,model,braking:false,rng:(Math.imul(seed|0,2654435761)^Math.imul(id+1,40503)^0x9e3779b9)>>>0||1,...driverProfile(rnd,model)};});
 for(const g of groups(fleet))place(g.cars,rnd);
 fleet.seed=seed;fleet.accumulator=0;
 for(const g of groups(fleet)){order(g);for(const t of g.cars){leaderIn(g.lanes[t.lane],t.slot,t);const gap=leadGap;t.speed=Math.min(t.cruise,Math.max(0,(gap-t.minimumGap)/t.headway));t.gap=gap;t.leadSpeed=t.speed;}}
 // Let the traffic drive for 40 s before anyone sees it, so it starts settled
 // into natural groups with nobody side by side across the road.
 for(let i=0;i<WARM_UP;i++)tick(fleet,[],.1);for(const t of fleet){t.age=0;t.travel=0;}
 return fleet;
}
function tick(fleet,players,dt){
 const all=groups(fleet),claims=[];
 for(const g of all)order(g);
 // Car following: the nearer leader of each lane the car occupies, or a player.
 for(const g of all)for(const t of g.cars){
  let gap=Infinity,leadSpeed=t.cruise,lead=-1;
  if(t.slot>=0){leaderIn(g.lanes[t.lane],t.slot,t);gap=leadGap;leadSpeed=leadAt;lead=leaderCar?leaderCar.id:-1;}
  if(t.slot2>=0){leaderIn(g.lanes[t.toLane],t.slot2,t);if(leadGap<gap){gap=leadGap;leadSpeed=leadAt;lead=leaderCar?leaderCar.id:-1;}}
  for(const p of players){const d=wrapDistance((p.distance-t.distance)*t.direction)-LENGTH;if(Math.abs(p.x-t.x)<2.2&&d<gap){gap=d;leadSpeed=playerSpeed(p,t);lead=-2;}}
  // A new car close in front: accept the gap for now, then let it grow back.
  if(lead!==t.leader){if(lead>=0&&gap<t.gap&&t.speed>5)t.relax=Math.min(t.relax,Math.max(.25,(gap-t.minimumGap)/(t.speed*t.headway)));t.leader=lead;}
  t.relax=Math.min(1,t.relax+dt*.1);
  t.gap=gap;t.leadSpeed=leadSpeed;t.closingSpeed=t.speed-leadSpeed;t.reactionClock-=dt;
  const stopping=t.speed*t.speed/(2*t.emergencyBrake)-leadSpeed*leadSpeed/(2*t.emergencyBrake),emergency=gap<t.minimumGap+Math.max(0,stopping)+Math.max(0,t.closingSpeed)*.2;
  if(t.reactionClock<=0||emergency){let acc=idm(t,gap,leadSpeed);const wall=wallAhead(g,t,occupies(t));t.wallGap=wall;
   if(wall<Infinity)acc=Math.min(acc,wallAcceleration(t,wall,wallSpeed));
   t.followAcceleration=acc;
   // Still indicating after the signal time: ease off to drop into a gap.
   if(t.phase===SIGNALLING&&t.phaseClock<0)acc=Math.min(acc,-.4);
   t.targetAcceleration=Math.max(-t.comfortableBrake,Math.min(t.accelerationStrength,acc));t.reactionClock=t.reactionTime;}
  if(emergency)t.acceleration=-t.emergencyBrake;
  else{const response=t.targetAcceleration>=0?t.throttleResponse:t.speedResponse;t.acceleration+=(t.targetAcceleration-t.acceleration)*(1-Math.exp(-dt/response));}
  t.nextSpeed=Math.max(0,t.speed+t.acceleration*dt);t.braking=t.acceleration<-.3;t.age+=dt;
 }
 // Lane changes: decide now and then, indicate, check again, move across.
 for(const g of all)for(const t of g.cars){
  if(t.phase===CRUISING){t.cooldown-=dt;t.decisionClock-=dt;
   if(t.decisionClock<=0){t.decisionClock=t.patience*(.6+.8*chance(t));
    if(t.cooldown<=0&&t.speed>8&&t.acceleration>-1.5){const now=t.followAcceleration??idm(t,t.gap,t.leadSpeed);let best=-1,score=.1;
     // Moving over also frees the driver behind, who may be held up by this one.
     const list=g.lanes[t.lane],n=list.length;let freed=0;
     if(t.slot>=0&&n>2){const back=list[(t.slot-1+n)%n],front=list[(t.slot+1)%n];if(back.leader===t.id&&back!==front)freed=Math.min(2,Math.max(0,idm(back,wrapDistance(front.p-back.p)-LENGTH,front.speed)-idm(back,back.gap,back.leadSpeed)));}
     for(const target of [t.lane-1,t.lane+1]){if(target<0||target>=LANES)continue;const value=laneAdvantage(g,t,target,players,now,freed);if(value>score){score=value;best=target;}}
     if(best>=0){t.phase=SIGNALLING;t.toLane=best;t.signal=best<t.lane?-1:1;t.phaseClock=t.signalTime;}}}}
  else if(t.phase===SIGNALLING){t.phaseClock-=dt;
   if(t.phaseClock<=0){
    const clear=t.acceleration>-1.5&&laneAdvantage(g,t,t.toLane,players,t.followAcceleration??idm(t,t.gap,t.leadSpeed))>-.2&&!claims.some(c=>c.g===g&&c.lane===t.toLane&&Math.abs(loopDelta(c.p,t.p))<30);
    if(clear){t.phase=CHANGING;t.laneT=0;claims.push({g,lane:t.toLane,p:t.p});}
    else if(t.phaseClock<-4){t.phase=CRUISING;t.signal=0;t.toLane=-1;t.cooldown=2+2*chance(t);}}}
  else if(t.phase===CHANGING){t.laneT=Math.min(1,t.laneT+dt/t.changeTime);if(t.laneT>=1){t.lane=t.toLane;t.toLane=-1;t.laneT=0;t.phase=SETTLING;t.phaseClock=.5;}}
  else if(t.phase===SETTLING){t.phaseClock-=dt;if(t.phaseClock<=0){t.phase=CRUISING;t.signal=0;t.cooldown=3+4*chance(t);}}
 }
 for(const t of fleet){const travel=(t.speed+t.nextSpeed)*.5*dt;t.speed=t.nextSpeed;t.distance=wrapDistance(t.distance+travel*t.direction);t.travel+=travel;
  if(t.phase===CHANGING){const a=laneX(t.direction,t.lane),b=laneX(t.direction,t.toLane);t.x=a+(b-a)*ease(t.laneT);t.vx=(b-a)*easeRate(t.laneT)/t.changeTime;}else{t.x=laneX(t.direction,t.lane);t.vx=0;}
  // Reuse a completed lap's unseen driver without teleporting the physical car.
  // Never change a visible driver's preferred speed or move it to clear a gap.
  if(players.length&&t.age>240&&t.travel>LOOP_LENGTH&&players.every(p=>Math.abs(loopDelta(p.distance,t.distance))>1400)){
   const rnd=seeded((fleet.seed||1)^Math.imul(t.id+1,7919)^Math.imul(++t.generation,104729));Object.assign(t,driverProfile(rnd,t.model));t.age=0;t.travel=0;t.reactionClock=0;
  }
 }
}
export function stepCircuitTraffic(fleet,players,dt){fleet.accumulator=(fleet.accumulator||0)+Math.min(.25,Math.max(0,dt));while(fleet.accumulator+1e-9>=TRAFFIC_CONFIG.step){tick(fleet,players,TRAFFIC_CONFIG.step);fleet.accumulator-=TRAFFIC_CONFIG.step;}}
// The cars around a position, nearest first (ahead weighted), as light copies.
export function nearbyTraffic(fleet,distance,count=96){
 const picks=[];for(const t of fleet){const z=loopDelta(distance,t.distance);if(z<TRAFFIC_CONFIG.renderBehind&&z> -TRAFFIC_CONFIG.renderAhead)picks.push({t,z,rank:Math.abs(z)-(z<0?100:0)});}
 picks.sort((a,b)=>a.rank-b.rank);
 return picks.slice(0,count).map(({t,z})=>({id:t.id,direction:t.direction,lane:t.lane,x:t.x,vx:t.vx||0,signal:t.signal||0,distance:t.distance,speed:t.speed,color:t.color,model:t.model,braking:t.braking,cruise:t.cruise,acceleration:t.acceleration,gap:t.gap,z}));
}
