import {streetDistance} from './streets.js';
// The lie of the land: where the sea, the bay inlet, the river and the
// airport channel are, and how far any point is from the expressways.
// Shared by the road builder (piers stand in the water) and the city.
import {SAMPLES as T,ROADS,ROAD_SAMPLES,PARKING,LOT,RAMP_EDGE,districtAt} from './track.js';

export const WATER_LEVEL=-1.6;
// The city's ground (streets and lots), a little under the road at grade.
export const GROUND_Y=-.15;
// The city's fine ground and buildings; coarse ground past it.
export const REGION=Object.freeze({x0:-10000,x1:10000,z0:-5600,z1:2800});

const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};
const wobble=(x,z)=>Math.sin(x*.0047+z*.0013)*38+Math.sin(x*.0119-z*.0071+1.7)*17+Math.sin(z*.0093+x*.0021+.4)*24;
// The shoreline south of the city: [x, z of the water's edge], eased
// between. The Bayshore runs along it, out over the water at both ends where
// its turnaround loops are.
const COAST=[[-16000,300],[-7350,300],[-6900,1290],[-4800,1420],[-1500,1470],[-760,1380],[820,1640],[4300,1660],[4700,1700],[5600,1600],[7350,300],[16000,300]];
// The airport's peninsula, reaching south past the shore east of the
// channel: a box with rounded corners.
const PENINSULA=Object.freeze({x0:4900,x1:7200,z0:-1000,z1:2420,r:260});
function boxDistance(x,z,b){const hx=(b.x1-b.x0)/2-b.r,hz=(b.z1-b.z0)/2-b.r,qx=Math.abs(x-(b.x0+b.x1)/2)-hx,qz=Math.abs(z-(b.z0+b.z1)/2)-hz;
 return Math.hypot(Math.max(qx,0),Math.max(qz,0))+Math.min(Math.max(qx,qz),0)-b.r;}
// The shore's z at x and its slope dz/dx.
function coastAt(x){
 if(x<=COAST[0][0])return [COAST[0][1],0];
 for(let i=1;i<COAST.length;i++){const [x1,z1]=COAST[i];if(x<=x1){const [x0,z0]=COAST[i-1],t=(x-x0)/(x1-x0);return [z0+(z1-z0)*t*t*(3-2*t),(z1-z0)*6*t*(1-t)/(x1-x0)];}}
 return [COAST[COAST.length-1][1],0];
}
// The bay inlet the bridge crosses: open to the sea, narrowing north of the
// bridge (its mouth) to its head.
const INLET=Object.freeze({head:340,west:[-380,-150],east:[690,450],mouth:1050});
// The river, from the inlet's head north through Downtown and on past
// Uptown, out of a lake well inside the city's land.
// It leaves the Inner Ring under its east side, where the ring is up on
// its viaduct (not at the north side, where it dips into the park tunnel).
const RIVER=[[150,420],[300,-150],[480,-650],[650,-1250],[820,-1780],[1170,-2040],[1600,-2090],[1980,-2460],[2360,-3220],[2650,-4150],[2820,-5000]],RIVER_HALF=44;
const LAKE=Object.freeze({x:2930,z:-5150,r:220});
// The airport channel: square across the Bayshore, which dives under it.
const CHANNEL=Object.freeze({x0:4730,x1:5210,north:-260});
// Westport's docks: slips cut into the quay.
const SLIPS=[-4450,-3900,-3350,-2800].map(x=>({x0:x,x1:x+130,north:1130}));
function segDist(px,pz,ax,az,bx,bz){const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/(dx*dx+dz*dz)));return Math.hypot(px-ax-dx*t,pz-az-dz*t);}

