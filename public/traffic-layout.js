import {LANES} from './circuit-traffic.js';
// Our carriageway's three lanes: 0 by the median (fast), 2 by the shoulder.
export const laneX=lane=>(lane-1)*4;
export const MAX_TRAFFIC=96;
export function trafficSpawn(i,count,rnd=Math.random){
 const behind=i%4===0,rank=behind?Math.floor(i/4):i-Math.floor(i/4)-1;
 const lane=rank%LANES,row=Math.floor(rank/LANES);
 return {lane,z:(behind?1:-1)*((behind?55:32)+row*28+lane*6+rnd()*5),cruise:18+(LANES-1-lane)*2.5+rnd()*3,color:Math.floor(rnd()*8)};
}
// Local stand-in before the circuit fleet takes over: lanes never change, even
// on recycling. Cars follow the road and brake for a leader.
export function stepTrafficFleet(traffic,count,player,dt,rnd=Math.random){
 for(let i=0;i<count;i++){
  const t=traffic[i];let gap=Infinity,leaderSpeed=t.cruise;
  for(let j=0;j<count;j++){const o=traffic[j],d=t.z-o.z;if(j!==i&&o.lane===t.lane&&d>0&&d<gap){gap=d;leaderSpeed=o.speed;}}
  if(Math.abs(t.x-player.x)<2.2&&t.z>0&&t.z<gap){gap=t.z;leaderSpeed=Math.max(0,player.forwardSpeed);}
  const desiredGap=8+t.speed*.65;
  const target=Math.min(t.cruise,Math.max(0,leaderSpeed+(gap-desiredGap)*.65));
  t.braking=target<t.speed-.5;t.speed+=Math.max(-7*dt,Math.min(2.3*dt,target-t.speed));
  t.z+=(player.forwardSpeed-t.speed)*dt;t.x=laneX(t.lane);t.laneYaw=0;
  if(t.z>180||t.z< -520){
   const ahead=t.z>180;let edge=ahead?-60:55;
   for(let j=0;j<count;j++)if(j!==i&&traffic[j].lane===t.lane)edge=ahead?Math.min(edge,traffic[j].z):Math.max(edge,traffic[j].z);
   t.z=edge+(ahead?-1:1)*(23+rnd()*8);t.speed=t.cruise=18+(LANES-1-t.lane)*2.5+rnd()*3;t.passed=t.z>0;
  }
 }
}
// The lane of ours with the most room around the car, for a recovery.
export function recoveryLane(traffic){
 let best=0,clearance=-1;
 for(let lane=0;lane<LANES;lane++){const x=laneX(lane);let gap=Infinity;for(const t of traffic)if(Math.abs(t.x-x)<2.5)gap=Math.min(gap,Math.abs(t.z));if(gap>clearance){best=lane;clearance=gap;}}
 return laneX(best);
}
export function recoverVehicle(v,heading,traffic){v.x=recoveryLane(traffic);v.heading=heading;v.speed=0;v.knockX=v.knockZ=v.yawRate=v.steer=v.lateral=0;}
