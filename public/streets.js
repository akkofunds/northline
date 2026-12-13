import {CITY,GATES,RAMP_EDGE} from './track.js';

// City streets share one open plane. The same centre lines feed the asphalt,
// map, roadside clearance and curb contacts. At crossings their widths overlap
// so the driver can turn, reverse, or continue without a scripted junction.
export const STREETS=[],CROSSINGS=[];
const add=(name,half,...points)=>STREETS.push({name,half,points});
function avenue(name,half,...p){
 const points=[p[0]];
 // Round bends with quadratic arcs, keeping straight approaches to junctions.
 for(let i=1;i<p.length-1;i++){
  const [x,z]=p[i],towards=([a,b])=>{const t=Math.min(.43,180/Math.hypot(a-x,b-z));return [x+(a-x)*t,z+(b-z)*t];};
  const a=towards(p[i-1]),b=towards(p[i+1]);points.push(a);
  for(let j=1;j<=20;j++){
   const t=j/20,u=1-t;
   points.push([u*u*a[0]+2*t*u*x+t*t*b[0],u*u*a[1]+2*t*u*z+t*t*b[1]]);
  }
 }
 add(name,half,...points,p.at(-1));
}
function grid(name,xs,zs,joinDowntown=false){
 for(const [i,x] of xs.entries()){
  add(name,i%2?9:12,[x,zs[0]],[x,joinDowntown&&!i?-1200:zs.at(-1)]);
  for(const [j,z] of zs.entries()){
   if(!CROSSINGS.some(c=>c.x===x&&c.z===z))CROSSINGS.push({x,z,w:i%2?9:12,d:j%2?9:12});
  }
 }
 for(const [j,z] of zs.entries())if(j||!joinDowntown)add(name,j%2?9:12,[xs[0],z],[xs.at(-1),z]);
}
grid('Westport',[-5120,-4800,-4500,-4230,-3990],[-2240,-1930,-1594,-1260,-940]);
grid('Harbor',[-6600,-6300,-5800,-5410,-5120],[0,310,610]);
grid('Midtown',[-3190,-2780,-2370,-1950],[-1160,-760,-360,0,420]);
grid('Downtown',[-1200,-900,-550,-180,40,260],[-2340,-2060]);
grid('Downtown',[-180,40,260],[-2060,-1594,-1200,-800,-420],true);
grid('Downtown',[-1200,-900,-550,-180],[-1200,-800,-420,0,420]);
grid('Riverside',[2170,2530,2940,3370,3890],[-1190,-770,-360,0,460]);
grid('East Bay',[5420,5800,6200,6600,7000],[-1440,-980,-510,0,460]);
grid('Uptown',[-1220,-790,-300,200,690,1130,1630],[-3680,-3320]);

