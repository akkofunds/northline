export const laneX=lane=>(lane-1.5)*4;
export function trafficSpawn(i,count,rnd=Math.random){
 const behind=i%3===0;
 return {lane:Math.floor(rnd()*4),z:(behind?1:-1)*(55+i*24+rnd()*8),cruise:21+rnd()*20,color:Math.floor(rnd()*8)};
}
export function recoveryLane(traffic){
 let best=0,clearance=-1;
 for(let lane=0;lane<4;lane++){const x=laneX(lane);let gap=Infinity;for(const t of traffic)if(Math.abs(t.x-x)<2.5)gap=Math.min(gap,Math.abs(t.z));if(gap>clearance){best=lane;clearance=gap;}}
 return laneX(best);
}
export function recoverVehicle(v,heading,traffic){v.x=recoveryLane(traffic);v.heading=heading;v.speed=0;v.knockX=v.knockZ=v.yawRate=v.steer=v.lateral=0;}
