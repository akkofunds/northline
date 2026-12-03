import {clamp} from './driving.js';
// Oriented rectangles in road coordinates (forward is increasing distance).
export function overlapCars(a,b){
 const axes=[...basis(a.heading),...basis(b.heading)];let depth=Infinity,normal;
 const delta={x:a.x-b.x,z:a.z-b.z};
 for(const axis of axes){const radius=o=>{const [right,forward]=basis(o.heading);return Math.abs(dot(right,axis))*o.width/2+Math.abs(dot(forward,axis))*o.length/2;};
 const separation=dot(delta,axis),penetration=radius(a)+radius(b)-Math.abs(separation);
 if(penetration<=0)return null;if(penetration<depth){depth=penetration;const sign=separation<0?-1:1;normal={x:axis.x*sign,z:axis.z*sign};}}
 return {depth,normal};
}
const dot=(a,b)=>a.x*b.x+a.z*b.z;
function basis(h){return [{x:Math.cos(h),z:-Math.sin(h)},{x:Math.sin(h),z:Math.cos(h)}];}
export function resolveImpact(v,hit,otherVelocity={x:0,z:0},otherMass=Infinity){
 const n=hit.normal;const vx=Math.sin(v.heading)*v.speed+(v.knockX||0),vz=Math.cos(v.heading)*v.speed+(v.knockZ||0);
 const closing=Math.max(0,-((vx-otherVelocity.x)*n.x+(vz-otherVelocity.z)*n.z));
 const share=otherMass===Infinity?1:otherMass/(1650+otherMass);
 const impulse=closing*1.08*share;
 const nx=vx+n.x*impulse,nz=vz+n.z*impulse;
 v.speed=clamp(nx*Math.sin(v.heading)+nz*Math.cos(v.heading),-12,86);
 v.knockX=nx-Math.sin(v.heading)*v.speed;v.knockZ=nz-Math.cos(v.heading)*v.speed;
 v.x+=n.x*(hit.depth+.002);v.distance+=n.z*(hit.depth+.002);
 // Small glancing yaw response; no arbitrary heading reset or universal speed cut.
 v.yawRate=clamp((v.yawRate||0)+(n.x*Math.cos(v.heading)-n.z*Math.sin(v.heading))*closing*.012,-.7,.7);
 return closing;
}
export function resolveBarriers(v,roadHeading,bounds={left:-8.7,right:8.7}){
 const relative=v.heading-roadHeading;
 const halfWidth=Math.abs(Math.cos(relative))*1.0+Math.abs(Math.sin(relative))*2.325;
 const contacts=[];
 for(const side of [-1,1]){const limit=(side>0?bounds.right:-bounds.left)-halfWidth;const depth=side*v.x-limit;if(depth>0){const n={x:-side*Math.cos(roadHeading),z:side*Math.sin(roadHeading)};const impact=resolveImpact(v,{depth,normal:n});contacts.push({id:side>0?'right-barrier':'left-barrier',impact});}}
 return contacts;
}
