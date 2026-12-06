// Shared server/client tuning. This is a game setting, not a per-player density slider.
export const TRAFFIC_CONFIG=Object.freeze({vehiclesPerDirection:450,lanesPerDirection:3,laneWidth:4,vehiclesPerKmPerLane:450/(9.36*3),minKph:82,maxKph:142,length:4.6,wallWindow:12,step:1/30,renderAhead:1000,renderBehind:350,packetSize:120});
// Lane centres in road coordinates. Ours sit at -4/0/4; the oncoming
// carriageway mirrors them about the median barrier (x = -9.1). Lane 0 is the
// fast lane beside the median, lane 2 the slow lane by the shoulder, in both
// directions, so "keep right" always means a higher lane number.
export const laneX=(direction,lane)=>direction>0?(lane-1)*TRAFFIC_CONFIG.laneWidth:-18.2-(lane-1)*TRAFFIC_CONFIG.laneWidth;
export function driverProfile(random,model=0){
 // Preferred speeds spread like a real motorway: most drivers around 108 km/h
 // (sd 12), a few slow ones, the BMWs a little quicker.
 const normal=(random()+random()+random()+random()-2)*1.732;
 const kph=Math.max(TRAFFIC_CONFIG.minKph,Math.min(TRAFFIC_CONFIG.maxKph,(random()<.08?86+random()*10:108+normal*12)+(model===1?4:0)));
 return {cruise:kph/3.6,accelerationStrength:1.1+random()*1.2,comfortableBrake:1.8+random()*1.2,emergencyBrake:6.5+random()*2,reactionTime:.15+random()*.2,headway:.7+random()*.7,minimumGap:2+random()*1.5,throttleResponse:.35+random()*.35,speedResponse:.25+random()*.35,
  // Lane changing: how much a driver weighs others, how strongly they return
  // right (slow drivers most; one in ten barely bother), signal and manoeuvre times.
  politeness:.1+random()*.4,keepRight:(random()<.1?0:.08+random()*.12)+.25*Math.max(0,Math.min(1,(112-kph)/25)),signalTime:1+random()*1.2,changeTime:2.8+random()*1.6,patience:.8+random()*1.6};
}
