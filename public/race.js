import {wrapS,deltaS,frame,laneOffset,LANES,EDGE,SAMPLES as T,ROADS,roadAt,roadIndex,sampleIndex} from './track.js';
import {CAR} from './car-physics.js';
import {WIDTHS,LENGTHS} from './traffic-config.js';

// Roll races through traffic: press T at speed on the expressway and the
// race starts from a three-second rolling count. First to the line four
// miles on wins (on the Inner Ring, a little under half a lap). Races run on
// the Bayshore Line, Skyline and the Inner Ring, never from a turnaround, a ramp or
// the parking area; take an exit and the race is over. Solo, three AI drivers in BMWs line up beside you; in a room,
// the other players within a few hundred metres join the same race.
//
// The AI drives the same road and the same traffic as you, with no lanes of
// its own: it looks 320 m ahead across the whole carriageway (shoulders
// included), works out how fast it could go along each line before it would
// have to brake for whatever is in it, and steers for the best line it can
// reach without hitting anything alongside. It brakes for the bends the way
// a quick road driver does, and backs off or pushes a little to keep the
// race close (never enough to stop you winning by driving well).
const MI=1609.344;
export const RACE=Object.freeze({length:4*MI,share:.45,countdown:3,minSpeed:15,rivals:3,joinRange:300,lost:1500,results:9});
// How far a race from s runs: four miles, or under half way round a shorter
// circuit (so how far along each driver is never ambiguous).
export const raceLength=s=>Math.min(RACE.length,roadAt(s).length*RACE.share);
const NAMES=['KAITO','VEX','NOVA','RYU','SABLE','MIRAGE'],LIVERY=[9,10,12,14,15,8];
const STEP=1/60,RANGE=320,HORIZON=4,SHOULDER_SPEED=40,HALF_L=CAR.length/2,HALF_W=CAR.width/2,MARGIN=.32,DRAG=.5*1.2*CAR.cda/CAR.mass;
const LEFT=EDGE.left+HALF_W+.35,RIGHT=EDGE.right-HALF_W-.35,LANE_EDGE=(LANES/2)*3.7;
const CANDIDATES=[];for(let x=LEFT;x<=RIGHT+1e-6;x+=.55)CANDIDATES.push(x);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
// How fast the AI takes each bend (lateral m/s2), carried back along each
// road at its braking rate so it slows before the bend, not in it.
const LIMIT=(()=>{const v=new Float32Array(T.count);
 for(const r of ROADS){const a=r.i0,n=r.count;
  for(let i=0;i<n;i++)v[a+i]=Math.min(90,Math.sqrt(8.2/Math.max(1e-5,Math.abs(T.k[a+i]))));
  for(let pass=0;pass<2;pass++)for(let i=n-1;i>=0;i--){const j=i+1<n?i+1:r.closed?0:i,limit=Math.sqrt(v[a+j]*v[a+j]+2*8*r.step);if(v[a+i]>limit)v[a+i]=limit;}}
 return v;})();
export const rivalCornerSpeed=s=>LIMIT[sampleIndex(s)];
// A race packet from another player, checked before it is used.
export function cleanRace(r){
 if(!r||typeof r!=='object'||typeof r.id!=='string'||!/^[a-z0-9]{4,12}$/.test(r.id))return null;
 const s0=Number(r.s0),length=Number(r.length),clock=Number(r.clock),done=Number(r.done)||0;
 if(!Number.isFinite(s0)||!Number.isFinite(length)||length<400||!Number.isFinite(clock)||clock<-10||clock>3600||!Number.isFinite(done)||done<0||done>3600)return null;
 const road=roadAt(s0);if(!road.closed||length>road.length/2)return null;
 return {id:r.id,s0:wrapS(s0),length,clock,done};
}

export class Rival {
 constructor(id,name,color,skill,distance,x,speed){
  Object.assign(this,{id,name,color,skill,distance,x,speed,heading:0,vx:0,acceleration:0,braking:false,targetX:x,progress:0,finished:0,
   top:73+9*skill,power:172+22*skill,corner:.94+.08*skill,slot:null,stuck:0});
 }
 // The player ran into this car: it takes the opposite impulse.
 bump(hit){this.speed=Math.max(0,this.speed-hit.impulse/CAR.mass);this.vx=clamp(this.vx-hit.normal[0]*Math.min(3,.5+hit.impact*.25),-5,5);}
}

