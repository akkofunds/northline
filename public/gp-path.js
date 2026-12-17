// Kaze GP. The first point is the timing stripe, facing east.
// Cubic centreline controls are in metres. The grid and pits sit on the
// south straight. Beyond it the circuit climbs the wooded northern ridge.
export const GP_EDGE=8.8,GP_WALL=14.45;
export const ridgeTunnel=s=>s>3430&&s<3690;
const curves=[
 [180,0,370,0,535,0],
 [633,0,660,-66,660,-152],
 [660,-251,728,-293,813,-348],
 [924,-420,937,-562,824,-597],
 [747,-621,699,-573,671,-502],
 [633,-406,611,-333,510,-333],
 [420,-333,415,-467,335,-490],
 [204,-528,98,-405,2,-377],
 [-94,-349,-163,-402,-160,-465],
 [-155,-570,-7,-573,101,-650],
 [178,-705,212,-785,161,-862],
 [114,-935,41,-944,-63,-944],
 [-240,-944,-507,-944,-636,-944],
 [-734,-944,-786,-886,-786,-811],
 [-786,-700,-654,-708,-605,-637],
 [-549,-556,-603,-486,-741,-470],
 [-845,-458,-1010,-465,-1031,-340],
 [-1055,-195,-918,-140,-820,-226],
 [-730,-305,-670,-363,-590,-333],
 [-502,-300,-549,-176,-465,-145],
 [-390,-117,-425,0,-294,0],
 [-204,0,-74,0,5,0]
];
const smooth=t=>t*t*(3-2*t);
export function hill(x,z){
 const t=Math.min(1,Math.max(0,(-z-45)/870));
 return smooth(t)*(30+9*Math.sin(x*.0065))+Math.sin(x*.009+z*.005)*5*Math.sin(Math.PI*t);
}
function path(){
 const points=[[5,0]];
 for(const [x1,z1,x2,z2,x3,z3] of curves){
  const [x,z]=points.at(-1);
  const n=Math.ceil((Math.hypot(x-x1,z-z1)+Math.hypot(x1-x2,z1-z2)+Math.hypot(x2-x3,z2-z3))/4);
  for(let i=1;i<=n;i++){
   const t=i/n,b=1-t;
   points.push([b*b*b*x+3*b*b*t*x1+3*b*t*t*x2+t*t*t*x3,b*b*b*z+3*b*b*t*z1+3*b*t*t*z2+t*t*t*z3]);
  }
 }
 // Positive bank is a raised right edge on a left-hand turn.
 const n=points.length-1;
 return points.map(([x,z],i)=>{
  const [ax,az]=points[(i+n-4)%n],[bx,bz]=points[(i+4)%n];
  const turn=Math.atan2((x-ax)*(bz-z)-(z-az)*(bx-x),(x-ax)*(bx-x)+(z-az)*(bz-z));
  const bank=Math.max(-.087,Math.min(.087,-turn*.24));
  return [x,z,hill(x,z),GP_EDGE,bank];
 });
}
export const gpPath=path();
export const gpBox=i=>[-8*i,i%2===0?-3.7:3.7];
