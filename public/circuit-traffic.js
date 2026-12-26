import {inCity,GRAND,CIRCUITS,ROADS,ROAD_SAMPLES,LANES,SAMPLES as T,frame,deckPoint,roadIndex,sampleIndex} from './track.js';
import {TRAFFIC_CONFIG,KIND,LENGTHS,driverProfile,pickKind,laneX} from './traffic-config.js';
export {laneX,LANES,KIND};
// Traffic on each circuit, everybody driving the same way round it: on the
// Bayshore the far part of the loop is the other carriageway, so the
// oncoming traffic is the same fleet coming back; the Inner Ring is one way.
// The ramps carry only the players. One fleet holds every vehicle; each
// knows its circuit (road) and keeps its global distance on it.
export const TOTAL_TRAFFIC=TRAFFIC_CONFIG.vehicles;
// The circuits and their share of the fleet (by length).
const descriptors=roads=>roads.map(r=>({road:r.index,start:r.start,length:r.length,S:ROAD_SAMPLES[r.index]}));
const CIRCUIT=descriptors(CIRCUITS),GRAND_LOOP=descriptors([GRAND]);
const TOTAL_LENGTH=CIRCUIT.reduce((sum,c)=>sum+c.length,0);
export const circuitShare=count=>{let left=count;return CIRCUIT.map((c,i)=>{const n=i===CIRCUIT.length-1?left:Math.round(count*c.length/TOTAL_LENGTH);left-=n;return n;});};
// Lane-change phases: cruising, indicating, moving across, settling.
export const CRUISING=0,SIGNALLING=1,CHANGING=2,SETTLING=3;
// Players (and race rivals) as the traffic sees them: the BMW.
export const PLAYER_LENGTH=4.79;
const WALL=TRAFFIC_CONFIG.wallWindow,OVERLAP=2.6,LOOK=90,WALL_BRAKE=.8,WALL_SPEED=14,WARM_UP=400;
// The circuit being worked on: its length and half, its samples. Positions
// (t.p) are local distances round it; fwd wraps a difference forward
// round it and delta takes the shortest way.
let C=CIRCUIT[0],LOOP=C.length,HALF=LOOP/2;
const use=c=>{C=c;LOOP=c.length;HALF=LOOP/2;};
const fwd=d=>((d%LOOP)+LOOP)%LOOP,delta=(a,b)=>((a-b+LOOP*1.5)%LOOP+LOOP)%LOOP-LOOP/2;
function seeded(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
// Each driver has their own random stream, so the host, the server and the
// tests replay the same decisions at any frame rate.
function chance(t){t.rng=(Math.imul(t.rng,1664525)+1013904223)>>>0;return t.rng/4294967296;}
const ease=u=>u*u*(3-2*u),easeRate=u=>6*u*(1-u);

// Advisory speed along the loop: what a driver takes each bend at (lateral
// acceleration in m/s2), carried back along the road at the rate they slow
// for it, so drivers lift before a bend, not in it. Cars, then semis.
function curveLimit(S,lateral,brake){
 const n=S.count,v=new Float32Array(n);
 for(let i=0;i<n;i++)v[i]=Math.min(80,Math.sqrt(lateral/Math.max(1e-5,Math.abs(S.k[i]))));
 for(let pass=0;pass<2;pass++)for(let i=n-1;i>=0;i--){if(!S.closed&&i===n-1)continue;const next=v[(i+1)%n],limit=Math.sqrt(next*next+2*brake*S.step);if(v[i]>limit)v[i]=limit;}
 return v;
}
const LIMITS=ROAD_SAMPLES.map(S=>[curveLimit(S,3.3,1.1),curveLimit(S,2.3,.7)]);
for(const c of [...CIRCUIT,...GRAND_LOOP])c.limits=LIMITS[c.road];
// Any road, any global distance.
export const advisorySpeed=(s,kind=0)=>{const i=sampleIndex(s),r=T.road[i];return LIMITS[r][kind===KIND.semi?1:0][i-ROADS[r].i0];};
// Grade resistance a driver feels on a climb (m/s2 per unit grade): a laden
// semi slows on the long ramps, a car barely notices.
const CLIMB=[.8,.7,1.4,5.4];

// Intelligent Driver Model: free-road term and gap term. The defaults follow
// a real car; the wall check passes its own, shorter standstill and headway.
// After someone pulls in close in front, a driver accepts the shorter gap and
// lets it grow back over a few seconds (relax) instead of braking hard.
function idm(t,gap,leadSpeed,minimumGap=t.minimumGap,headway=t.headway*t.relax){
 const v=t.speed,desired=minimumGap+Math.max(0,v*headway+v*(v-leadSpeed)/(2*Math.sqrt(t.accelerationStrength*t.comfortableBrake)));
 return t.accelerationStrength*(1-Math.pow(v/Math.max(1,t.v0),4)-Math.pow(desired/Math.max(.5,gap),2))-t.climb;
}
// Bumper-to-bumper gap from t back to a car whose centre is d ahead.
const between=(d,a,b)=>d-(a.length+b.length)/2;

// The fleet keeps its cars ordered by position round the loop, and one
// ordered list per lane. A car moving across is in both lanes.
const orders=new WeakMap();
// One group per circuit: its cars ordered round it, and one ordered list per lane.
function groupsOf(fleet){let gs=orders.get(fleet);if(!gs){gs=(fleet[0]?.road===GRAND.index?GRAND_LOOP:CIRCUIT).map(c=>({c,cars:fleet.filter(t=>t.road===c.road),lanes:Array.from({length:LANES},()=>[]),intent:Array.from({length:LANES},()=>[])}));orders.set(fleet,gs);}return gs;}
function order(g){
 const cars=g.cars,start=g.c.start;for(const t of cars)t.p=t.distance-start;
 for(let i=1;i<cars.length;i++){const t=cars[i];let j=i-1;while(j>=0&&cars[j].p>t.p){cars[j+1]=cars[j];j--;}cars[j+1]=t;}
 for(const lane of g.lanes)lane.length=0;for(const lane of g.intent)lane.length=0;
 // A car moving across counts in the lane it is entering from the moment it
 // starts (the drivers there see it coming) and in the lane it is leaving
 // while its body still overlaps it. Cars indicating or moving into a lane
 // are also listed as heading for it.
 for(const t of cars){t.slot=t.slot2=-1;if(t.phase===SIGNALLING||t.phase===CHANGING)g.intent[t.toLane].push(t);
  if(t.phase!==CHANGING){t.slot=g.lanes[t.lane].push(t)-1;continue;}
  if(Math.abs(t.x-laneX(t.lane))<OVERLAP)t.slot=g.lanes[t.lane].push(t)-1;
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
function leaderIn(list,slot,t){const n=list.length;if(n<2){leaderCar=null;leadGap=Infinity;leadAt=t.v0;return;}const lead=leaderCar=list[(slot+1)%n];leadGap=between(fwd(lead.p-t.p),lead,t);leadAt=lead.speed;}
const playerSpeed=p=>Math.max(0,(p.speed||0)*Math.cos(p.heading||0));
const PLAYER={length:PLAYER_LENGTH};

// Never three abreast. Every car is an interval along the road (a semi is
// long), and three cars, one per lane, form a wall when a single short window
// touches all three. Would this car, moved to the target lane, make one with
// the nearest cars in the other two lanes?
const abreast=(rt,da,ra,db,rb)=>da===da&&db===db&&Math.max(-rt,da-ra,db-rb)-Math.min(rt,da+ra,db+rb)<WALL;
function wallAfter(g,t,target){
 let a0=NaN,b0=NaN,a1=NaN,b1=NaN,ra0=0,rb0=0,ra1=0,rb1=0,k=0;const rt=t.reach;
 for(let lane=0;lane<LANES;lane++){if(lane===target)continue;around(g.lanes[lane],t.p,t);let a=NaN,b=NaN,ra=0,rb=0;
  if(aheadCar&&aheadCar!==t){const d=fwd(aheadCar.p-t.p);if(d-aheadCar.reach-rt<WALL){a=d;ra=aheadCar.reach;}}
  if(behindCar&&behindCar!==t){const d=fwd(t.p-behindCar.p);if(d-behindCar.reach-rt<WALL){b=-d;rb=behindCar.reach;}}
  if(a!==a&&b!==b)return false;
  if(k===0){a0=a;b0=b;ra0=ra;rb0=rb;}else{a1=a;b1=b;ra1=ra;rb1=rb;}k++;}
 return abreast(rt,a0,ra0,a1,ra1)||abreast(rt,a0,ra0,b1,rb1)||abreast(rt,b0,rb0,a1,ra1)||abreast(rt,b0,rb0,b1,rb1);
}
// Two cars in different lanes close enough to close the road with a third.
const close=(d1,r1,d2,r2)=>Math.max(d1-r1,d2-r2)-Math.min(d1+r1,d2+r2)<WALL;
// The first index in an ordered lane strictly ahead of position p.
function firstAhead(list,p){let lo=0,hi=list.length;while(lo<hi){const m=(lo+hi)>>1;if(list[m].p<=p)lo=m+1;else hi=m;}return lo;}
// Walking ahead through the lanes this car is not in, every close pair (one
// car per lane) closes the road from WALL behind the pair: the car behind
// both holds back there, and if a wall has formed anyway, the rearmost car is
// the one that drops back. Returns the distance to that point (negative
// inside a wall) and sets wallSpeed to the speed of the car that sets it;
// Infinity when clear.
let wallSpeed=0;
function wallAhead(g,t,mask,range=LOOK){
 let A=null,B=null;for(let lane=0;lane<LANES;lane++)if(!(mask>>lane&1)){if(A)B=g.lanes[lane];else A=g.lanes[lane];}
 if(!A||!A.length)return Infinity;const rt=t.reach;
 if(!B){const c=A[firstAhead(A,t.p)%A.length],d=fwd(c.p-t.p);if(c===t||d>range)return Infinity;wallSpeed=c.speed;return d-c.reach-rt-WALL;}
 if(!B.length)return Infinity;
 const i=firstAhead(A,t.p),j=firstAhead(B,t.p);let a=0,b=0,lastA=null,lastB=null,dA=0,dB=0;
 while(a<A.length||b<B.length){
  const ca=a<A.length?A[(i+a)%A.length]:null,cb=b<B.length?B[(j+b)%B.length]:null,da=ca?fwd(ca.p-t.p):Infinity,db=cb?fwd(cb.p-t.p):Infinity;
  if(Math.min(da,db)>range)return Infinity;
  if(da<=db){if(ca!==t){if(lastB&&close(da,ca.reach,dB,lastB.reach)){wallSpeed=ca.speed;return Math.max(da-ca.reach,dB-lastB.reach)-rt-WALL;}lastA=ca;dA=da;}a++;}
  else{if(cb!==t){if(lastA&&close(db,cb.reach,dA,lastA.reach)){wallSpeed=cb.speed;return Math.max(db-cb.reach,dA-lastA.reach)-rt-WALL;}lastB=cb;dB=db;}b++;}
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
// with a player closing fast, and never into the last gap through. Semis
// stay out of the fast lane.
function laneAdvantage(g,t,target,players,accNow,freed=0){
 if(target===0&&t.kind===KIND.semi)return -Infinity;
 // Someone from the far side is already indicating into or entering this lane here.
 for(const o of g.intent[target])if(o!==t&&o.lane!==t.lane&&Math.abs(delta(o.p,t.p))<28+o.reach+t.reach)return -Infinity;
 around(g.lanes[target],t.p,t);const ahead=aheadCar,behind=behindCar,x=laneX(target);
 let gap=ahead?between(fwd(ahead.p-t.p),ahead,t):Infinity,leadSpeed=ahead?ahead.speed:t.v0;
 for(const p of players){if(Math.abs(p.x-x)>2.6)continue;const d=fwd(p.distance-t.p),ps=playerSpeed(p),room=between(d<HALF?d:LOOP-d,PLAYER,t);
  if(d<HALF){if(room<gap){gap=room;leadSpeed=ps;}}else if(room<8+Math.max(0,ps-t.speed)*3)return -Infinity;}
 if(gap<2+t.speed*.45||brakeNeeded(t.speed-leadSpeed,gap)>2)return -Infinity;
 // The speed this car will be doing a couple of seconds from now if it is
 // slowing: nobody pulls in front of someone and then brakes hard on them.
 const soon=Math.max(0,t.speed+Math.min(0,t.acceleration)*2);
 let polite=0;
 if(behind){const back=between(fwd(t.p-behind.p),behind,t);if(back<2+behind.speed*.4||brakeNeeded(behind.speed-soon,back)>2)return -Infinity;
  polite=Math.max(-4,idm(behind,back,t.speed))-idm(behind,behind.gap,behind.leadSpeed);}
 if(wallAfter(g,t,target))return -Infinity;
 let acc=idm(t,gap,leadSpeed);const wall=wallAhead(g,t,1<<target);if(wall<Infinity)acc=Math.min(acc,wallAcceleration(t,wall,wallSpeed));
 return acc-accNow+t.politeness*(polite+freed)+(target>t.lane?t.keepRight:-t.keepRight);
}

// Seeded starting layout. Each driver picks a lane at random, weighted so
// faster drivers tend to start further left and semis keep right; then every
// lane gets its own irregular spacing (at least 26 m between bumpers, bunched
// into groups with open stretches between), so the lanes are not in step.
function place(cars,rnd,c){
 const lanes=Array.from({length:LANES},()=>[]);
 for(const car of cars){
  const q=Math.max(0,Math.min(1,(car.cruise*3.6-TRAFFIC_CONFIG.minKph)/(TRAFFIC_CONFIG.maxKph-TRAFFIC_CONFIG.minKph))),want=car.kind===KIND.semi?[0,.3,.7]:[.12+.6*q,.36,.52-.4*q];
  let r=rnd()*(want[0]+want[1]+want[2]),lane=0;while(lane<LANES-1&&r>=want[lane]){r-=want[lane];lane++;}lanes[lane].push(car);
 }
 lanes.forEach((list,lane)=>{
  const minimum=26,used=list.reduce((sum,car)=>sum+car.length+minimum,0),weights=list.map(()=>{const r=rnd();return r<.3?rnd()*.4:r<.75?.4+rnd():1.4+rnd()*3;}),sum=weights.reduce((a,b)=>a+b,0),spare=Math.max(0,c.length-used);
  let s=rnd()*c.length;
  list.forEach((car,i)=>{car.lane=lane;car.x=laneX(lane);car.road=c.road;s+=car.length/2;car.distance=c.start+fwd(s);s+=car.length/2+minimum+weights[i]/sum*spare;});
 });
}
function vehicle(id,seed,rnd){
 const kind=pickKind(rnd),color=rnd()<.8?Math.floor(rnd()*4):4+Math.floor(rnd()*4),length=LENGTHS[kind];
 return {id,kind,length,reach:Math.max(0,(length-4.6)/2),lane:0,x:0,vx:0,toLane:-1,laneT:0,phase:CRUISING,phaseClock:0,signal:0,decisionClock:rnd()*2,cooldown:rnd()*3,distance:0,speed:0,acceleration:0,targetAcceleration:0,reactionClock:rnd()*.5,wallGap:Infinity,followAcceleration:0,relax:1,leader:-1,age:0,travel:0,generation:0,color,braking:false,v0:0,climb:0,
  rng:(Math.imul(seed|0,2654435761)^Math.imul(id+1,40503)^0x9e3779b9)>>>0||1,...driverProfile(rnd,kind)};
}
export const createLoopTraffic=(seed=1,count=TOTAL_TRAFFIC)=>createCircuitTraffic(seed,count,true);
export function createCircuitTraffic(seed=1,count=TOTAL_TRAFFIC,grand=false){
 const rnd=seeded(seed),fleet=Array.from({length:count},(_,id)=>vehicle(id,seed,rnd));
 if(grand){use(GRAND_LOOP[0]);place(fleet,rnd,GRAND_LOOP[0]);}
 else{let first=0;circuitShare(count).forEach((n,k)=>{use(CIRCUIT[k]);place(fleet.slice(first,first+n),rnd,CIRCUIT[k]);first+=n;});}
 fleet.seed=seed;fleet.accumulator=0;fleet.time=0;
 for(const g of groupsOf(fleet)){use(g.c);order(g);
  for(const t of g.cars){t.v0=Math.min(t.cruise,advisorySpeed(t.distance,t.kind));leaderIn(g.lanes[t.lane],t.slot,t);const gap=leadGap;t.speed=Math.min(t.v0,Math.max(0,(gap-t.minimumGap)/t.headway));t.gap=gap;t.leadSpeed=t.speed;}}
 // Let the traffic drive for 40 s before anyone sees it, so it starts settled
 // into natural groups with nobody side by side across the road.
 for(let i=0;i<WARM_UP;i++)tick(fleet,[],.1);for(const t of fleet){t.age=0;t.travel=0;}
 return fleet;
}
// Players as one circuit's traffic sees them: on it, at local distances.
const ON=[];
function playersOn(c,players){ON.length=0;for(const p of players)if(roadIndex(p.distance)===c.road)ON.push({distance:p.distance-c.start,x:p.x,speed:p.speed,heading:p.heading});return ON;}
// Where each player is in the world, for leaving visible drivers alone.
const SEEN=[];
function tick(fleet,players,dt){
 fleet.time=(fleet.time||0)+dt;
 SEEN.length=0;for(const p of players){const q=roughPosition(p.distance,p.x||0,{});SEEN.push(q);}
 for(const g of groupsOf(fleet)){use(g.c);tickCircuit(fleet,g,playersOn(g.c,players),dt);}
}
function tickCircuit(fleet,g,players,dt){
 const claims=[],S=C.S,limitsOf=C.limits;
 order(g);
 // Car following: the nearer leader of each lane the car occupies, or a player.
 for(const t of g.cars){
  const i=Math.floor(t.p/S.step)%S.count,limits=limitsOf[t.kind===KIND.semi?1:0];
  t.v0=Math.min(t.cruise*(1+.035*Math.sin(t.wobble+fleet.time*t.wobbleRate)),limits[i]);t.climb=Math.max(0,S.g[i])*CLIMB[t.kind];
  let gap=Infinity,leadSpeed=t.v0,lead=-1;
  if(t.slot>=0){leaderIn(g.lanes[t.lane],t.slot,t);gap=leadGap;leadSpeed=leadAt;lead=leaderCar?leaderCar.id:-1;}
  if(t.slot2>=0){leaderIn(g.lanes[t.toLane],t.slot2,t);if(leadGap<gap){gap=leadGap;leadSpeed=leadAt;lead=leaderCar?leaderCar.id:-1;}}
  for(const p of players){const d=fwd(p.distance-t.p);if(d>HALF||Math.abs(p.x-t.x)>=2.2)continue;const room=between(d,PLAYER,t);if(room<gap){gap=room;leadSpeed=playerSpeed(p);lead=-2;}}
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
 for(const t of g.cars){
  if(t.phase===CRUISING){t.cooldown-=dt;t.decisionClock-=dt;
   if(t.decisionClock<=0){t.decisionClock=t.patience*(.6+.8*chance(t));
    // Nobody changes lanes on the Bayshore's turnaround loops.
    const part=S.part[Math.floor(t.p/S.step)%S.count];
    if(t.cooldown<=0&&t.speed>8&&t.acceleration>-1.5&&part!==2&&part!==3){const now=t.followAcceleration??idm(t,t.gap,t.leadSpeed);let best=-1,score=.1;
     // Moving over also frees the driver behind, who may be held up by this one.
     const list=g.lanes[t.lane],n=list.length;let freed=0;
     if(t.slot>=0&&n>2){const back=list[(t.slot-1+n)%n],front=list[(t.slot+1)%n];if(back.leader===t.id&&back!==front)freed=Math.min(2,Math.max(0,idm(back,between(fwd(front.p-back.p),front,back),front.speed)-idm(back,back.gap,back.leadSpeed)));}
     for(const target of [t.lane-1,t.lane+1]){if(target<0||target>=LANES)continue;const value=laneAdvantage(g,t,target,players,now,freed);if(value>score){score=value;best=target;}}
     if(best>=0){t.phase=SIGNALLING;t.toLane=best;t.signal=best<t.lane?-1:1;t.phaseClock=t.signalTime;}}}}
  else if(t.phase===SIGNALLING){t.phaseClock-=dt;
   if(t.phaseClock<=0){
    const clear=t.acceleration>-1.5&&laneAdvantage(g,t,t.toLane,players,t.followAcceleration??idm(t,t.gap,t.leadSpeed))>-.2&&!claims.some(c=>c.lane===t.toLane&&Math.abs(delta(c.p,t.p))<30+c.reach+t.reach);
    if(clear){t.phase=CHANGING;t.laneT=0;claims.push({lane:t.toLane,p:t.p,reach:t.reach});}
    else if(t.phaseClock<-4){t.phase=CRUISING;t.signal=0;t.toLane=-1;t.cooldown=2+2*chance(t);}}}
  else if(t.phase===CHANGING){t.laneT=Math.min(1,t.laneT+dt/t.changeTime);if(t.laneT>=1){t.lane=t.toLane;t.toLane=-1;t.laneT=0;t.phase=SETTLING;t.phaseClock=.5;}}
  else if(t.phase===SETTLING){t.phaseClock-=dt;if(t.phaseClock<=0){t.phase=CRUISING;t.signal=0;t.cooldown=3+4*chance(t);}}
 }
 for(const t of g.cars){const travel=(t.speed+t.nextSpeed)*.5*dt;t.speed=t.nextSpeed;t.distance=C.start+fwd(t.distance-C.start+travel);t.travel+=travel;
  if(t.phase===CHANGING){const a=laneX(t.lane),b=laneX(t.toLane);t.x=a+(b-a)*ease(t.laneT);t.vx=(b-a)*easeRate(t.laneT)/t.changeTime;}else{t.x=laneX(t.lane);t.vx=0;}
  // Reuse a completed lap's unseen driver without teleporting the physical car.
  // Never change a visible driver's preferred speed or move it to clear a gap.
  if(SEEN.length&&t.age>240&&t.travel>LOOP&&unseen(t)){
   const rnd=seeded((fleet.seed||1)^Math.imul(t.id+1,7919)^Math.imul(++t.generation,104729));Object.assign(t,driverProfile(rnd,t.kind));t.age=0;t.travel=0;t.reactionClock=0;
  }
 }
}
const AT={};
function unseen(t){roughPosition(t.distance,t.x,AT);for(const q of SEEN)if((q.x-AT.x)**2+(q.z-AT.z)**2<1400*1400)return false;return true;}
export function stepCircuitTraffic(fleet,players,dt){fleet.accumulator=(fleet.accumulator||0)+Math.min(.25,Math.max(0,dt));while(fleet.accumulator+1e-9>=TRAFFIC_CONFIG.step){tick(fleet,players,TRAFFIC_CONFIG.step);fleet.accumulator-=TRAFFIC_CONFIG.step;}}

// Where a vehicle is in the world, roughly (nearest track sample), for
// picking what to draw: the loop folds back on itself, so the cars beside or
// above you can be kilometres away along it.
export function roughPosition(distance,x,out){if(inCity(distance))return deckPoint(distance,x,0,out);const i=sampleIndex(distance),h=T.h[i];out.x=T.x[i]+Math.cos(h)*x;out.y=T.y[i];out.z=T.z[i]+Math.sin(h)*x;return out;}
// The vehicles around a viewer (global distance and offset, on any road),
// nearest first with the ones ahead counted closer, as light copies; z is
// how far behind the viewer each one is (negative ahead).
const F={},P={},picks=[],ranked=[],byRank=(a,b)=>a.rank-b.rank;
// Only the local renderer borrows records. Network callers get independent snapshots.
export function trafficView(capacity){return {cars:[],pool:Array.from({length:capacity},()=>({}))};}
export function nearbyTraffic(fleet,distance,count=TRAFFIC_CONFIG.render,x=0,range=TRAFFIC_CONFIG.renderRange,view=null){
 ranked.length=0;
 frame(distance,F);const ch=Math.cos(F.h),sh=Math.sin(F.h),vx=F.x+ch*x,vz=F.z+sh*x,r2=range*range;let n=0;
 for(const t of fleet){roughPosition(t.distance,t.x,P);const dx=P.x-vx,dz=P.z-vz,dy=(P.y-F.y)*2,d2=dx*dx+dz*dz+dy*dy;if(d2>r2)continue;
  const ahead=dx*sh-dz*ch,rank=Math.sqrt(d2)*(ahead>0?.55:1);let pick=picks[n];if(!pick)pick=picks[n]={t:null,rank:0,z:0};pick.t=t;pick.rank=rank;ranked.push(pick);n++;}
 const list=ranked.sort(byRank),out=view?view.cars:[];out.length=0;
 // Picked by the nearest sample; placed exactly.
 for(let i=0;i<Math.min(count,n);i++){
  const t=list[i].t,d=view?.pool[i]??{};deckPoint(t.distance,t.x,0,P);
  d.z=-((P.x-vx)*sh-(P.z-vz)*ch);d.id=t.id;d.kind=t.kind;d.length=t.length;d.lane=t.lane;
  d.x=t.x;d.vx=t.vx||0;d.signal=t.signal||0;d.distance=t.distance;d.speed=t.speed;d.color=t.color;
  d.braking=t.braking;d.cruise=t.cruise;d.acceleration=t.acceleration||0;d.gap=t.gap;out.push(d);
 }
 return out;
}
