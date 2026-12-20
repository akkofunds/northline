import {deltaS,roadIndex,wrapS} from './track.js';

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const shortest=a=>Math.atan2(Math.sin(a),Math.cos(a));
const bounded=(x,limit)=>Number.isFinite(x)?clamp(x,-limit,limit):0;
// Sender time is only compared within one driver's stream. No wall clock
// sync is required. A relay may send the same observation several times.
export function cleanMotion(p){
 return {
  entrant:typeof p.entrant==='string'&&/^[0-9a-f]{8}$/.test(p.entrant)?p.entrant:null,
  sentAt:Number.isFinite(p.sentAt)&&p.sentAt>0&&p.sentAt<1e12?p.sentAt:0,
  // Radians at the front wheels. Allow the full countersteer rack on all three cars.
  steer:bounded(p.steer,1.21),lateral:bounded(p.lateral,70),yawRate:bounded(p.yawRate,4),
  slide:Math.max(0,bounded(p.slide,1)),nitro:!!p.nitro
 };
}
export function smoothRemote(pose,target,dt){
 const alpha=1-Math.exp(-24*dt),teleport=Math.hypot(pose.distance-target.distance,pose.x-target.x)>80;
 pose.x=teleport?target.x:pose.x+(target.x-pose.x)*alpha;
 pose.distance=teleport?target.distance:pose.distance+(target.distance-pose.distance)*alpha;
 pose.heading=teleport?target.heading:pose.heading+shortest(target.heading-pose.heading)*alpha;
 pose.steer+=(Number(target.steer||0)-pose.steer)*alpha;
 return pose;
}
function sample(p,t,distance){
 const sin=Math.sin(p.heading),cos=Math.cos(p.heading);
 return {...p,t,distance,dx:p.speed*sin+p.lateral*cos,ds:p.speed*cos-p.lateral*sin};
}
// Cubic endpoint velocities preserve speed across packet boundaries.
// Limit each tangent to avoid overshooting a stop or wall contact.
function curve(a,b,u,v,span,f){
 const d=b-a;
 if(Math.abs(d)<1e-6)return a;
 return a+d*f*f*(3-2*f)+f*(1-f)*((1-f)*d*clamp(u*span/d,0,2)-f*d*clamp(v*span/d,0,2));
}
function between(a,b,t,out){
 const span=b.t-a.t,f=clamp((t-a.t)/span,0,1);
 out.x=curve(a.x,b.x,a.dx,b.dx,span,f);out.distance=curve(a.distance,b.distance,a.ds,b.ds,span,f);
 out.heading=a.heading+shortest(b.heading-a.heading)*f;out.steer=a.steer+(b.steer-a.steer)*f;
}
function predict(p,t,out){
 // Coast briefly along the arc, then bleed off speed on a lost connection.
 const age=Math.max(0,t-p.t);
 const dt=age<.2?age:.2+.12*(1-Math.exp(-8.33*(age-.2)));
 const turn=p.yawRate*dt,cos=Math.cos(turn*.5),sin=Math.sin(turn*.5);
 out.x=p.x+dt*(p.dx*cos+p.ds*sin);out.distance=p.distance+dt*(p.ds*cos-p.dx*sin);
 out.heading=p.heading+turn;out.steer=p.steer;
}

export function advanceRemote(pose,p,dt,now){
 const frames=pose.frames??=[];
 const last=frames.at(-1),t=(p.sentAt||p.seen)/1000;
 const step=clamp((now-(pose.renderedAt??now))/1000,0,.1);
 pose.renderedAt=now;
 if(!last||t>last.t||!!last.sentAt!==!!p.sentAt){
  const ds=last?deltaS(p.distance,wrapS(last.distance)):0;
  const gap=last?t-last.t:0;
  if(!last||!!last.sentAt!==!!p.sentAt||gap>1||roadIndex(p.distance)!==roadIndex(wrapS(last.distance))||
    Math.hypot(ds,p.x-last.x)>12+115*gap){
   frames.length=0;frames.push(sample(p,t,p.distance));
   pose.time=t;pose.rate=1;
   pose.x=p.x;pose.distance=p.distance;pose.heading=p.heading;pose.steer=p.steer;
   return pose;
  }
  frames.push(sample(p,t,last.distance+ds));
  // Keep playback near one sample behind. Steer the clock gently toward
  // the desired delay instead of rewinding it on a late poll.
  const age=clamp((now-p.seen)/1000,0,.32);
  const error=t+age-clamp(gap*.77,.065,.18)-pose.time-step;
  pose.rate+=(clamp(1+error*.85,.86,1.14)-pose.rate)*.42;
  if(frames.length>12)frames.shift();
 }
 pose.time+=step*pose.rate;
 while(frames.length>1&&frames[1].t<=pose.time)frames.shift();
 const target=pose.target??={};
 if(frames.length>1)between(frames[0],frames[1],pose.time,target);
 else predict(frames[0],pose.time,target);
 // Keep interpolation continuous at a highway seam. Never let a correction
 // push a forward-moving driver backwards along the direction of travel.
 target.distance=pose.distance+deltaS(wrapS(target.distance),pose.distance);
 const current=frames[0],speed=Math.hypot(current.dx,current.ds);
 if(speed>2){
  const dx=current.dx/speed,ds=current.ds/speed;
  const back=Math.min(0,(target.x-pose.x)*dx+(target.distance-pose.distance)*ds);
  target.x-=back*dx;target.distance-=back*ds;
 }
 // If an outage outlasts prediction, repay the position error across
 // several frames. Real respawns were handled when inserting the packet.
 const x=pose.x,s=pose.distance;
 smoothRemote(pose,target,dt);
 const moved=Math.hypot(pose.x-x,pose.distance-s);
 const allowed=(speed*1.25+3)*step;
 if(moved>allowed){
  pose.x=x+(pose.x-x)*allowed/moved;
  pose.distance=s+(pose.distance-s)*allowed/moved;
 }
 pose.distance=wrapS(pose.distance);
 return pose;
}
