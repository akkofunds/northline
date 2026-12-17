import {maxCornering} from './car-physics.js';
import {gp} from './course.js';
import {CITY} from './track.js';

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
// Drive the actual car around Kaze after the flag. Aim at a point ahead
// of the velocity vector, allowing the rear to settle from a sliding finish.
const hit={},aim={};
export function cooldownInput(car,out={}){
 const z=CITY-car.s;
 gp.near(car.x,z,hit);
 const v=Math.hypot(car.u,car.v),s=hit.s;
 const ahead=clamp(v*.79,13,48),p=gp.section(s+ahead,aim);
 const heading=car.psi+Math.atan2(car.v,Math.max(1,car.u));
 const dx=p.x-car.x,dz=p.z-z;
 const lateral=dx*Math.cos(heading)+dz*Math.sin(heading);
 const k=2*lateral/Math.max(1,dx*dx+dz*dz);
 const steer=clamp(k*Math.max(14,v)**2/maxCornering(v,car.spec),-1,1);
 // Preview braking distance. Leave margin for steering and grip on the
 // slower corners, then feed in power as the road opens.
 let target=32;
 for(let d=0;d<=160;d+=16){
  const curvature=Math.abs(gp.curvature(s+d));
  const limit=Math.sqrt(5.6/Math.max(.001,curvature)+2*3.8*Math.max(0,d-15));
  target=Math.min(target,limit);
 }
 const error=target-v;
 out.sport=out.analog=true;out.steer=steer;out.throttle=clamp(.13+error*.13,0,.52);
 out.brake=clamp((-error-1)*.088,0,.49);out.handbrake=out.nitro=out.reverse=false;
 return out;
}
