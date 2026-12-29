import {roomSky} from './public/room-sky.js';
import {randomUUID,createHash} from 'node:crypto';
import {gridStart,ROOM_MODES} from './public/course.js';
import {cleanMotion} from './public/remote-pose.js';
import {cleanFlash} from './public/afterfire.js';
import {Heat,cleanVote} from './public/heat.js';
import {cleanRace} from './public/race.js';
import {cleanPaint,cleanSharedPlate,cleanPlateStyle} from './public/garage.js';
import {cleanCarId,TOP_SPEED} from './public/cars.js';
import {playerX,wrapS} from './public/track.js';
import {packFleet,unpackFleet} from './public/traffic-snapshot.js';

// A browser may reach a different worker on every request. Each slot owns
// one short-lived record. No in-process roster or long-running timer.
// The first active driver simulates traffic and sends each guest's vicinity.
// Only requests from the elected driver advance the shared race clock.
const seats=6;
// Serialize slot claims within a worker. Across workers, verify ownership
// after writing and retry against a fresh roster if another client won.
const joins=new Map();
async function reserve(room,claim){
 const pending=(joins.get(room)||Promise.resolve()).catch(()=>{}).then(()=>claim());
 joins.set(room,pending);
 try{return await pending;}
 finally{if(joins.get(room)===pending)joins.delete(room);}
}
const hash=s=>createHash('sha256').update(s).digest('hex');
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
const publicIds=mode=>[1,2,3].map(i=>(mode==='hesi'?'northline':mode)+'-'+i);
const roomName=id=>(id.startsWith('gp-')?'Kaze GP':'Tokyo')+' / 0'+id.at(-1);
const key=(id,i)=>'northline-v2/'+id+'/'+i;
const error=(status,error)=>({status,error});
const bad=()=>error(400,'Invalid room or driver data.');
const clean=(p,driver)=>({
 ...cleanMotion(p),id:driver.id,name:driver.name,slot:driver.slot,x:playerX(p.distance,p.x),distance:wrapS(p.distance),
 speed:clamp(p.speed,-12,TOP_SPEED),heading:clamp(p.heading,-Math.PI,Math.PI),
 score:clamp(p.score,0,1e10),car:cleanCarId(p.car),
 signal:Math.sign(Number(p.signal)||0),brake:!!p.brake,plate:cleanSharedPlate(p.plate),
 plateStyle:cleanPlateStyle(p.plateStyle),paint:cleanPaint(p.paint),race:cleanRace(p.race),
 ready:cleanVote(p.ready),retire:cleanVote(p.retire),flash:cleanFlash(p.flash)
});