// Signed water field: positive over water, metres (roughly) from the shore.
// The shoreline (its zero level) is continuous everywhere, so the land cut
// along it has no steps or slivers.
export function waterField(x,z){
 const w=wobble(x,z);
 // Metres from the shore, near enough: the height above it, divided by how
 // steeply it runs.
 const [cz,slope]=coastAt(x);let f=(z-cz-w*.8)/Math.sqrt(1+slope*slope);
 f=Math.min(f,boxDistance(x,z,PENINSULA)+w*.3);
 // The inlet: banks easing from the mouth to the head, a round end.
 if(z>INLET.head-400){const t=smooth(INLET.mouth,INLET.head,z),west=INLET.west[0]+(INLET.west[1]-INLET.west[0])*t,east=INLET.east[0]+(INLET.east[1]-INLET.east[0])*t;
  const across=Math.min(x-west,east-x),cap=z-INLET.head+Math.max(0,(east-west)/2-Math.abs(x-(west+east)/2))*.6;
  f=Math.max(f,Math.min(across,cap)+w*.25);}
 // The river and the lake it comes out of.
 let d=Infinity;for(let i=1;i<RIVER.length;i++)d=Math.min(d,segDist(x,z,RIVER[i-1][0],RIVER[i-1][1],RIVER[i][0],RIVER[i][1]));
 f=Math.max(f,RIVER_HALF-d+w*.08,LAKE.r-Math.hypot(x-LAKE.x,z-LAKE.z)+w*.2);
 // The airport channel and the dock slips.
 f=Math.max(f,Math.min(x-CHANNEL.x0,CHANNEL.x1-x,z-CHANNEL.north)+w*.05);
 for(const s of SLIPS)f=Math.max(f,Math.min(x-s.x0,s.x1-x,z-s.north));
 return f;
}
export const isWater=(x,z)=>waterField(x,z)>0;

// Every road sample (8 m apart) in a hash grid, for clearance tests.
const CELL=48,grid=new Map();
for(let i=0;i<T.count;i+=4){const k=Math.floor(T.x[i]/CELL)+','+Math.floor(T.z[i]/CELL);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(i);}
// Distance to the nearest road centreline within radius (Infinity past it).
export function roadClearance(x,z,radius=80){
 const r=Math.ceil(radius/CELL),cx=Math.floor(x/CELL),cz=Math.floor(z/CELL);let best=Infinity;
 for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){const list=grid.get((cx+a)+','+(cz+b));if(list)for(const i of list){const d=Math.hypot(x-T.x[i],z-T.z[i]);if(d<best)best=d;}}
 return best;
}
// Distance to the nearest road anywhere (coarse: every 40 m of road).
const COARSE=[];for(let i=0;i<T.count;i+=20)COARSE.push(i);
export function roadDistance(x,z){let best=Infinity;for(const i of COARSE){const d=(x-T.x[i])**2+(z-T.z[i])**2;if(d<best)best=d;}return Math.sqrt(best);}

// Open ground kept clear of buildings: the park over the ring's tunnel, the
// parking area beside its ramp, the airport's runway.
export const PARK=Object.freeze({x:-150,z:-3020,r:640});
export const RUNWAY=Object.freeze({x0:5420,x1:6880,z:1820,half:120});
const lotCentre=(()=>{const S=ROAD_SAMPLES[PARKING.road],i=Math.round((PARKING.from+PARKING.to)/2/S.step),h=S.h[i],off=RAMP_EDGE.right+LOT.width/2;return {x:S.x[i]+Math.cos(h)*off,z:S.z[i]+Math.sin(h)*off,r:(PARKING.to-PARKING.from)/2+90};})();
export function reserved(x,z){
 if(streetDistance(x,z)<49||z<-4350||(x<-4900&&z<-2100)||x>7300)return true;
 if(Math.hypot(x-PARK.x,z-PARK.z)<PARK.r)return true;
 if(Math.hypot(x-lotCentre.x,z-lotCentre.z)<lotCentre.r)return true;
 if(x>RUNWAY.x0-150&&x<RUNWAY.x1+150&&Math.abs(z-RUNWAY.z)<RUNWAY.half+160)return true;
 return false;
}
export {districtAt,ROADS};
