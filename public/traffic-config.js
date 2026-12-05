// Shared server/client tuning. This is a game setting, not a per-player density slider.
export const TRAFFIC_CONFIG=Object.freeze({vehiclesPerDirection:450,vehiclesPerKmPerLane:450/(9.36*4),lanesPerDirection:4,minKph:80,maxKph:130,step:1/30,renderAhead:1000,renderBehind:350,packetSize:120});
export function driverProfile(random){
 const normal=(random()+random()+random()+random())/4;
 const range=TRAFFIC_CONFIG.maxKph-TRAFFIC_CONFIG.minKph;
 const kph=TRAFFIC_CONFIG.minKph+(random()<.12?random():normal)*range;
 return {cruise:kph/3.6,accelerationStrength:1.2+random()*1.3,comfortableBrake:1.8+random()*1.4,emergencyBrake:6.5+random()*2,reactionTime:.25+random()*.45,headway:1.5+random(),minimumGap:3+random()*2,throttleResponse:.5+random()*.7,speedResponse:.7+random()*.9};
}