export function createRelay(store,clock=Date.now){
 async function roster(room){
  const seatsNow=await Promise.all(Array.from({length:seats},(_,i)=>Promise.resolve(store.get(key(room,i))).then(record=>record?structuredClone(record):null)));
  return seatsNow.filter(r=>r&&clock()<r.expires).sort((a,b)=>a.joined-b.joined||a.slot-b.slot);
 }
 const save=(room,r,ttl)=>store.set(key(room,r.slot),{...r,expires:clock()+ttl*1000},{ttl});
 return async function relay(op,data={}){
  if(!data||typeof data!=='object')return bad();
  const mode=data.mode||'hesi';
  if(!ROOM_MODES.includes(mode))return bad();
  if(op==='rooms'){
   return Promise.all(publicIds(mode).map(async id=>({
    id,name:roomName(id),capacity:seats,players:(await roster(id)).length,relay:true
   })));
  }
  if(op==='join'){
   let room=data.room,code='';
   const privateRoom=data.private===true;
   if(privateRoom){
    code=data.create?randomUUID().slice(0,8):String(room).trim().toLowerCase();
    if(!/^[0-9a-f]{8}$/.test(code))return error(400,'Enter an eight-character room code.');
    room=mode+'-'+code;
   }else if(!room){
    const all=await relay('rooms',{mode});
    room=all.filter(r=>r.players<seats).sort((a,b)=>b.players-a.players)[0]?.id;
   }else if(!publicIds(mode).includes(room))return bad();
   if(!room)return error(409,'All rooms are full.');
   return reserve(room,async function claim(retries=2){
    const records=await roster(room);
    if(privateRoom&&!data.create&&!records.length)return error(404,'Room unavailable. Check the game mode and code.');
    if(privateRoom&&data.create&&records.length)return error(409,'Try creating a new code.');
    const slot=Array.from({length:seats},(_,i)=>i).find(i=>!records.some(r=>r.slot===i));
    if(slot===undefined)return error(409,'Room full. Try another room.');
    const id=randomUUID(),secret=randomUUID(),joined=clock(),name=String(data.name||'Driver').slice(0,18);
    const seed=38127+parseInt(hash(room).slice(0,6),16);
    // Every seat keeps the epoch so a new leader can inherit it.
    const sky=records.find(r=>r.sky)?.sky||roomSky(data.sky,joined);
    const r={slot,id,secret:hash(secret),name,joined,mode,seed,sky};
    await save(room,r,120);
    const check=await store.get(key(room,slot));
    if(check?.id!==id){
     if(check&&retries>0)return claim(retries-1);
     return error(409,'Room changed. Please reconnect.');
    }
    return {token:[room,slot,secret].join('.'),room:code||room,name:code?'Private / '+code:roomName(room),
     id,slot,seed,sky,now:clock(),relay:true,capacity:seats,...gridStart(mode,slot)};
   });
  }
  const [room,idx,secret]=String(data.token||'').split('.');
  if(!/^(?:(?:northline|gp)-[123]|(?:hesi|gp)-[a-f0-9]{8})$/.test(room)||!/^\d$/.test(idx)||!secret)return bad();
  const records=await roster(room),me=records.find(r=>r.slot===Number(idx));
  if(!me||me.secret!==hash(secret))return error(401,'Room expired. Join again from Multiplayer.');
  if(op==='leave'){await store.delete(key(room,me.slot));return {ok:true};}
  const p=data.local;
  if(op!=='state'||!p||!['x','distance','speed','heading','steer','score'].every(k=>Number.isFinite(p[k])))return bad();
  const now=clock();
  me.sky=records.find(r=>r.sky)?.sky||roomSky(null,me.joined);
  me.player=clean(p,me);me.seen=now;
  const active=records.filter(r=>r.player);
  const leader=active.find(r=>now-r.seen<2800)||me;
  const owner=leader.id===me.id;
  const players=active.filter(r=>r!==me).map(r=>({...r.player,age:Math.min(1,(now-r.seen)/1000)}));
  let heat=null,fleet=null;
  if(me.mode!=='hesi'){
   const last=active.filter(r=>r.raceClock).sort((a,b)=>b.raceAt-a.raceAt)[0];
   const race=Object.assign(new Heat(),structuredClone(last?.raceClock||{}));
   if(owner){
    heat=race.update(now/1000,records.map(r=>r.player||{id:r.id,name:r.name,ready:0}));
    me.raceAt=now;me.raceClock=race;me.heat=heat;
   }else{
    heat=last?.heat;
    if(heat?.elapsed!=null)heat={...heat,elapsed:heat.elapsed+(now-last.raceAt)/1000};
    // Keep a copy for a handover if the owner disconnects.
    if(last){me.raceAt=last.raceAt;me.raceClock=race;me.heat=last.heat;}
   }
  }else if(owner){
   me.views={};
   for(const guest of players){
    const list=data.views?.[guest.slot];
    if(Array.isArray(list))me.views[guest.slot]=packFleet(unpackFleet(list.slice(0,144)));
   }
  }else fleet=leader.views?.[me.slot]||null;
  await save(room,me,12);
  return {players,now,sky:me.sky,seed:me.seed,count:records.length,owner,heat,fleet,stamp:leader.seen,age:(now-leader.seen)/1000};
 };
}