export class Race {
 constructor({notice=()=>{},hud=null,onFinish=()=>{}}={}){
  this.notice=notice;this.hud=hud;this.onFinish=onFinish;this.rivals=[];this.state='idle';this.id='';this.clock=0;this.accumulator=0;
  this.obstacles=[];this.pool=[];this.blocked=new Uint8Array(CANDIDATES.length);this.gaps=new Float32Array(CANDIDATES.length);this.leads=new Float32Array(CANDIDATES.length);this.entrants=[];this.lastHud='';this.place=0;this.total=0;this.F={};
 }
 get active(){return this.state!=='idle';}
 status(){return {state:this.state,place:this.place,total:this.total,clock:+this.clock.toFixed(2),rivals:this.rivals.length};}
 cancel(){this.state='idle';this.rivals.length=0;this.id='';this.place=this.total=0;this.render();}
 toggle(car,options){if(this.active){this.cancel();this.notice('Race cancelled',1.5);}else this.begin(car,options);}
 // Start a race from where the player is. options: {traffic, players
 // (other players, for the room), solo}.
 begin(car,{traffic=[],players=[]}={}){
  if(this.active)return false;
  if(car.u<RACE.minSpeed){this.notice('Roll race: get above 35 mph on the expressway, then press T',2.8);return false;}
  frame(car.s,this.F);if(roadAt(car.s).kind!=='circuit'||this.F.part===2||this.F.part===3||car.x>EDGE.right){this.notice('Start a race on the expressway',2);return false;}
  this.id=Math.random().toString(36).slice(2,10).replace(/[^a-z0-9]/g,'')||'race';this.s0=wrapS(car.s);this.length=raceLength(car.s);this.clock=-RACE.countdown;this.state='countdown';
  this.finishTime=0;this.place=0;this.rivals.length=0;this.resultsShown=0;this.stopped=0;
  // In a room with other players near, race them; otherwise AI rivals.
  const near=players.some(p=>Math.abs(deltaS(p.distance,car.s))<RACE.joinRange);
  if(!near)this.spawn(car,traffic);
  this.notice(near?'Race on · the players near you are in':`Roll race · ${(this.length/MI).toFixed(1)} miles · first to the line`,2.4);return true;
 }
 // AI rivals take the free spots beside and just behind the player.
 spawn(car,traffic){
  const slots=[];for(const dz of [0,-10,10,-20,-30,20,-40])for(let lane=0;lane<LANES;lane++)slots.push([dz,laneOffset(lane)]);
  const free=([dz,x])=>{if(Math.abs(x-car.x)<2.8&&Math.abs(dz)<8)return false;
   for(const t of traffic){const d=deltaS(t.distance,car.s)-dz;if(Math.abs(d)<(t.length||4.6)/2+HALF_L+5&&Math.abs(t.x-x)<2.8)return false;}
   for(const r of this.rivals)if(Math.abs(deltaS(r.distance,car.s)-dz)<HALF_L*2+4&&Math.abs(r.x-x)<2.8)return false;return true;};
  for(const slot of slots){if(this.rivals.length>=RACE.rivals)break;if(!free(slot))continue;const i=this.rivals.length,skill=[.98,.93,.88,.95,.9,.85][i];
   const r=new Rival(i,NAMES[i],LIVERY[i],skill,wrapS(car.s+slot[0]),slot[1],car.u);r.slot={dz:slot[0],x:slot[1]};this.rivals.push(r);}
 }
 packet(){return this.active?{id:this.id,s0:+this.s0.toFixed(1),length:this.length,clock:+this.clock.toFixed(2),done:this.finishTime}:null;}
 progressOf(distance){return deltaS(distance,this.s0);}
 // dt: frame time. traffic: the vehicles to race through (the fleet, or the
 // shared snapshot near the player). players: other players ({id, name,
 // distance, x, speed, heading, race}).
 update(dt,car,traffic,players=[]){
  if(this.state==='idle'){this.join(car,players);return;}
  if(roadIndex(car.s)!==roadIndex(this.s0)){this.notice('Race over · you left the '+roadAt(this.s0).name,2.4);this.cancel();return;}
  this.clock+=dt;
  if(this.state==='countdown'&&this.clock>=0){this.state='racing';this.notice('GO',1);}
  // AI drivers, in fixed steps.
  if(this.rivals.length){this.accumulator+=dt;let n=0;while(this.accumulator>=STEP&&n<6){for(const r of this.rivals)this.drive(r,car,traffic,players);this.accumulator-=STEP;n++;}if(n>=6)this.accumulator=0;}
  // Standings: finished first (by time), then by how far along.
  const me={name:'YOU',me:true,progress:this.progressOf(car.s),done:this.finishTime},entrants=[me];
  for(const r of this.rivals){r.progress=this.progressOf(r.distance);entrants.push({name:r.name,progress:r.progress,done:r.finished,rival:r});}
  for(const p of players){const race=p.race;if(!race||race.id!==this.id||roadIndex(p.distance)!==roadIndex(this.s0))continue;entrants.push({name:p.name||'Driver',progress:this.progressOf(p.distance),done:race.done||0});}
  if(this.state!=='countdown'){
   for(const r of this.rivals)if(!r.finished&&r.progress>=this.length)r.finished=this.clock;
   if(!this.finishTime&&me.progress>=this.length){this.finishTime=me.done=this.clock;}
  }
  entrants.sort((a,b)=>(a.done&&b.done)?a.done-b.done:a.done?-1:b.done?1:b.progress-a.progress);
  this.entrants=entrants;this.total=entrants.length;this.place=entrants.indexOf(me)+1;
  if(this.state==='racing'){
   if(this.finishTime){this.state='finished';this.resultsShown=0;const place=this.place;this.notice(place===1?'You win':'Finished P'+place,3);this.onFinish(place,this.total,this.finishTime);}
   else{const leader=entrants[0];if(leader!==me&&leader.progress-me.progress>RACE.lost){this.state='finished';this.place=0;this.notice('Race lost · too far behind',2.5);}
    this.stopped=car.u<3?this.stopped+dt:0;if(this.stopped>6){this.notice('Race abandoned',2);this.cancel();return;}}
  }
  if(this.state==='finished'){this.resultsShown+=dt;if(this.resultsShown>RACE.results){this.cancel();return;}}
  this.render();
 }
 // Join a race another player in the room started near here.
 join(car,players){
  for(const p of players){const race=p.race;if(!race||race.clock>-.4||Math.abs(deltaS(car.s,race.s0))>RACE.joinRange)continue;
   this.id=race.id;this.s0=race.s0;this.length=race.length;this.clock=race.clock;this.state='countdown';this.finishTime=0;this.place=0;this.rivals.length=0;this.resultsShown=0;this.stopped=0;
   this.notice('Race on with '+(p.name||'a driver')+' · first to the line',2.4);return;}
 }
 // One AI driver for one step.
 drive(r,car,traffic,players){
  const obstacles=this.gather(r,car,traffic,players),blocked=this.blocked,gaps=this.gaps,leads=this.leads;
  // Each line across the road: blocked alongside (or by whatever the car
  // would reach before it got across), and the first thing ahead on it.
  let here=0,best=Infinity;
  for(let i=0;i<CANDIDATES.length;i++){const x=CANDIDATES[i];blocked[i]=0;gaps[i]=RANGE;leads[i]=r.top;if(Math.abs(x-r.x)<best){best=Math.abs(x-r.x);here=i;}
   // Alongside, or close behind (it could close the door), or so close ahead
   // that it would be reached while crossing. Tucked in behind something at
   // its speed, the car can always pull out: moving away from it is never
   // blocked by it, however close it is (or the car would sit on its corner,
   // pulling out and braking back in turn).
   for(const o of obstacles){if(Math.abs(o.x-x)>=o.w+HALF_W+MARGIN)continue;const reach=o.half+HALF_L;
    const away=o.dz>0&&r.speed-o.speed<.5&&Math.abs(o.x-x)>Math.abs(o.x-r.x);
    if(!away&&o.dz>-reach-1.2&&o.dz<reach+.3+Math.max(0,r.speed-o.speed)*.55)blocked[i]=1;
    if(o.dz>0){const gap=o.dz-o.half-HALF_L;if(gap<gaps[i]){gaps[i]=gap;leads[i]=o.speed;}}}}
  // What each line is worth: the average speed the car would hold along it
  // over the next few seconds, closing at the speed it wants to go (or it
  // would settle in behind anything) and then stuck behind whatever is in it.
  // The hard shoulder is for getting past a jam, at a speed you could
  // survive next to a wall, not a racing line.
  const cruise=Math.max(r.speed,Math.min(r.top,rivalCornerSpeed(r.distance)*r.corner));
  const value=i=>{const shoulder=Math.abs(CANDIDATES[i])>LANE_EDGE,vc=shoulder?Math.min(cruise,SHOULDER_SPEED)-3:cruise,closing=vc-leads[i];
   if(gaps[i]>=RANGE-1||closing<=.3)return vc;const t=Math.max(0,gaps[i]-6)/closing;return t>=HORIZON?vc:(vc*t+leads[i]*(HORIZON-t))/HORIZON;};
  let target=here,score=-Infinity;
  const consider=i=>{const x=CANDIDATES[i];
   let s=value(i)-1.1*Math.abs(x-r.x)+(Math.abs(x-r.targetX)<.6?1:0);
   for(let lane=0;lane<LANES;lane++)if(Math.abs(x-laneOffset(lane))<.3)s+=.4;
   if(s>score){score=s;target=i;}};
  consider(here);
  for(let i=here-1;i>=0&&!blocked[i];i--)consider(i);
  for(let i=here+1;i<CANDIDATES.length&&!blocked[i];i++)consider(i);
  r.targetX=CANDIDATES[target];
  // Speed: the bend ahead, the line it is on (or the line it is moving to,
  // if it gets there before it reaches what is in front), the race.
  const lead=r.progress-this.progressOf(car.s);let power=r.power,corner=r.corner;
  if(this.state==='racing'){if(lead>120)power*=Math.max(.8,1-(lead-120)/1400);else if(lead<-80){power*=Math.min(1.2,1+(-lead-80)/1100);corner*=1.03;}}
  // The car in front on the line it is on, and how hard it would have to
  // brake to keep off it.
  const maxLat=Math.min(5.2,1.6+r.speed*.05),latAcc=Math.min(9,4+r.speed*.07);
  let gap=Infinity,leadSpeed=0;
  for(const o of obstacles){if(o.dz<=0||Math.abs(o.x-r.x)>=o.w+HALF_W+MARGIN)continue;const g=o.dz-o.half-HALF_L;if(g<gap){gap=g;leadSpeed=o.speed;}}
  const closing=r.speed-leadSpeed,need=gap<Infinity&&closing>0?closing*closing/(2*Math.max(.4,gap-2.5)):0;
  // Moving to another line it will reach before it gets to that car, with
  // room to brake if the gap shuts: it keeps its speed for the new line.
  const swerving=target!==here&&gap<Infinity&&(closing<=.5||gap-2>closing*(Math.abs(r.targetX-r.x)/maxLat+.25)+closing*closing/18);
  const line=swerving?this.lineSpeed(obstacles,r.targetX):this.lineSpeed(obstacles,r.x);
  let want=Math.min(r.top,rivalCornerSpeed(r.distance)*corner,line,Math.abs(r.x)>LANE_EDGE-.3?SHOULDER_SPEED+4:Infinity);
  if(this.state==='countdown'&&r.slot){const dz=deltaS(r.distance,car.s);want=Math.min(want,Math.max(0,car.u+clamp((r.slot.dz-dz)*.6,-4,4)));}
  if(this.state==='finished'&&r.finished)want=Math.min(want,30);
  let a;
  if(r.speed<want&&(swerving||need<2))a=Math.min(Math.min(7.4,power/Math.max(6,r.speed))-DRAG*r.speed*r.speed,(want-r.speed)*2.5+.3);
  else a=-Math.min(9.8,Math.max(r.speed>want?(r.speed-want)*2.6+.4:0,swerving?0:need*1.15));
  r.speed=Math.max(0,r.speed+a*STEP);r.acceleration=a;r.braking=a<-1.2;
  // Steering: quick, but within what the tyres allow at this speed.
  const desired=clamp((r.targetX-r.x)*1.9,-maxLat,maxLat);
  r.vx+=clamp(desired-r.vx,-latAcc*STEP,latAcc*STEP);r.x=clamp(r.x+r.vx*STEP,LEFT,RIGHT);if(r.x===LEFT||r.x===RIGHT)r.vx=0;
  r.distance=wrapS(r.distance+r.speed*STEP);r.heading=Math.atan2(r.vx,Math.max(5,r.speed));
  // Contact with traffic (the planner leaves room, so this is a scrape).
  for(const o of obstacles){const dz=o.dz-r.speed*STEP+o.speed*STEP;if(Math.abs(o.x-r.x)<o.w+HALF_W&&Math.abs(dz)<o.half+HALF_L){
   if(dz>0)r.speed=Math.min(r.speed,Math.max(0,o.speed-1.5));const push=Math.sign(r.x-o.x)||1;r.vx=push*1.5;r.x=clamp(r.x+push*.05,LEFT,RIGHT);}}
 }
 // The fastest a car could drive along line x and still brake (6 m/s2) to
 // the speed of whatever is ahead on it, keeping six metres.
 lineSpeed(obstacles,x){
  let v=Infinity;
  for(const o of obstacles){if(Math.abs(o.x-x)>=o.w+HALF_W+MARGIN)continue;const gap=o.dz-o.half-HALF_L;if(o.dz<=0)continue;
   const s=gap>4.5?Math.max(0,o.speed)+Math.sqrt(15*(gap-4.5)):Math.max(0,o.speed-(4.5-gap)*.6);if(s<v)v=s;}
  return v;
 }
 // What is around a rival: traffic, the player, the other rivals, other players.
 gather(r,car,traffic,players){
  const list=this.obstacles,pool=this.pool;list.length=0;let n=0;
  const add=(dz,x,speed,half,w)=>{const o=pool[n]||(pool[n]={});n++;o.dz=dz;o.x=x;o.speed=speed;o.half=half;o.w=w;list.push(o);};
  for(const t of traffic){const dz=deltaS(t.distance,r.distance);if(dz<-30||dz>RANGE)continue;const k=t.kind|0;add(dz,t.x,t.speed,(t.length||LENGTHS[k])/2,(WIDTHS[k]||1.9)/2);}
  let dz=deltaS(car.s,r.distance);if(dz>-30&&dz<RANGE)add(dz,car.x,car.u*Math.cos(car.psi),HALF_L,HALF_W+.15);
  for(const o of this.rivals){if(o===r)continue;dz=deltaS(o.distance,r.distance);if(dz>-30&&dz<RANGE)add(dz,o.x,o.speed,HALF_L,HALF_W);}
  for(const p of players){dz=deltaS(p.distance,r.distance);if(dz>-30&&dz<RANGE)add(dz,p.x,p.speed||0,HALF_L,HALF_W);}
  return list;
 }
 // The race panel: count, place, distance to go, the field, then results.
 render(){
  const hud=this.hud;if(!hud)return;
  let html='';
  if(this.state==='countdown'){const n=Math.ceil(-this.clock);html=`<b class="race-count">${n>0?n:'GO'}</b>`;}
  else if(this.state==='racing'||this.state==='finished'){
   const me=this.entrants.find(e=>e.me),left=Math.max(0,this.length-(me?.progress||0));
   const rows=this.entrants.slice(0,6).map((e,i)=>{const gap=e.me||!me?'':e.done&&me.done?'+'+(e.done-me.done).toFixed(1)+'s':((e.progress-me.progress)>=0?'+':'')+Math.round(e.progress-me.progress)+' m';
    return `<li class="${e.me?'me':''}${e.done?' done':''}"><i>${i+1}</i><span>${e.name}</span><em>${e.done?formatTime(e.done):gap}</em></li>`;}).join('');
   html=this.state==='finished'
    ?`<div class="race-head"><b>${this.place?'P'+this.place:'DNF'}</b><small>/${this.total}</small><span>${this.finishTime?formatTime(this.finishTime):'RACE OVER'}</span></div><ol>${rows}</ol>`
    :`<div class="race-head"><b>P${this.place}</b><small>/${this.total}</small><span>${(left/MI).toFixed(2)} MI</span></div><ol>${rows}</ol>`;
  }
  if(html!==this.lastHud){this.lastHud=html;hud.innerHTML=html;hud.hidden=!html;}
 }
}
const formatTime=t=>{const m=Math.floor(t/60),s=t-m*60;return m+':'+(s<10?'0':'')+s.toFixed(2);};
