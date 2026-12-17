// Kaze GP. The first point is the timing stripe, facing east.
// Cubic centreline controls are in metres. The grid and pits sit on the
// south straight. Beyond it the circuit winds through the northern woods.
export const GP_EDGE=8.8,GP_WALL=14.45;
export const GP_LAPS=2;
export const TUNNEL_IN=10320,TUNNEL_OUT=10740;
export const ridgeTunnel=s=>s>TUNNEL_IN&&s<TUNNEL_OUT;
const curves=[
 // Pit straight, first left and the east switchbacks.
 [230,0,535,0,690,0],
 [790,0,835,-54,835,-146],
 [835,-262,895,-340,999,-340],
 [1114,-340,1090,-196,1196,-196],
 [1278,-196,1303,-304,1404,-304],
 [1512,-304,1603,-202,1725,-202],
 // The bowl tightens onto a long diagonal braking zone.
 [1848,-202,1945,-312,1945,-452],
 [1945,-606,1902,-746,1784,-746],
 [1657,-746,1520,-597,1428,-541],
 [1328,-480,1220,-503,1220,-588],
 [1220,-670,1346,-717,1346,-836],
 [1346,-926,1280,-988,1170,-988],
 [935,-988,786,-795,671,-502],
 // The infield. Alternate the radius through the esses.
 [633,-406,611,-333,510,-333],
 [420,-333,415,-467,335,-490],
 [204,-528,98,-405,2,-377],
 [-94,-349,-163,-402,-160,-465],
 [-155,-570,-7,-573,101,-650],
 [215,-731,198,-826,125,-904],
 [42,-993,-21,-1034,21,-1136],
 [78,-1274,360,-1161,540,-1280],
 [732,-1407,755,-1670,518,-1670],
 // Back straight and a left-right chicane on the way into the gallery.
 [130,-1670,-483,-1670,-765,-1670],
 [-878,-1670,-897,-1540,-987,-1540],
 [-1075,-1540,-1109,-1644,-1220,-1644],
 [-1360,-1644,-1450,-1561,-1450,-1443],
 [-1450,-1325,-1300,-1270,-1140,-1270],
 [-971,-1270,-740,-1320,-640,-1280],
 [-537,-1239,-554,-1109,-676,-1109],
 // West sweep, double apex and stadium approach.
 [-805,-1109,-872,-1178,-986,-1100],
 [-1135,-998,-1223,-842,-1425,-832],
 [-1660,-820,-1765,-770,-1765,-588],
 [-1765,-363,-1481,-220,-1381,-467],
 [-1320,-618,-1310,-745,-1120,-745],
 [-995,-745,-957,-885,-847,-888],
 [-765,-890,-745,-830,-698,-756],
 [-659,-695,-603,-660,-582,-585],
 [-560,-506,-646,-470,-741,-470],
 [-845,-470,-1010,-465,-1031,-340],
 [-1055,-195,-918,-140,-820,-226],
 [-730,-305,-670,-363,-590,-333],
 [-502,-300,-549,-176,-465,-145],
 [-390,-117,-425,0,-294,0],
 [-204,0,-74,0,5,0]
];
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
 return points.map(([x,z])=>[x,z,0,GP_EDGE,0]);
}
export const gpPath=path();
export const GP_KM=(gpPath.reduce((sum,[x,z],i,a)=>i?sum+Math.hypot(x-a[i-1][0],z-a[i-1][1]):0,0)/1000).toFixed(2);
export const gpBox=i=>[-8*i,i%2===0?-3.7:3.7];
