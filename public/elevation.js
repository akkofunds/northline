// Heights in metres. The switchbacks on the west climb to a saddle, then
// descend into the city before reaching the viaducts or a street ramp.
export function smoothRise(lo,hi,t){
 const a=Math.min(1,Math.max(0,(t-lo)/(hi-lo)));
 return a*a*(3-2*a);
}
export function streetHeight(x,z){
 if(x>=-5050||z>=-2420||x<=-8150||z<=-6540)return 0;
 const west=smoothRise(5050,6720,-x)*smoothRise(8150,7050,-x);
 const north=smoothRise(2420,3850,-z)*smoothRise(6540,5530,-z);
 return west*north*(62+6*Math.sin(x/405+z/510)+4*Math.cos(z/270));
}
// In the city frame forward is north and right is east. Gravity in the
// tyre model uses positive grade uphill and positive bank downhill.
export function streetSlope(x,z,out){
 out.g=streetHeight(x,z-.5)-streetHeight(x,z+.5);
 out.b=Math.atan(streetHeight(x-.5,z)-streetHeight(x+.5,z));
 return out;
}

// Each footprint is a square [-radius, radius] around (x,z). Keep every
// footprint outside the drivable space, even at the mountain's apron.
export const PEAKS=[
 [-8440,-3580,1200,2.1],[-7700,-6340,1100,1.85],[-5300,-7140,1350,2.1],
 [-2930,-6800,1170,1.54],[-760,-6580,990,1.8],[1410,-7440,1330,2],
 [3970,-7190,1190,1.45],[5680,-4950,900,1.84],[6950,-3690,990,1.45],
 [8750,-3730,1340,2.14],[10200,-1120,1150,1.2]
];
