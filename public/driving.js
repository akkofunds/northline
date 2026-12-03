export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
export function createVehicle(){return {x:2.25,speed:0,heading:0,knockX:0,knockZ:0,yawRate:0,steer:0,acceleration:0,lateral:0,pitch:0,roll:0,distance:0,gear:1,rpm:900};}
export function stepVehicle(v,input,dt){
 dt=clamp(dt,0,.05);const old=v.speed;
 const throttle=clamp(input.throttle,0,1),brake=clamp(input.brake,0,1);
 const engine=throttle*(8.2-Math.min(v.speed,90)*.052),drag=.26+v.speed*v.speed*.00068;
 if(input.reverse&&v.speed<.5)v.speed=clamp(v.speed-4*dt,-10,.5);
 else if(v.speed<0)v.speed=Math.min(0,v.speed+(brake*13.2+throttle*10+.6)*dt);
 else v.speed=clamp(v.speed+(engine-drag-brake*13.2-(input.handbrake?6:0))*dt,0,86);
 v.acceleration=damp(v.acceleration,(v.speed-old)/Math.max(dt,.001),5,dt);
 // Bicycle steering: centering the wheels stops turning, it never resets heading.
 const maxSteer=.62/(1+Math.abs(v.speed)*.016);
 v.steer=damp(v.steer,clamp(input.steer,-1,1)*maxSteer,input.steer?9:8,dt);
 const desired=v.speed/2.82*Math.tan(v.steer);
 const grip=(input.handbrake?5.5:input.assisted?11.5:10.5)/Math.max(Math.abs(v.speed),1);
 // Smooth tire saturation rather than an abrupt yaw clamp. Scrubbing tires
 // lose speed, allowing a held turn to tighten instead of staying on one radius.
 v.gripUsage=Math.abs(desired)/Math.max(grip,.001);
 const targetYaw=grip*Math.tanh(desired/Math.max(grip,.001));
 v.yawRate=damp(v.yawRate||0,targetYaw,11,dt);
 const scrub=Math.min(5.5,Math.max(0,v.gripUsage-1)*1.5);
 v.speed=Math.sign(v.speed)*Math.max(0,Math.abs(v.speed)-scrub*dt);
 v.heading+=v.yawRate*dt;
 v.knockX=damp(v.knockX||0,0,5,dt);v.knockZ=damp(v.knockZ||0,0,5,dt);
 v.lateral=Math.sin(v.heading)*v.speed+v.knockX;
 v.x+=v.lateral*dt;v.distance+=(Math.cos(v.heading)*v.speed+v.knockZ)*dt;
 v.pitch=damp(v.pitch,clamp(-v.acceleration*.0006,-.008,.008),5,dt);
 v.roll=damp(v.roll,0,5,dt);
 v.gear=v.speed<-.1?'R':Math.max(1,Math.min(6,1+Math.floor(v.speed/14)));
 v.rpm=900+Math.min(1,(v.speed%14)/14)*5900+throttle*400;
 return v;
}