// Westport station and meet. Drive straight out of the east end for Skyline.
export const PLAZA={x:-4180,z:-1555,half:46};
add('Westport meet',PLAZA.half,[-4240,PLAZA.z],[-4100,PLAZA.z]);
export function citySpawn(slot=0){
 const i=Math.abs(slot%20);
 return {x:-4090-Math.floor(i/2)*9,distance:CITY+1594-(i%2)*2.8,heading:Math.PI/2};
}
export const FUEL=[[-4160,-1496,Math.PI],[-6270,241,0],[3860,-700,Math.PI],[6540,-70,0]];
for(const [x,z] of FUEL)add('Fuel stop',18,[x-16,z],[x+16,z]);
add('Pier Way',10,[-6286,241],[-6300,241]);
add('Marina fuel',10,[3876,-700],[3890,-700]);
add('Terminal fuel',10,[6540,-70],[6540,0]);
add('Quayside',12,[-5120,0],[-3190,0]);
add('Quayside',12,[-1950,0],[-1200,0]);
add('Harbor Drive',11,[-5120,-940],[-5120,0]);
avenue('Freight Way',10,[-4500,-940],[-4500,-390],[-4110,0]);
avenue('Westport Avenue',12,[-3990,-1260],[-3750,-1260],[-3440,-1160],[-3190,-1160]);
add('Market Street',10,[-1950,-760],[-1650,-760],[-1200,-800]);
add('Ocean Drive',12,[-5120,610],[-1950,610],[-1950,420],[-1200,420]);
add('Canal Street',10,[-1200,-1200],[-1200,-2060]);
add('Museum Row',10,[-3190,-1160],[-3190,-2240],[-3990,-2240]);
avenue('Museum Row',10,[-3190,-2240],[-2680,-2240],[-2200,-2460],[-1760,-2340],[-1200,-2340]);
add('Central Avenue',12,[-2370,-1160],[-2370,-2385]);
add('Park Avenue',12,[-790,-3320],[-790,-2340]);
add('Park Avenue',12,[690,-3320],[690,-2340],[260,-2340]);
add('Harbor Bridge',12,[-380,420],[-150,260],[810,260],[1350,460],[2170,460]);
add('Crosstown',12,[260,-800],[1320,-800],[2170,-770]);
avenue('River Walk',9,[260,-1200],[1310,-1200],[1320,-800],[1050,-180],[1040,345]);
avenue('Falls Parkway',11,[260,-2060],[1020,-2060],[1510,-2520],[2480,-2520],[2940,-2120],[2940,-1190]);
avenue('Riverside Drive',10,[1630,-3320],[2240,-3270],[2480,-2520],[2270,-1800],[2170,-1190]);
add('Skyline Drive',11,[3890,-1190],[3890,-2280],[2940,-2100],[2940,-1940]);
add('East Bridge',12,[3890,0],[5420,0]);
avenue('Hillcrest',11,[3890,-2280],[4670,-2150],[5090,-1650],[5420,-1440]);
avenue('East Bay',11,[7000,-1440],[7680,-1440],[8130,-1990],[8640,-1490],[8090,-1010],[8500,-560],[7820,-110],[7440,-220],[7000,0]);
avenue('Airport',12,[5420,460],[5420,1340],[5650,1540],[6830,1540],[7080,1350],[7080,600],[7000,460]);
add('Runway',18,[5420,1820],[6880,1820]);
add('Apron',12,[5612,1495],[5650,1820]);add('Apron',12,[6864,1501],[6830,1820]);

// Northern route. Long sweepers, a series of hairpins, then the lake road.
avenue('North Ridge',10,[-5120,-2240],[-5120,-2790],[-5610,-3180],[-6220,-3000],[-6670,-3440],[-6490,-3730],[-5880,-3570],[-5640,-3890],[-6310,-4130],[-6740,-4100],[-6900,-4460],[-6580,-4760],[-5890,-4490],[-5580,-4810],[-6040,-5260],[-5000,-5520],[-4140,-4980],[-3450,-5180],[-2950,-4670],[-2360,-4480],[-1750,-3680],[-1220,-3680]);
avenue('Ridge Road',10,[-4500,-2240],[-4500,-3150],[-3800,-3540],[-3020,-3230],[-2580,-3620],[-1750,-3680]);
avenue('Lookout',9,[-5772,-3132],[-5090,-3650],[-5100,-4280],[-4740,-4590],[-4130,-4210],[-3870,-3489]);
avenue('Lakeside',10,[690,-3680],[690,-4760],[960,-5200],[1660,-4930],[2180,-5620],[3140,-5750],[3890,-5220],[3440,-4490],[4230,-3870],[3890,-3090],[3890,-2280]);

// Short street approaches finish exactly on the ramp mouths. The first
// straight is on the ramp tangent so the change of coordinates is invisible.
const feeds={
 westport:[[-3990,-1594]],midtown:[[-180,-1594]],downtown:[[260,-1594]],riverside:[[3890,-1594]],
 harbor:[[-5800,893],[-5800,610]],port:[[-5800,852]],
 eastBay:[[7080,1198]],airport:[[7080,809]],
 uptown:[[-790,-4176],[-790,-3680]],ridge:[[-1730,-3750],[-1750,-3680]]
};
for(const g of GATES){
 const d=g.on?-34:34;
 STREETS.push({name:g.r.name,half:6,gate:g,points:[[g.x,g.z],[g.x+d*g.sin,g.z-d*g.cos],...feeds[g.r.key]]});
}
export const STREET_LENGTH=STREETS.reduce((sum,{points})=>sum+points.slice(1).reduce((s,[x,z],i)=>s+Math.hypot(x-points[i][0],z-points[i][1]),0),0);

