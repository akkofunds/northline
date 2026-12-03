// Public signaling exchanges connection metadata; game snapshots travel via WebRTC.
export class Convoy {
  constructor(onStatus,onWelcome){this.status=onStatus;this.welcome=onWelcome;this.links=new Map();this.players=new Map();this.peer=null;this.isHost=false;this.code='';this.snapshot=null;this.lastSend=0;this.name='Driver';this.generation=0;addEventListener('pagehide',()=>this.leave());}
  leave(){if(this.serverToken)fetch("/api/leave",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({token:this.serverToken}),keepalive:true}).catch(()=>{});this.serverToken=null;this.serverBusy=false;this.generation++;clearTimeout(this.timer);if(this.peer)this.peer.destroy();this.peer=null;this.links.clear();this.players.clear();this.snapshot=null;this.code='';this.isHost=false;this.status('Solo drive');}
  async joinServer(room,name){
    this.leave();const generation=this.generation;this.status('Joining server…');
    try{const r=await fetch('/api/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({room,name})});const data=await r.json();if(!r.ok)throw Error(data.error);if(generation!==this.generation){fetch('/api/leave',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:data.token})});return;}this.serverToken=data.token;this.serverName=data.name;this.code=data.room;this.lastSend=0;this.status(data.name+' · Connected');this.welcome(data);}
    catch(e){if(generation===this.generation)this.status(e.message||'Server unavailable.');}
  }
  async sendServer(local){const generation=this.generation;this.serverBusy=true;try{const r=await fetch('/api/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:this.serverToken,local}),signal:AbortSignal.timeout(4000)});const data=await r.json();if(generation!==this.generation)return;if(!r.ok){this.leave();this.status(data.error);return;}this.snapshot=data;this.players.clear();for(const p of data.players)this.players.set(p.id,p);this.status(this.serverName+' · '+data.count+'/20 drivers');this.serverFailures=0;}catch{if(generation===this.generation){this.serverFailures=(this.serverFailures||0)+1;this.status('Reconnecting to server…');if(this.serverFailures>=3){this.leave();this.status('Server disconnected. Continuing solo.');}}}finally{if(generation===this.generation)this.serverBusy=false;}}
  async open(host,code,name){
    this.leave();this.isHost=host;this.name=(name||'Driver').slice(0,18);const generation=this.generation;
    if(!window.Peer){this.status('Multiplayer library unavailable. Solo drive is ready.');return;}
    this.status('Connecting…');const room=host?crypto.randomUUID().slice(0,8):code.trim().toLowerCase();
    if(!/^[a-z0-9-]{6,40}$/.test(room)){this.status('Enter the host’s room code.');return;}
    this.peer=host?new window.Peer('midnight-v2-'+room):new window.Peer();
    this.timer=setTimeout(()=>{if(generation===this.generation&&!this.code){this.status('Connection timed out. Try another network or drive solo.');this.peer?.destroy();}},20000);
    this.peer.on('open',()=>{if(host){clearTimeout(this.timer);this.code=room;this.status('Hosting '+room+' · 1/4 drivers');}else this.attach(this.peer.connect('midnight-v2-'+room,{reliable:true,serialization:'json',metadata:{name:this.name}}),room);});
    this.peer.on('connection',c=>{if(!this.isHost||this.links.size>=3){c.on('open',()=>{c.send({type:'full'});setTimeout(()=>c.close(),200);});return;}this.attach(c,room);});
    this.peer.on('error',e=>{const message=e.type==='peer-unavailable'?'Room not found. Check the code and keep the host’s game open.':`Connection failed (${e.type||'network'}). Solo drive is available.`;this.status(message);});
    this.peer.on('disconnected',()=>this.status('Signaling disconnected · existing connections may continue'));
  }
  attach(c,room){
    c.on('open',()=>{clearTimeout(this.timer);this.links.set(c.peer,c);if(this.isHost){c.send({type:'welcome',seed:this.local?.seed,distance:this.local?.distance||0,density:this.local?.density||30});this.status('Hosting '+this.code+` · ${this.links.size+1}/4 drivers`);}else{this.code=room;this.status('Connected to '+room);}});
    c.on('data',m=>{if(!m||typeof m!=='object')return;if(m.type==='full'){this.status('Room is full (4 drivers).');return;}if(m.type==='welcome'&&!this.isHost){this.welcome(m);return;}if(m.type==='state'&&this.isHost&&Number.isFinite(m.distance)&&Number.isFinite(m.x)){this.players.set(c.peer,{id:c.peer,name:String(c.metadata?.name||'Driver').slice(0,18),x:Math.max(-9,Math.min(9,m.x)),distance:m.distance,speed:Math.max(-12,Math.min(90,Number(m.speed)||0)),heading:Number(m.heading)||0,steer:Math.max(-.7,Math.min(.7,Number(m.steer)||0)),score:Number(m.score)||0,seen:performance.now()});}if(m.type==='world'&&!this.isHost&&Array.isArray(m.players)&&Array.isArray(m.traffic)){this.snapshot=m;this.players.clear();for(const p of m.players){if(p.id!==this.peer.id&&Number.isFinite(p.x)&&Number.isFinite(p.distance))this.players.set(p.id,p);}}});
    c.on('close',()=>{this.links.delete(c.peer);this.players.delete(c.peer);if(!this.isHost){this.code='';this.snapshot=null;this.status('Host left. Continuing solo.');}else this.status('Hosting '+this.code+` · ${this.links.size+1}/4 drivers`);});
    c.on('error',()=>this.status('Peer connection failed. Some networks need a TURN relay.'));
  }
  tick(now,local,traffic){this.local=local;if(this.serverToken){if(!this.serverBusy&&now-this.lastSend>=100){this.lastSend=now;this.sendServer(local);}return;}if(!this.peer||now-this.lastSend<80)return;this.lastSend=now;
    if(this.isHost){for(const [id,p]of this.players)if(now-p.seen>10000)this.players.delete(id);const packet={type:'world',seed:local.seed,distance:local.distance,traffic,players:[{...local,id:this.peer.id,name:this.name},...this.players.values()]};for(const c of this.links.values())if(c.open)c.send(packet);}
    else for(const c of this.links.values())if(c.open)c.send({type:'state',...local});
  }
}
