export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
export function createVehicle(){return {x:2.25,speed:0,heading:0,steer:0,acceleration:0,lateral:0,pitch:0,roll:0,distance:0,gear:1,rpm:900};}
export function stepVehicle(v,input,dt){
  dt=clamp(dt,0,.05);const old=v.speed;
  const throttle=clamp(input.throttle,0,1),brake=clamp(input.brake,0,1);
  const engine=throttle*(9.5-Math.min(v.speed,90)*.061);
  const drag=.35+v.speed*v.speed*.00062;
  v.speed=clamp(v.speed+(engine-drag-brake*19)*dt,0,86);
  v.acceleration=damp(v.acceleration,(v.speed-old)/Math.max(dt,.001),5,dt);
  const maxSteer=.48/(1+v.speed*.065);
  v.steer=damp(v.steer,clamp(input.steer,-1,1)*maxSteer,input.assisted?8:6,dt);
  const lateralTarget=(v.steer/maxSteer)*Math.min(v.speed*.22,input.assisted?7.5:9);
  const yawTarget=Math.atan2(lateralTarget,Math.max(v.speed,1));
  v.heading=damp(v.heading,yawTarget,input.assisted?7:5.5,dt);
  v.lateral=Math.sin(v.heading)*v.speed;
  v.x+=v.lateral*dt;v.distance+=Math.cos(v.heading)*v.speed*dt;
  v.pitch=damp(v.pitch,-v.acceleration*.0022,5,dt);
  v.roll=damp(v.roll,-v.steer*v.speed*.006,5,dt);
  v.gear=Math.max(1,Math.min(6,1+Math.floor(v.speed/14)));
  v.rpm=900+Math.min(1,(v.speed%14)/14)*5900+throttle*400;
  return v;
}