// Spatial index. Signed distance to the union of swept centre lines gives
// one continuous road edge even where several branches meet.
const cells=new Map(),cell=(x,z)=>Math.floor(x/80)*1000+Math.floor(z/80);
export const SEGMENTS=[];
for(const road of STREETS){
 const {half,points}=road;
 for(let i=1;i<points.length;i++){
  const [x,z]=points[i-1],[b,c]=points[i],dx=b-x,dz=c-z,l=Math.hypot(dx,dz);
  const edge={x,z,dx,dz,l,half,road};
  // Only the first span tapers. The ramp shoulder is wider on the right.
  if(i===1&&road.gate){
   const g=road.gate,offset=(RAMP_EDGE.right+RAMP_EDGE.left)/2;
   edge.mouth={x:g.cos*offset,z:g.sin*offset,half:(RAMP_EDGE.right-RAMP_EDGE.left)/2};
  }
  SEGMENTS.push(edge);
  const pad=half+48;
  for(let u=Math.floor((Math.min(x,b)-pad)/80);u<=Math.floor((Math.max(x,b)+pad)/80);u++)
   for(let v=Math.floor((Math.min(z,c)-pad)/80);v<=Math.floor((Math.max(z,c)+pad)/80);v++){
    const id=u*1000+v;if(!cells.has(id))cells.set(id,[]);cells.get(id).push(edge);
   }
 }
}
export function streetDistance(x,z,out,skip){
 let best=Infinity;
 for(const e of cells.get(cell(x,z))||[]){
  if(e.road===skip)continue;
  // The front axle crosses the open end just before the car centre does.
  const t=Math.max(e.mouth?-2/e.l:0,Math.min(1,((x-e.x)*e.dx+(z-e.z)*e.dz)/(e.l*e.l)));
  let dx=x-e.x-t*e.dx,dz=z-e.z-t*e.dz,half=e.half;
  if(e.mouth){
   const blend=1-Math.max(0,t);
   dx-=e.mouth.x*blend;dz-=e.mouth.z*blend;
   half+=(e.mouth.half-half)*blend;
  }
  const d=Math.sqrt(dx*dx+dz*dz)-half;
  if(d<best){best=d;if(out){out.dx=dx;out.dz=dz;out.edge=e;}}
 }
 return best;
}

// Two collision discs let the nose swing through an intersection. Their
// separating normals are transformed into the car frame for the tyre model.
// The gas stations face either north or south. Footprints are measured in
// the model's local XZ plane for the pump islands, shop and price sign.
const obstacles=[];
for(const [x,z,yaw] of FUEL){
 const dir=Math.cos(yaw);
 for(const [u,v,w,d] of [[-6.8,.3,.7,4],[6.8,.3,.7,4],[-1.5,-25,6.4,7.5],[17,-21.5,2.2,4],[-15.6,13,.25,1.55]])
  obstacles.push({x:x+dir*u,z:z+dir*v,w,d});
}
const contact={};
export function streetContacts(car,resolveContact){
 const sin=Math.sin(car.psi),cos=Math.cos(car.psi),hits=[];
 const radius=car.spec.width/2,arm=car.spec.length/2-radius;
 for(const a of [-arm,arm]){
  const x=car.x+sin*a,z=CITY-car.s-cos*a;
  let d=streetDistance(x,z,contact)+radius;
  const l=Math.hypot(contact.dx,contact.dz)||1;
  let nx=-contact.dx/l,nz=-contact.dz/l;
  for(const b of obstacles){
   const dx=x-b.x,dz=z-b.z,px=b.w+radius-Math.abs(dx),pz=b.d+radius-Math.abs(dz);
   if(px<=0||pz<=0||Math.min(px,pz)<=d)continue;
   d=Math.min(px,pz);nx=px<pz?Math.sign(dx)||1:0;nz=px<pz?0:Math.sign(dz)||1;
  }
  if(d<=0||!Number.isFinite(d))continue;
  car.x+=nx*d;car.s-=nz*d;
  const normal=[sin*nx-cos*nz,cos*nx+sin*nz];
  const impact=resolveContact(car,[a,0],normal,{x:0,y:0},Infinity,.1,.35);
  if(impact>0)hits.push({id:'curb',impact});
 }
 return hits;
}
export function recoverStreet(car){
 const along={};streetDistance(car.x,CITY-car.s,along);
 if(!along.edge)return;
 const {dx,dz}=along.edge;
 car.x-=along.dx;car.s+=along.dz;
 car.psi=Math.atan2(dx,-dz);
 if(Math.cos(car.psi-car.heading)<0)car.psi=Math.atan2(-dx,dz);
}
