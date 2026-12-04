import {rampCenter} from './public/route.js';
import {randomUUID} from 'node:crypto';
import {createCircuitTraffic,stepCircuitTraffic,nearbyTraffic} from './public/circuit-traffic.js';
export function createRooms(clock=()=>Date.now()){
 const rooms=Array.from({length:3},(_,i)=>({id:'northline-'+(i+1),name:['Northline · Downtown','Northline · Riverside','Northline · Night runners'][i],seed:38127+i*933,players:new Map(),traffic:createCircuitTraffic(38127+i*933)}));
 const sessions=new Map();
 function clean(){for(const [token,s] of sessions)if(clock()-s.player.seen>10000){s.room.players.delete(token);sessions.delete(token);}}
 return {
 list(){clean();return rooms.map(r=>({id:r.id,name:r.name,players:r.players.size,capacity:20}));},
 join(id,name){clean();const room=id?rooms.find(r=>r.id===id):rooms.filter(r=>r.players.size<20).sort((a,b)=>b.players.size-a.players.size)[0];if(!room)return {error:'No room available. Refresh the server list.',status:404};if(room.players.size>=20)return {error:'Room is full. Choose another server or Quick Join.',status:409};const token=randomUUID(),player={id:randomUUID(),name:String(name||'Driver').slice(0,18),x:rampCenter(room.players.size*10),distance:room.players.size*10,speed:0,heading:0,steer:0,score:0,seen:clock()};room.players.set(token,player);sessions.set(token,{room,player});return {token,id:player.id,room:room.id,name:room.name,seed:room.seed,density:96,distance:player.distance};},
 leave(token){const s=sessions.get(token);if(s)s.room.players.delete(token);sessions.delete(token);},
 state(token,local){clean();const s=sessions.get(token);if(!s)return {error:'Session expired. Join a server again.',status:401};const p=s.player;for(const k of ['x','distance','speed','heading','steer','score'])if(!Number.isFinite(local[k]))return {error:'Invalid driving state',status:400};p.x=Math.max(-40,Math.min(40,local.x));p.distance=local.distance;p.speed=Math.max(-12,Math.min(86,local.speed));p.heading=local.heading;p.steer=Math.max(-.65,Math.min(.65,local.steer));p.score=Math.max(0,local.score);p.seen=clock();return {seed:s.room.seed,distance:p.distance,traffic:nearbyTraffic(s.room.traffic,p.distance),players:[...s.room.players.values()].filter(o=>o!==p).map(({seen,...o})=>o),count:s.room.players.size};},
 step(dt){clean();for(const r of rooms)if(r.players.size)stepCircuitTraffic(r.traffic,[...r.players.values()],dt);}
 };
}
