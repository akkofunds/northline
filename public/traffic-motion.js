import {deltaS,wrapS,roadIndex} from './track.js';

// Integrate motion at display frequency. Packets and the 30 Hz simulation
// only update the target. Apply small, bounded speed corrections instead
// of moving a car back to the position in a late packet.
export class TrafficMotion{
 constructor(){this.tracks=new Map();this.spare=new Map();this.visible=[];}
 sample(cars,age=0,limit=cars.length){
  const now=this.spare;now.clear();this.visible.length=0;
  for(let i=0;i<cars.length&&i<limit;i++){
   const t=cars[i];
   const s=wrapS(t.distance+t.speed*age),x=t.x+(t.vx||0)*Math.min(.28,age);
   let p=this.tracks.get(t.id);
   const error=p?deltaS(s,p.distance):Infinity;
   if(!p||roadIndex(s)!==roadIndex(p.distance)||Math.abs(error)>55||Math.abs(p.x-x)>7){
    p={...t,distance:s,x,error:0,cross:0};
   }else{
    const pos=p.distance,lateral=p.x;
    Object.assign(p,t);p.distance=pos;p.x=lateral;p.error=error;p.cross=x-lateral;
   }
   p.since=age;now.set(t.id,p);this.visible.push(p);
  }
  this.spare=this.tracks;this.tracks=now;
 }
 step(dt){
  const blend=1-Math.exp(-6*dt);
  for(const t of this.visible){
   const v=Math.max(0,t.speed),limit=Math.min(8,1+v*.34)*dt;
   const ds=Math.min(limit,Math.max(-limit,-v*dt,t.error*blend));
   const dx=Math.min(2*dt,Math.max(-2*dt,t.cross*blend));
   t.error-=ds;t.cross-=dx;
   t.distance=wrapS(t.distance+v*dt+ds);
   t.x+=(t.vx||0)*Math.max(0,Math.min(dt,.28-t.since))+dx;
   t.since+=dt;
  }
  return this.visible;
 }
}
