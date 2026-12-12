import assert from 'node:assert/strict';
import {createCircuitTraffic,stepCircuitTraffic} from '../public/circuit-traffic.js';
import {Race,RACE,Rival,cleanRace,rivalCornerSpeed,raceLength} from '../public/race.js';
import {sOnA,sOnB,deltaS,wrapS,frame,PARTS,EDGE,meetSpawn,ROAD,BAYSHORE} from '../public/track.js';
import {CAR} from '../public/car-physics.js';
// Race packets from other players are checked before they are trusted.
const good={id:'k3x9q2ab',s0:1200.5,length:RACE.length,clock:-1.5,done:0};
assert.deepEqual(cleanRace(good),good);
for(const bad of [null,'race',{...good,id:'X<script>'},{...good,id:'ab'},{...good,length:1e9},{...good,s0:NaN},{...good,clock:1e6},{...good,done:-1},{...good,s0:ROAD.westIn.start+100},{...good,s0:ROAD.ring.start+100,length:6000}])assert.equal(cleanRace(bad),null,JSON.stringify(bad));
// Four miles on the Bayshore; under half a lap of the Inner Ring.
assert.equal(raceLength(sOnA(1200)),RACE.length);assert(raceLength(ROAD.ring.start+500)<ROAD.ring.length/2&&raceLength(ROAD.ring.start+500)>4000);
// The AI's corner speeds respect the grip in the turnarounds (radius R).
const R=BAYSHORE.turnaround.radius,loop=rivalCornerSpeed((PARTS.eastLoop+PARTS.B)/2),straight=rivalCornerSpeed(sOnA(1200));assert(Math.abs(loop-Math.sqrt(8.2*R))<4&&straight>loop*1.5,`turnaround ${loop.toFixed(1)} m/s, straight ${straight.toFixed(1)} m/s`);
// Starting: rolling, on the expressway, not in the car park or a turnaround.
const notes=[],race=new Race({notice:t=>notes.push(t)});
assert.equal(race.begin({s:sOnA(2000),x:0,u:5}),false,'too slow');
const park=meetSpawn(0);assert.equal(race.begin({s:park.distance,x:park.x,u:20}),false,'not from the car park');
assert.equal(race.begin({s:PARTS.eastLoop+100,x:0,u:20}),false,'not in a turnaround');
assert.equal(race.begin({s:ROAD.eastIn.start+400,x:0,u:20}),false,'not on a ramp');
assert.equal(race.state,'idle');
// On the Inner Ring too; taking an exit ends it.
const ring=new Race({notice:t=>notes.push(t)});assert(ring.begin({s:ROAD.ring.start+2500,x:0,u:30},{traffic:[],players:[]}));assert(ring.length<ROAD.ring.length/2);
ring.update(1/60,{s:ROAD.eastOut.start+20,x:0,u:30,psi:0},[],[]);assert.equal(ring.state,'idle','off the ring: the race is over');
// Against the AI through the traffic: the rivals hold real pace and finish
// the four miles. The player is a bystander well behind them here.
for(const seed of [38127,5]){
 const fleet=createCircuitTraffic(seed),r=new Race({}),car={s:sOnA(1500),x:0,u:40,psi:0};
 assert.equal(r.begin(car,{traffic:fleet,players:[]}),true);assert.equal(r.state,'countdown');assert.equal(r.rivals.length,RACE.rivals);
 const start=r.rivals.map(v=>v.distance);let time=0,scrapes=0,distance=0;
 while(time<200&&r.rivals.some(v=>!v.finished)){
  const last=Math.min(...r.rivals.map(v=>deltaS(v.distance,r.s0)));car.s=wrapS(r.s0+Math.min(last-80,RACE.length-50));car.x=100;car.u=40;
  stepCircuitTraffic(fleet,r.rivals,1/60);r.update(1/60,car,fleet,[]);time+=1/60;
  for(const v of r.rivals)for(const t of fleet){const dz=deltaS(t.distance,v.distance);if(Math.abs(dz)<(t.length+CAR.length)/2-.3&&Math.abs(t.x-v.x)<(t.width+CAR.width)/2-.3)scrapes++;}
 }
 const times=r.rivals.map(v=>v.finished);assert(times.every(t=>t>0),'every rival finishes: '+times);
 const avg=RACE.length/Math.max(...times)*3.6;assert(avg>105,`rivals race through traffic, slowest averages ${avg.toFixed(0)} km/h`);
 assert(scrapes<60,'the AI threads the traffic without leaning on it: '+scrapes+' overlapping frames');
 console.log(`seed ${seed}: rivals finish in ${times.map(t=>t.toFixed(1)).join(', ')} s (slowest ${avg.toFixed(0)} km/h average), ${scrapes} overlap frames`);
}
// Another player's race: anyone near the start joins it during the countdown.
const host=new Race({}),guest=new Race({notice:t=>notes.push(t)}),car={s:sOnA(3000),x:0,u:30};
assert(host.begin(car,{players:[{distance:sOnA(3100),x:0}]}));assert.equal(host.rivals.length,0,'players near: no AI');
host.update(.5,car,[],[]);const packet=cleanRace(host.packet());assert(packet);
guest.update(1/60,{s:sOnA(3150),x:3,u:28},[],[{name:'Host',distance:car.s,race:packet}]);assert.equal(guest.state,'countdown');assert.equal(guest.id,host.id);
const late=new Race({});late.update(1/60,{s:sOnA(3150),x:3,u:28},[],[{name:'Host',distance:car.s,race:{...packet,clock:2}}]);assert.equal(late.state,'idle','no joining once it is running');
const far=new Race({});far.update(1/60,{s:sOnB(3000),x:3,u:28},[],[{name:'Host',distance:car.s,race:packet}]);assert.equal(far.state,'idle','too far from the start');
// A shove from a rival goes both ways.
const rv=new Rival(0,'A','#f00',.9,100,0,40);rv.bump({impulse:CAR.mass*3,impact:4,normal:[1,0]});assert(rv.speed<40&&rv.vx<0);
console.log('PASS races: packet checks, start rules, AI pace and clean driving through traffic, joining a player\'s race');
