import {citySpawn} from './public/streets.js';
import {playerX,wrapS} from './public/track.js';
import {randomUUID} from 'node:crypto';
import {createCircuitTraffic,stepCircuitTraffic,nearbyTraffic} from './public/circuit-traffic.js';
import {packFleet} from './public/traffic-snapshot.js';
import {cleanRace} from './public/race.js';
import {cleanPaint,cleanSharedPlate,cleanPlateStyle} from './public/garage.js';
import {cleanCarId,TOP_SPEED} from './public/cars.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Public rooms: each runs its own traffic round the loop; every player gets
// the vehicles around them (packed) and the other drivers, race state included.
export function createRooms(clock=()=>Date.now()){
 const rooms=Array.from({length:3},(_,i)=>({id:'northline-'+(i+1),name:['Northline · Downtown','Northline · Harbour','Northline · Night runners'][i],seed:38127+i*933,players:new Map(),traffic:null}));
 const sessions=new Map();
 function clean(){for(const [token,s] of sessions)if(clock()-s.player.seen>10000){s.room.players.delete(token);sessions.delete(token);}}
 return {
 list(){clean();return rooms.map(r=>({id:r.id,name:r.name,players:r.players.size,capacity:20}));},
 join(id,name){clean();const room=id?rooms.find(r=>r.id===id):rooms.filter(r=>r.players.size<20).sort((a,b)=>b.players.size-a.players.size)[0];if(!room)return {error:'No room available. Refresh the server list.',status:404};if(room.players.size>=20)return {error:'Room is full. Choose another server or Quick Join.',status:409};
  // Empty rooms do not advance their fleet. Warm each one once, on first
  // join, so loading the city never waits for three freeway simulations.
  room.traffic??=createCircuitTraffic(room.seed);
  const taken=new Set([...room.players.keys()].map(key=>sessions.get(key).slot));
  let slot=0;while(taken.has(slot))slot++;
  const spawn=citySpawn(slot),token=randomUUID(),player={id:randomUUID(),name:String(name||'Driver').slice(0,18),car:'bmw',distance:spawn.distance,x:spawn.x,speed:0,heading:spawn.heading,steer:0,score:0,race:null,paint:null,plate:null,plateStyle:'white',signal:0,brake:false,seen:clock()};
  room.players.set(token,player);sessions.set(token,{room,player,slot});return {token,id:player.id,room:room.id,name:room.name,seed:room.seed,slot,distance:player.distance,x:player.x};},
 leave(token){const s=sessions.get(token);if(s)s.room.players.delete(token);sessions.delete(token);},
 state(token,local){clean();const s=sessions.get(token);if(!s)return {error:'Session expired. Join a server again.',status:401};const p=s.player;
  for(const k of ['x','distance','speed','heading','steer','score'])if(!Number.isFinite(local[k]))return {error:'Invalid driving state',status:400};
  p.x=playerX(local.distance,local.x);p.distance=wrapS(local.distance);p.speed=clamp(local.speed,-12,TOP_SPEED);p.car=cleanCarId(local.car);p.heading=clamp(local.heading,-Math.PI,Math.PI);p.steer=clamp(local.steer,-.7,.7);p.score=Math.max(0,local.score);p.race=cleanRace(local.race);p.paint=cleanPaint(local.paint);p.plate=cleanSharedPlate(local.plate);p.plateStyle=cleanPlateStyle(local.plateStyle);p.signal=Math.sign(Number(local.signal)||0);p.brake=local.brake===true||local.brake===1;p.seen=clock();
  return {seed:s.room.seed,distance:p.distance,fleet:packFleet(nearbyTraffic(s.room.traffic,p.distance,200,p.x)),players:[...s.room.players.values()].filter(o=>o!==p).map(({seen,...o})=>o),count:s.room.players.size};},
 step(dt){clean();for(const r of rooms)if(r.players.size)stepCircuitTraffic(r.traffic,[...r.players.values()],dt);}
 };
}
