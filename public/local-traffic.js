import {CITY,inCity} from './track.js';
import {CROSSINGS,BLOCKS} from './streets.js';
import {LENGTHS} from './traffic-config.js';

// A clockwise route uses the curb lane on all four sides. Adjacent blocks
// share a street and run in opposite directions. Keep the centre lanes open
// for cruising and keep local traffic off the freeway approaches.
const HALF_PHASE=16,LEG=3*HALF_PHASE,LAP=4*LEG;
const RADIUS=6.8,INSET=3.05,STOP=12;
const APPROACH=STOP+INSET-RADIUS,TURN_SPEED=5;
const LAUNCH=2*APPROACH/TURN_SPEED,ARC=RADIUS*Math.PI/2/TURN_SPEED;
const byCorner=new Map(CROSSINGS.map(c=>[c.x+','+c.z,c]));
function route(block,i){
 const {x0,x1,z0,z1}=block;
 const corners=[[x0,z0],[x1,z0],[x1,z1],[x0,z1]].map(([x,z])=>byCorner.get(x+','+z));
 if(corners.some(c=>!c||Math.min(c.w,c.d)<7))return;
 // A boulevard can narrow on the far side of the junction. Use the
 // width of the connecting arm, not the widest part of the crossing.
 const widths=corners.map((c,k)=>c.arms[['east','south','west','north'][k]]);
 if(widths.some(w=>!w||w<7))return;
 const legs=corners.map((c,k)=>{
  const next=corners[(k+1)%4];
  const [ux,uz]=[[1,0],[0,1],[-1,0],[0,-1]][k];
  const a=widths[(k+3)%4]-INSET,b=widths[k]-INSET;
  const length=Math.hypot(c.x-next.x,c.z-next.z)-a-RADIUS-widths[(k+1)%4]-STOP;
  // Centre of the quarter-circle that joins these two lane centres.
  const x=c.x+ux*(a+RADIUS)-uz*(b+RADIUS),z=c.z+uz*(a+RADIUS)+ux*(b+RADIUS);
  const duration=Math.max(29+((i*17+k*3)%7),length/14+4.5);
  // Integrate a linear 5 s acceleration and 4 s braking phase.
  const cruise=(length-2.5*TURN_SPEED)/(duration-4.5);
  return {x,z,ux,uz,length,duration,cruise};
 });
 const cars=Array.from({length:6},(_,j)=>{
  const id=10000+i*6+j,kind=[0,1,0,2,0,1,0][(id*5)%7];
  return {id,kind,color:id*7%10,length:LENGTHS[kind],offset:32*j-(i*7%11)*.4};
 });
 return {...block,legs,cars};
}
export const ROUTES=BLOCKS.map(route).filter(Boolean);
export const PARKED=[0,1,3,5,6,10,12,13,16,20].map((bay,i)=>({
 id:20000+i,kind:i%3,color:i*3%10,psi:i%2?Math.PI:0,steer:0,
 distance:CITY+1522,x:-4233+6*bay,speed:0,parked:true,length:LENGTHS[i%3]
}));

// Sample a continuous pose directly from the clock. Cars outside the
// streaming radius need no updates or packets. The same time also sets
// the signal lenses. Both directions have a one-second all-red interval.
export function streetPose(route,car,seconds){
 const time=((seconds+car.offset)%LAP+LAP)%LAP;
 const {x,z,ux,uz,length,duration,cruise}=route.legs[Math.floor(time/LEG)];
 const t=time%LEG,q=t-LAUNCH-ARC;
 let a,b,angle,speed,acceleration=0;
 if(t<LAUNCH){
  acceleration=TURN_SPEED/LAUNCH;speed=t*acceleration;
  a=-RADIUS;b=APPROACH-.5*speed*t;angle=0;
 }else if(q<0){
  speed=TURN_SPEED;angle=(t-LAUNCH)*speed/RADIUS;
  a=-RADIUS*Math.cos(angle);b=-RADIUS*Math.sin(angle);
 }else{
  angle=Math.PI/2;b=-RADIUS;
  if(q<5){
   acceleration=(cruise-TURN_SPEED)/5;speed=TURN_SPEED+acceleration*q;
   a=q*(TURN_SPEED+speed)*.5;
  }else if(q<duration-4){
   speed=cruise;a=(q-2.5)*speed+TURN_SPEED*2.5;
  }else{
   acceleration=q<duration?-cruise/4:0;
   speed=Math.max(0,duration-q)*cruise/4;a=length-.5*speed*(duration-q);
  }
 }
 car.x=x+ux*a-uz*b;car.distance=CITY-(z+uz*a+ux*b);
 car.psi=Math.atan2(uz,ux)+angle;
 car.speed=speed;car.acceleration=acceleration;car.braking=q>duration-4;
 car.signal=q<0||q>duration-4?1:0;car.steer=t>=LAUNCH&&q<0 ? .39:0;
 return car;
}

export function localTraffic(out,seconds,x,distance,range=340){
 out.length=0;
 if(!inCity(distance))return out;
 const z=CITY-distance;
 for(const route of ROUTES){
  if(x<route.x0-range||x>route.x1+range||z<route.z0-range||z>route.z1+range)continue;
  for(const car of route.cars){
   streetPose(route,car,seconds);
   if((car.x-x)**2+(car.distance-distance)**2<range*range)out.push(car);
  }
 }
 for(const car of PARKED)if((car.x-x)**2+(car.distance-distance)**2<range*range)out.push(car);
 return out;
}
