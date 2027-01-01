import {roomSky} from './public/room-sky.js';
import {ROOM_MODES,gridStart} from './public/course.js';
import {cleanMotion} from './public/remote-pose.js';
import {cleanFlash} from './public/afterfire.js';
import {Heat,cleanVote} from './public/heat.js';
import {citySpawn} from './public/streets.js';
import {playerX,wrapS} from './public/track.js';
import {randomUUID} from 'node:crypto';
import {createLoopTraffic,createCircuitTraffic,stepCircuitTraffic,nearbyTraffic} from './public/circuit-traffic.js';
import {packFleet} from './public/traffic-snapshot.js';
import {cleanRace} from './public/race.js';
import {cleanPaint,cleanSharedPlate,cleanPlateStyle} from './public/garage.js';
import {cleanCarId,TOP_SPEED} from './public/cars.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Separate room pools. Only No Hesi constructs a fleet, and only Racing
// runs a shared clock. Allow a cold client time to load its scene.
export function createRooms(clock=()=>Date.now()){
 const rooms=ROOM_MODES.flatMap(mode=>Array.from({length:3},(_,i)=>({
  id:(mode==='hesi'?'northline':mode)+'-'+(i+1),mode,
  name:({hesi:'No Hesi',gp:'Kaze GP'})[mode]+' · 0'+(i+1),
  seed:38127+i*933,players:new Map(),traffic:null,heat:mode!=='hesi'?new Heat():null
 })));
 const sessions=new Map();
 function clean(){for(const [token,s] of sessions)if(clock()-s.player.seen>(s.loading?120000:10000)){s.room.players.delete(token);sessions.delete(token);}}
 return {
 list(mode='hesi'){clean();return rooms.filter(r=>r.mode===mode).map(r=>({id:r.id,name:r.name,players:r.players.size,capacity:20}));},
 join(id,name,mode,preference){clean();const group=rooms.filter(r=>r.mode===(mode||'hesi'));
  const room=id?group.find(r=>r.id===id):group.filter(r=>r.players.size<20).sort((a,b)=>b.players.size-a.players.size)[0];if(!room)return {error:'No room available. Refresh the server list.',status:404};if(room.players.size>=20)return {error:'Room is full. Choose another server or Quick Join.',status:409};
  // Mode-less clients use the old city. An old client joining first must
  // never strand current drivers on a Grand Loop with no traffic.
  if(room.mode==='hesi'){
   if(mode&&!room.grand){
    room.traffic=createLoopTraffic(room.seed);
    room.grand=true;
   }else room.traffic??=createCircuitTraffic(room.seed);
  }
  const taken=new Set([...room.players.keys()].map(key=>sessions.get(key).slot));
  let slot=0;while(taken.has(slot))slot++;
  const spawn=mode?gridStart(mode,slot):citySpawn(slot),token=randomUUID(),player={id:randomUUID(),name:String(name||'Driver').slice(0,18),car:'bmw',distance:spawn.distance,x:spawn.x,speed:0,heading:spawn.heading,steer:0,score:0,race:null,paint:null,plate:null,plateStyle:'white',signal:0,brake:false,seen:clock()};
  if(!room.players.size)room.sky=roomSky(preference,clock());
  room.players.set(token,player);sessions.set(token,{room,player,slot,loading:!!mode});return {sky:room.sky,now:clock(),token,id:player.id,room:room.id,name:room.name,seed:room.seed,slot,distance:player.distance,x:player.x};},
 leave(token){const s=sessions.get(token);if(s)s.room.players.delete(token);sessions.delete(token);},
 state(token,local){clean();const s=sessions.get(token);if(!s)return {error:'Session expired. Join a server again.',status:401};const p=s.player;
  for(const k of ['x','distance','speed','heading','steer','score'])if(!Number.isFinite(local[k]))return {error:'Invalid driving state',status:400};
  s.loading=false;p.x=playerX(local.distance,local.x);p.distance=wrapS(local.distance);p.speed=clamp(local.speed,-12,TOP_SPEED);p.car=cleanCarId(local.car);p.heading=clamp(local.heading,-Math.PI,Math.PI);p.score=Math.max(0,local.score);p.race=cleanRace(local.race);p.paint=cleanPaint(local.paint);p.plate=cleanSharedPlate(local.plate);p.plateStyle=cleanPlateStyle(local.plateStyle);p.signal=Math.sign(Number(local.signal)||0);p.brake=local.brake===true||local.brake===1;p.seen=clock();
  Object.assign(p,cleanMotion(local));p.flash=cleanFlash(local.flash);p.ready=cleanVote(local.ready);p.retire=cleanVote(local.retire);
  const heat=s.room.heat?.update(clock()/1000,[...s.room.players.values()]);
  return {heat,now:clock(),seed:s.room.seed,distance:p.distance,fleet:s.room.traffic?packFleet(nearbyTraffic(s.room.traffic,p.distance,200,p.x)):[],players:[...s.room.players.values()].filter(o=>o!==p).map(({seen,...o})=>({...o,age:Math.min(1,(clock()-seen)/1000)})),count:s.room.players.size};},
 step(dt){clean();for(const r of rooms)if(!r.players.size&&r.heat?.start!=null)r.heat=new Heat();else if(r.players.size&&r.traffic)stepCircuitTraffic(r.traffic,[...r.players.values()],dt);}
 };
}
