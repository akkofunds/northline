import {LOOP_LENGTH,wrapDistance,loopDelta} from './route.js';
import {TRAFFIC_CONFIG,driverProfile} from './traffic-config.js';
export const FORWARD_TRAFFIC=Math.round(LOOP_LENGTH/1000*TRAFFIC_CONFIG.vehiclesPerKmPerLane)*TRAFFIC_CONFIG.lanesPerDirection,ONCOMING_TRAFFIC=FORWARD_TRAFFIC,TOTAL_TRAFFIC=FORWARD_TRAFFIC+ONCOMING_TRAFFIC;
export function trafficLane(id){const lane=id%4,direction=id<FORWARD_TRAFFIC?1:-1;return {lane,direction,x:direction>0?(lane-1.5)*4:-15-lane*4};}
function seeded(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
export function createCircuitTraffic(seed=1){const rnd=seeded(seed),fleet=Array.from({length:TOTAL_TRAFFIC},(_,id)=>({id,...trafficLane(id),...driverProfile(rnd),distance:0,speed:0,acceleration:0,targetAcceleration:0,reactionClock:rnd()*.5,age:0,travel:0,generation:0,color:rnd()<.8?Math.floor(rnd()*4):4+Math.floor(rnd()*4),model:rnd()<.2?1:0,braking:false}));
 for(let direction=0;direction<2;direction++)for(let lane=0;lane<4;lane++){
  const cars=fleet.filter(t=>t.lane===lane&&t.direction===(direction?-1:1));
  const weights=cars.map(()=>{const choice=rnd();return choice<.25?30+rnd()*20:choice<.6?60+rnd()*40:120+rnd()*130;});
  const minimum=24,remaining=LOOP_LENGTH-minimum*cars.length,sum=weights.reduce((a,b)=>a+b,0);let s=rnd()*LOOP_LENGTH;
  cars.forEach((car,i)=>{car.distance=wrapDistance(s);s+=minimum+weights[i]/sum*remaining;});
 }
 fleet.seed=seed;fleet.accumulator=0;
 for(const t of fleet){const lead=leaderFor(fleet,t),gap=wrapDistance((lead.distance-t.distance)*t.direction)-4.6;t.speed=Math.min(t.cruise,Math.max(0,(gap-t.minimumGap)/t.headway));}
 return fleet;
}
function leaderFor(fleet,t){const base=t.direction>0?0:FORWARD_TRAFFIC,count=t.direction>0?FORWARD_TRAFFIC:ONCOMING_TRAFFIC;return fleet[base+((t.id-base+t.direction*4+count)%count)];}
function tick(fleet,players,dt){
 for(const t of fleet){const leader=leaderFor(fleet,t);let gap=wrapDistance((leader.distance-t.distance)*t.direction)-4.6,leadSpeed=leader.speed;
  for(const p of players){const d=wrapDistance((p.distance-t.distance)*t.direction)-4.6;if(Math.abs(p.x-t.x)<2&&d<gap){gap=d;leadSpeed=Math.max(0,p.speed*Math.cos(p.heading||0)*t.direction);}}
  t.gap=gap;t.closingSpeed=t.speed-leadSpeed;t.reactionClock-=dt;
  const stopping=t.speed*t.speed/(2*t.emergencyBrake)-leadSpeed*leadSpeed/(2*t.emergencyBrake),emergency=gap<t.minimumGap+Math.max(0,stopping)+Math.max(0,t.closingSpeed)*.2;
  if(t.reactionClock<=0||emergency){const desired=t.minimumGap+Math.max(0,t.speed*t.headway+t.speed*t.closingSpeed/(2*Math.sqrt(t.accelerationStrength*t.comfortableBrake)));t.targetAcceleration=t.accelerationStrength*(1-Math.pow(t.speed/t.cruise,4)-Math.pow(desired/Math.max(.5,gap),2));t.targetAcceleration=Math.max(-t.comfortableBrake,Math.min(t.accelerationStrength,t.targetAcceleration));t.reactionClock=t.reactionTime;}
  if(emergency)t.acceleration=-t.emergencyBrake;
  else{const response=t.targetAcceleration>=0?t.throttleResponse:t.speedResponse;t.acceleration+=(t.targetAcceleration-t.acceleration)*(1-Math.exp(-dt/response));}
  t.nextSpeed=Math.max(0,t.speed+t.acceleration*dt);t.braking=t.acceleration<-.3;t.age+=dt;
 }
 for(const t of fleet){const travel=(t.speed+t.nextSpeed)*.5*dt;t.speed=t.nextSpeed;t.distance=wrapDistance(t.distance+travel*t.direction);t.travel+=travel;
  // Reuse a completed lap's unseen driver without teleporting the physical car.
  // Never change a visible driver's preferred speed or move it to clear a gap.
  if(players.length&&t.age>240&&t.travel>LOOP_LENGTH&&players.every(p=>Math.abs(loopDelta(p.distance,t.distance))>1400)){
   const rnd=seeded((fleet.seed||1)^Math.imul(t.id+1,7919)^Math.imul(++t.generation,104729));Object.assign(t,driverProfile(rnd));t.age=0;t.travel=0;t.reactionClock=0;
  }
 }
}
export function stepCircuitTraffic(fleet,players,dt){fleet.accumulator=(fleet.accumulator||0)+Math.min(.25,Math.max(0,dt));while(fleet.accumulator+1e-9>=TRAFFIC_CONFIG.step){tick(fleet,players,TRAFFIC_CONFIG.step);fleet.accumulator-=TRAFFIC_CONFIG.step;}}
export function nearbyTraffic(fleet,distance,count=96){return fleet.map(t=>({...t,z:loopDelta(distance,t.distance)})).filter(t=>t.z<TRAFFIC_CONFIG.renderBehind&&t.z> -TRAFFIC_CONFIG.renderAhead).sort((a,b)=>(Math.abs(a.z)-(a.z<0?100:0))-(Math.abs(b.z)-(b.z<0?100:0))).slice(0,count);}
