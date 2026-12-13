export function smoothRemote(pose,target,dt){
 const alpha=1-Math.exp(-12*dt),teleport=Math.abs(pose.distance-target.distance)>80||Math.abs(pose.x-target.x)>80;
 pose.x=teleport?target.x:pose.x+(target.x-pose.x)*alpha;
 pose.distance=teleport?target.distance:pose.distance+(target.distance-pose.distance)*alpha;
 const delta=Math.atan2(Math.sin(target.heading-pose.heading),Math.cos(target.heading-pose.heading));
 pose.heading=teleport?target.heading:pose.heading+delta*alpha;
 pose.steer+=(Number(target.steer||0)-pose.steer)*alpha;
 return pose;
}
