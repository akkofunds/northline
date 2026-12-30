import {KIND,LENGTHS,WIDTHS} from './traffic-config.js';
import {Vector3,Quaternion,MathUtils} from './assets/three.module.js';

const ease=t=>t*t*t*(10+t*(-15+6*t));

// Keep the last displayed pose in the car's frame. Blending in world
// space would leave the camera behind on a fast straight or a corner.
export class CameraMotion{
 constructor(){
  this.position=new Vector3();this.orientation=new Quaternion();
  this.origin=new Vector3();this.frame=new Quaternion();this.inverse=new Quaternion();
  this.start=new Vector3();this.rotation=new Quaternion();this.target=new Vector3();
  this.reset();
 }
 reset(){this.view=null;this.duration=0;this.center=null;this.clearance=0;}
 // Lift the chase view when a pickup or lorry would swallow the lens.
 // Measure in the other vehicle's frame so grades and bends do not
 // cause false positives. Leave nearby traffic and its physics intact.
 clearRoof(eye,up,list,states,dt,fresh){
  let required=0;
  for(let i=0;i<list.length;i++){
   const {id,kind}=list[i];
   if(kind!==KIND.pickup&&kind!==KIND.semi)continue;
   const other=states.get(id);
   if(!other||eye.distanceToSquared(other.pos)>225)continue;
   const local=this.target.subVectors(eye,other.pos),m=other.matrix.elements;
   const x=Math.abs(local.x*m[0]+local.y*m[1]+local.z*m[2]);
   const z=Math.abs(local.x*m[8]+local.y*m[9]+local.z*m[10]);
   const lateral=1-MathUtils.smoothstep(x-WIDTHS[kind]*.5,.08,1.08);
   const fore=1-MathUtils.smoothstep(z-LENGTHS[kind]*.5,.1,2.8);
   const y=local.x*m[4]+local.y*m[5]+local.z*m[6];
   if(y<-.6)continue;
   const roof=kind===KIND.semi?4.68:2.69;
   required=Math.max(required,(roof-y)*lateral*fore);
  }
  this.clearance=fresh?required:MathUtils.damp(this.clearance,required,required>this.clearance?13:4,dt);
  eye.addScaledVector(up,this.clearance);
  return this.clearance;
 }
 recenter(orbit){
  const yaw=Math.atan2(Math.sin(orbit.yaw),Math.cos(orbit.yaw));
  this.center={yaw,pitch:orbit.pitch,distance:orbit.distance,time:0};
  orbit.dragging=false;
 }
 orbit(orbit,home,dt){
  if(!this.center)return;
  if(orbit.dragging){this.center=null;return;}
  const c=this.center;c.time+=dt;
  const t=ease(Math.min(1,c.time/.52));
  orbit.yaw=c.yaw*(1-t);
  orbit.pitch=MathUtils.lerp(c.pitch,home.pitch,t);
  orbit.distance=MathUtils.lerp(c.distance,home.distance,t);
  if(t===1)this.center=null;
 }
 apply(camera,carMatrix,view,dt){
  this.origin.setFromMatrixPosition(carMatrix);
  this.frame.setFromRotationMatrix(carMatrix).normalize();
  this.inverse.copy(this.frame).invert();
  if(this.view!==null&&view!==this.view){
   // Repeated key presses pick up from the current interpolated shot.
   this.start.copy(this.position);this.rotation.copy(this.orientation);
   this.elapsed=0;
   this.duration=(this.start.length()>3||view===2) ? .60 : .36;
   this.entering=view===0&&this.start.length()>3;
   this.arc=view===2?1.05:0;
  }
  this.view=view;
  this.target.copy(camera.position).sub(this.origin).applyQuaternion(this.inverse);
  this.orientation.copy(this.inverse).multiply(camera.quaternion);
  this.position.copy(this.target);
  if(this.duration){
   this.elapsed+=dt;
   const progress=Math.min(1,this.elapsed/this.duration),t=ease(progress);
   this.position.lerpVectors(this.start,this.target,t);
   this.position.y+=this.arc*4*t*(1-t);
   // Move over the roof first, then down through the windscreen.
   // This keeps the lens out of the trunk, headrests and rear glass.
   if(this.entering){
    const across=MathUtils.smootherstep(progress,0,.88);
    const settle=MathUtils.smootherstep(progress,.72,1);
    this.position.x=MathUtils.lerp(this.start.x,this.target.x,across);
    this.position.z=MathUtils.lerp(this.start.z,this.target.z-.72,across)+.72*settle;
    this.position.y=MathUtils.lerp(this.start.y,this.target.y,MathUtils.smootherstep(progress,.45,1))+.48*4*t*(1-t);
   }
   this.orientation.slerp(this.rotation,1-t);
   camera.position.copy(this.position).applyQuaternion(this.frame).add(this.origin);
   camera.quaternion.copy(this.frame).multiply(this.orientation);
   if(t===1)this.duration=0;
  }
 }
}
