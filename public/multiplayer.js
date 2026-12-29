import {roomSky,RoomClock} from './room-sky.js';
import {nearbyTraffic} from './circuit-traffic.js';
import {cleanMotion} from './remote-pose.js';
import {cleanFlash} from './afterfire.js';
import {Heat,cleanVote} from './heat.js';
import {playerX,wrapS} from './track.js';
import {TRAFFIC_CONFIG} from './traffic-config.js';
import {packFleet,unpackFleet} from './traffic-snapshot.js';
import {cleanRace} from './race.js';
import {cleanPaint,cleanSharedPlate,cleanPlateStyle} from './garage.js';
import {cleanCarId,TOP_SPEED} from './cars.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Another player's driving state, checked before the game uses it.
function cleanPlayer(p,id,name){return {...cleanMotion(p),id,flash:cleanFlash(p.flash),ready:cleanVote(p.ready),retire:cleanVote(p.retire),name:String(name||'Driver').slice(0,18),car:cleanCarId(p.car),x:playerX(p.distance,p.x),distance:wrapS(p.distance),speed:clamp(Number(p.speed)||0,-12,TOP_SPEED),heading:Number.isFinite(Number(p.heading))?clamp(Number(p.heading),-Math.PI,Math.PI):0,score:Math.max(0,Number(p.score)||0),race:cleanRace(p.race),paint:cleanPaint(p.paint),plate:cleanSharedPlate(p.plate),plateStyle:cleanPlateStyle(p.plateStyle),signal:Math.sign(Number(p.signal)||0),brake:p.brake===true||p.brake===1,seen:performance.now()};}
// Public signaling exchanges connection metadata; game snapshots travel via WebRTC.
export class Convoy {
  constructor(onStatus,onWelcome,preference=()=>null){this.roomClock=new RoomClock();this.preference=preference;this.mode='hesi';this.status=onStatus;this.welcome=onWelcome;this.links=new Map();this.players=new Map();this.peer=null;this.isHost=false;this.slot=0;this.code='';this.snapshot=null;this.lastSend=0;this.name='Driver';this.generation=0;addEventListener('pagehide',()=>this.leave());}
  leave(){this.roomClock.clear();this.relay=false;this.owner=false;this.stamp=null;this.serverFailures=0;if(this.serverToken)fetch("/api/leave",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:this.serverToken}),keepalive:true}).catch(()=>{});this.raceState=null;this.driverId=null;this.heat=null;this.serverToken=null;this.slot=0;this.serverBusy=false;this.generation++;clearTimeout(this.timer);if(this.peer)this.peer.destroy();this.peer=null;this.links.clear();this.players.clear();this.snapshot=null;this.fleet=null;this.pendingFleet=null;this.lastFleetSend=0;this.code='';this.isHost=false;this.status('Solo drive');}
  async joinServer(room,name,privateRoom=false,create=false){
    this.leave();const generation=this.generation;this.status('Joining server…');
    try{const sent=performance.now();const r=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,name,sky:this.preference(),mode:this.mode,private:privateRoom,create})});if(!r.headers.get('content-type')?.includes('application/json'))throw Error('Public servers are offline on this game link.');const data=await r.json();if(!r.ok)throw Error(data.error);if(generation!==this.generation){fetch('/api/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:data.token})});return;}this.roomClock.observe(data.sky,data.now,sent,performance.now());this.relay=!!data.relay;this.capacity=data.capacity||20;this.driverId=data.id;this.slot=data.slot;this.serverToken=data.token;this.serverName=data.name;this.code=data.room;this.lastSend=0;this.status(data.name+' · Connected');this.welcome(data);}
    catch(e){if(generation===this.generation)this.status(e.message||'Server unavailable.');}
  }
  async sendServer(local,traffic){const generation=this.generation;this.serverBusy=true;try{
      const views={};
      if(this.relay&&this.owner&&this.mode==='hesi'){
       for(const p of this.players.values())views[p.slot]=packFleet(nearbyTraffic(traffic,p.distance,140,p.x,1050));
      }
      const sent=performance.now();
      const r=await fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:this.serverToken,local,views}),signal:AbortSignal.timeout(4000)});const data=await r.json();if(generation!==this.generation)return;if(r.status>=500||r.status===429)throw Error("Temporary room outage");
      if(!r.ok){this.leave();this.status(data.error);return;}this.roomClock.observe(data.sky,data.now,sent,performance.now());this.receiveHeat(data.heat);
      const rtt=(performance.now()-sent)/1000;
      if(this.relay)this.owner=data.owner;
      if(this.owner)this.snapshot=null;
      else if(Array.isArray(data.fleet)&&(!this.relay||this.stamp!==data.stamp)){
       this.stamp=data.stamp;
       this.snapshot={seed:data.seed,fleet:unpackFleet(data.fleet)};
       this.snapshotAt=performance.now()-1000*Math.min(.65,(data.age||0)+rtt*.5);
      }
      this.players.clear();
      for(const p of data.players||[])if(p&&Number.isFinite(p.x)&&Number.isFinite(p.distance)){
       const clean=cleanPlayer(p,String(p.id),p.name);clean.slot=p.slot;
       clean.seen-=1000*Math.min(.45,(p.age||0)+rtt*.5);this.players.set(clean.id,clean);
      }
      this.status(this.serverName+' · '+data.count+'/'+this.capacity+' drivers');this.serverFailures=0;
    }catch{if(generation===this.generation){this.serverFailures=(this.serverFailures||0)+1;this.status('Reconnecting to server…');if(this.serverFailures>=3){this.leave();this.status('Server disconnected. Continuing solo.');}}}finally{if(generation===this.generation)this.serverBusy=false;}}
  async open(host,code,name){
    this.leave();this.isHost=host;this.name=(name||'Driver').slice(0,18);const generation=this.generation;
    if(!window.Peer){this.status('Multiplayer library unavailable. Solo drive is ready.');return;}
    this.status('Connecting…');const room=host?crypto.randomUUID().slice(0,8):code.trim().toLowerCase();
    if(!/^[a-z0-9-]{6,40}$/.test(room)){this.status('Enter the host’s room code.');return;}
    const prefix='northline-v6-'+this.mode+'-';this.peer=host?new window.Peer(prefix+room):new window.Peer();
    this.timer=setTimeout(()=>{if(generation===this.generation&&!this.code){this.status('Connection timed out. Try another network or drive solo.');this.peer?.destroy();}},20000);
    this.peer.on('open',()=>{this.driverId=this.peer.id;if(host){clearTimeout(this.timer);this.code=room;const now=Date.now(),local=performance.now();
      this.roomClock.observe(roomSky(this.preference(),now),now,local,local);
      this.welcome({slot:0});this.status('Hosting '+room+' · 1/4 drivers');}else this.attach(this.peer.connect(prefix+room,{reliable:true,serialization:'json',metadata:{name:this.name}}),room);});
    this.peer.on('connection',c=>{if(!this.isHost||this.links.size>=3){c.on('open',()=>{c.send({type:'full'});setTimeout(()=>c.close(),200);});return;}this.attach(c,room);});
    this.peer.on('error',e=>{const message=e.type==='peer-unavailable'?'Check the code and select the same mode as your host.':`Connection failed (${e.type||'network'}). Solo drive is available.`;this.status(message);});
    this.peer.on('disconnected',()=>this.status('Signaling disconnected · existing connections may continue'));
  }
  attach(c,room){
    c.on('open',()=>{clearTimeout(this.timer);this.links.set(c.peer,c);if(this.isHost){
      const taken=new Set([...this.links.values()].map(link=>link.slot));
      c.slot=[1,2,3].find(i=>!taken.has(i));
      c.send({type:'welcome',sky:this.roomClock.sky,now:this.roomClock.now(performance.now()),seed:this.local?.seed,slot:c.slot});this.status('Hosting '+this.code+` · ${this.links.size+1}/4 drivers`);}else{this.code=room;this.status('Connected to '+room);}});
    c.on('data',m=>{if(!m||typeof m!=='object')return;if(m.type==='full'){this.status('Room is full (4 drivers).');return;}if(m.type==='welcome'&&!this.isHost){const at=performance.now();this.roomClock.observe(m.sky,m.now,at,at);this.slot=m.slot;this.welcome(m);return;}if(m.type==='state'&&this.isHost&&Number.isFinite(m.distance)&&Number.isFinite(m.x)){this.players.set(c.peer,cleanPlayer(m,c.peer,c.metadata?.name));}if(m.type==='fleet'&&!this.isHost&&Number.isInteger(m.sequence)&&Number.isInteger(m.part)&&m.part>=0&&m.part<m.total&&Number.isInteger(m.total)&&m.total>0&&m.total<=32&&Array.isArray(m.cars)&&m.cars.length<=TRAFFIC_CONFIG.packetSize){if(!this.pendingFleet||this.pendingFleet.sequence!==m.sequence)this.pendingFleet={sequence:m.sequence,total:m.total,parts:[]};this.pendingFleet.parts[m.part]=m.cars;if(this.pendingFleet.parts.filter(Boolean).length===this.pendingFleet.total){this.fleet=unpackFleet(this.pendingFleet.parts.flat());this.fleetAt=performance.now();if(this.snapshot){this.snapshot.fleet=this.fleet;this.snapshotAt=this.fleetAt;}}return;}if(m.type==='world'&&!this.isHost&&Array.isArray(m.players)){const at=performance.now();this.roomClock.observe(null,m.now,at,at);this.receiveHeat(m.heat);if(this.fleet){this.snapshot??={};this.snapshot.seed=m.seed;this.snapshot.fleet=this.fleet;this.snapshotAt=this.fleetAt;}this.players.clear();for(const p of m.players){if(p&&p.id!==this.peer.id&&Number.isFinite(p.x)&&Number.isFinite(p.distance))this.players.set(String(p.id),cleanPlayer(p,String(p.id),p.name));}}});
    c.on('close',()=>{this.links.delete(c.peer);this.players.delete(c.peer);if(!this.isHost){this.roomClock.clear();this.code='';this.snapshot=null;this.status('Host left. Continuing solo.');}else this.status('Hosting '+this.code+` · ${this.links.size+1}/4 drivers`);});
    c.on('error',()=>this.status('Peer connection failed. Some networks need a TURN relay.'));
  }
  receiveHeat(h){
    if(!h||!Array.isArray(h.rows)||h.rows.length>20||!cleanVote(h.round))return;
    this.raceState={...h,rows:h.rows.filter(p=>p&&Number.isFinite(p.progress)&&Number.isFinite(p.finish)),at:performance.now()};
  }
  tick(now,local,traffic){
    this.local=local;
    const racing=this.mode==='gp';
    if(this.serverToken){
      const interval=racing?(this.relay?100:50):(this.relay?160:95);
      if(!this.serverBusy&&now-this.lastSend>=interval){this.lastSend=now;this.sendServer(local,traffic);}
      return;
    }
    if(!this.peer||now-this.lastSend<(racing?50:100))return;
    this.lastSend=now;
    if(this.isHost){for(const [id,p]of this.players)if(now-p.seen>10000)this.players.delete(id);const packet={type:'world',now:this.roomClock.now(performance.now()),seed:local.seed,distance:local.distance,players:[{...local,id:this.peer.id,name:this.name},...this.players.values()]};if(this.mode!=='hesi'){
      this.heat??=new Heat();
      packet.heat=this.heat.update(now/1000,packet.players);
      this.receiveHeat(packet.heat);
    }
    const sendFleet=this.mode==='hesi'&&now-(this.lastFleetSend||0)>=250;if(sendFleet)this.lastFleetSend=now;for(const c of this.links.values())if(c.open){if(sendFleet){const guest=this.players.get(c.peer)||local;const packed=packFleet(nearbyTraffic(traffic,guest.distance,144,guest.x,1100));for(let part=0;part<Math.ceil(packed.length/TRAFFIC_CONFIG.packetSize);part++)c.send({type:'fleet',sequence:Math.floor(now),part,total:Math.ceil(packed.length/TRAFFIC_CONFIG.packetSize),cars:packed.slice(part*TRAFFIC_CONFIG.packetSize,(part+1)*TRAFFIC_CONFIG.packetSize)});}c.send(packet);}}
    else for(const c of this.links.values())if(c.open)c.send({type:'state',...local});
  }
}
