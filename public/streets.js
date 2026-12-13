import {CITY,GATES,RAMP_EDGE} from './track.js';

// Street position is in world XZ. The same centre lines feed the asphalt,
// map, roadside clearance and curb contacts. At crossings their widths overlap
// so the driver can turn, reverse, or continue without a scripted junction.
export const STREETS=[],CROSSINGS=[];
// Widths include two shoulders. Use 3.5 m travel lanes in both directions.
const LOCAL=4.3,MAIN=7.8,BLVD=11.3;
export const lanesPerSide=half=>Math.max(1,Math.floor((half-.65)/3.5));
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
export const BLOCKS=[];
function grid(name,xs,zs,joinDowntown=false){
 // Closed main-street blocks. Ignore incomplete edges beside the freeway.
 for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
  if(joinDowntown&&(j===1||i===1&&j>2)||name==='Warehouse Row'&&i===xs.length-1)continue;
  BLOCKS.push({x0:xs[i-1],x1:xs[i],z0:zs[j-1],z1:zs[j]});
 }
 for(const [i,x] of xs.entries())if(name!=='Warehouse Row'||i!==xs.length-1)add(name,i%2?MAIN:BLVD,[x,zs[0]],[x,joinDowntown&&!i?-1200:zs.at(-1)]);
 for(const [j,z] of zs.entries())if(j||!joinDowntown)add(name,j%2?MAIN:BLVD,[xs[0],z],[xs.at(-1),z]);
 // Break the long blocks up with shorter local streets and staggered T
 // junctions. Leave the meet, fuel stops and the two ramp mouths open.
 for(let i=1;i<xs.length;i++){
  if(xs[i]-xs[i-1]<240)continue;
  const x=Math.round(xs[i-1]+(xs[i]-xs[i-1])*(i%2 ? .46:.56));
  const end=name==='Westport'&&i===4?1:zs.length-1;
  add(name,LOCAL,[x,zs[i%3===0&&end>2?1:0]],[x,zs[end]]);
 }
 for(let j=1;j<zs.length;j++){
  if(zs[j]-zs[j-1]<270||joinDowntown&&j<=2)continue;
  const z=Math.round(zs[j-1]+(zs[j]-zs[j-1])*(j%2 ? .58:.46));
  const start=j%3===0&&xs.length>3?1:0,end=name==='Westport'&&j===3?xs.length-2:xs.length-1;
  add(name,LOCAL,[xs[start],z],[xs[end],z]);
 }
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
 return {x:-4090-Math.floor(i/2)*9,distance:CITY+1594+(i%2?1.4:-1.75),heading:Math.PI/2};
}
export const FUEL=[[-4160,-1496,Math.PI],[-6270,241,0],[3860,-700,Math.PI],[6540,-70,0]];
for(const [x,z] of FUEL)add('Fuel stop',18,[x-16,z],[x+16,z]);
add('Pier Way',LOCAL,[-6286,241],[-6300,241]);
add('Marina fuel',LOCAL,[3876,-700],[3890,-700]);
add('Terminal fuel',LOCAL,[6540,-70],[6540,0]);
add('Quayside',BLVD,[-5120,0],[-3190,0]);
add('Quayside',BLVD,[-1950,0],[-1200,0]);
add('Harbor Drive',MAIN,[-5120,-940],[-5120,0]);
avenue('Freight Way',MAIN,[-4500,-940],[-4500,-390],[-4110,0]);
avenue('Westport Avenue',BLVD,[-3990,-1260],[-3750,-1260],[-3440,-1160],[-3190,-1160]);
// Parallel streets keep shopfronts alongside the Skyline climb. Only the
// east link crosses beneath it, where the viaduct is already 15 m up.
add('Foundry Lane',LOCAL,[-3990,-1524],[-3190,-1524]);
add('Foundry Lane',LOCAL,[-3990,-1380],[-3190,-1380]);
add('Foundry Lane',LOCAL,[-3830,-1524],[-3830,-1260]);
add('Foundry Lane',MAIN,[-3670,-1524],[-3670,-1235]);
add('Foundry Lane',LOCAL,[-3330,-1524],[-3330,-1160]);
avenue('Railway Terrace',MAIN,[-3990,-1668],[-3790,-1668],[-3560,-1750],[-3190,-1668]);
add('Railway Terrace',LOCAL,[-3830,-1668],[-3830,-2240]);
add('Railway Terrace',LOCAL,[-3500,-1180],[-3500,-2240]);
add('Railway Terrace',LOCAL,[-3990,-2070],[-3190,-2070]);
add('Market Street',MAIN,[-1950,-760],[-1650,-760],[-1200,-800]);
add('Ocean Drive',BLVD,[-5120,610],[-1950,610],[-1950,420],[-1200,420]);
add('Canal Street',MAIN,[-1200,-1200],[-1200,-2060]);
add('Museum Row',MAIN,[-3190,-1160],[-3190,-2240],[-3990,-2240]);
avenue('Museum Row',MAIN,[-3190,-2240],[-2680,-2240],[-2200,-2460],[-1760,-2340],[-1200,-2340]);
add('Central Avenue',BLVD,[-2370,-1160],[-2370,-2385]);
add('Park Avenue',BLVD,[-790,-3320],[-790,-2340]);
add('Park Avenue',BLVD,[690,-3320],[690,-2340],[260,-2340]);
add('Harbor Bridge',BLVD,[-380,420],[-150,260],[810,260],[1350,460],[2170,460]);
add('Crosstown',BLVD,[260,-800],[1320,-800],[2170,-770]);
avenue('River Walk',LOCAL,[260,-1200],[1310,-1200],[1320,-800],[1050,-180],[1040,345]);
avenue('Falls Parkway',MAIN,[260,-2060],[1020,-2060],[1510,-2520],[2480,-2520],[2940,-2120],[2940,-1190]);
avenue('Riverside Drive',MAIN,[1630,-3320],[2240,-3270],[2480,-2520],[2270,-1800],[2170,-1190]);
add('Skyline Drive',MAIN,[3890,-1190],[3890,-2280],[2940,-2100],[2940,-1940]);
add('East Bridge',BLVD,[3890,0],[5420,0]);
avenue('Hillcrest',MAIN,[3890,-2280],[4670,-2150],[5090,-1650],[5420,-1440]);
avenue('East Bay',4.65,[7000,-1440],[7680,-1440],[8130,-1990],[8640,-1490],[8090,-1010],[8500,-560],[7820,-110],[7440,-220],[7000,0]);
avenue('Airport',BLVD,[5420,460],[5420,1340],[5650,1540],[6830,1540],[7080,1350],[7080,600],[7000,460]);
add('Runway',18,[5420,1820],[6880,1820]);
add('Apron',BLVD,[5612,1495],[5650,1820]);add('Apron',BLVD,[6864,1501],[6830,1820]);

// Northern route. Long sweepers, a series of hairpins, then the lake road.
avenue('North Ridge',4.65,[-5120,-2240],[-5120,-2790],[-5610,-3180],[-6220,-3000],[-6670,-3440],[-6490,-3730],[-5880,-3570],[-5640,-3890],[-6310,-4130],[-6740,-4100],[-6900,-4460],[-6580,-4760],[-5890,-4490],[-5580,-4810],[-6040,-5260],[-5000,-5520],[-4140,-4980],[-3450,-5180],[-2950,-4670],[-2360,-4480],[-1750,-3680],[-1220,-3680]);
avenue('Ridge Road',4.65,[-4500,-2240],[-4500,-3150],[-3800,-3540],[-3020,-3230],[-2580,-3620],[-1750,-3680]);
avenue('Lookout',4.65,[-5772,-3132],[-5090,-3650],[-5100,-4280],[-4740,-4590],[-4130,-4210],[-3870,-3489]);
avenue('Lakeside',4.65,[690,-3680],[690,-4760],[960,-5200],[1660,-4930],[2180,-5620],[3140,-5750],[3890,-5220],[3440,-4490],[4230,-3870],[3890,-3090],[3890,-2280]);

// The old rail yards west of downtown, the waterfront and the hills.
// The short blocks take local traffic. Longer diagonals cut across them.
grid('Warehouse Row',[-3990,-3670,-3370,-3190],[-940,-540,-220]);
add('Warehouse Row',MAIN,[-3990,-220],[-3990,0]);
add('Warehouse Row',MAIN,[-3670,-220],[-3670,0]);
add('Warehouse Row',MAIN,[-3370,-220],[-3370,0]);
add('Warehouse Row',MAIN,[-3670,-940],[-3670,-1235]);
avenue('Foundry',MAIN,[-4500,-940],[-4330,-540],[-3990,-540]);
avenue('Wharf Road',MAIN,[-6600,0],[-6600,-670],[-6330,-910],[-5770,-980],[-5120,-940]);
add('Slip Street',LOCAL,[-6300,0],[-6300,-895]);
add('Canning Street',LOCAL,[-5800,0],[-5800,-975]);
add('Beacon Street',LOCAL,[-5410,0],[-5410,-957]);
add('Dock Road',MAIN,[-6600,-330],[-5120,-330]);
add('Dock Road',LOCAL,[-6600,-670],[-5120,-655]);
avenue('Harbor Parkway',MAIN,[-6600,-670],[-6720,-1300],[-6310,-1730],[-5820,-1800],[-5520,-1594],[-5120,-1594]);
avenue('West Heights',MAIN,[-5770,-972],[-5820,-1800],[-5550,-2240],[-5120,-2240]);
add('Stadium Way',LOCAL,[-5787,-1260],[-5120,-1260]);
avenue('Coast Highway',MAIN,[-5120,0],[-4870,310],[-4570,425],[-4120,370],[-3630,160],[-3190,0]);
for(const x of [-4750,-4360,-3990,-3550])add('Pier Street',LOCAL,[x,0],[x,610]);

// Cross-town routes, the financial district around the Inner Ring and
// the upper park. Keep the cuttings at the north end of the park clear.
add('Commerce',MAIN,[-3190,-1594],[-1200,-1594]);
add('Arts Avenue',LOCAL,[-3190,-1930],[-1200,-1930]);
add('Union Street',MAIN,[-3190,-1340],[-1200,-1340]);
add('Union Street',LOCAL,[-1950,-360],[-1200,-360]);
add('Union Street',LOCAL,[-1950,-1160],[-1200,-1160]);
for(const x of [-2950,-2620,-2130,-1790,-1480])add('Old Town',LOCAL,[x,-1930],[x,-1160]);
add('Old Town',MAIN,[-2780,-2240],[-2780,-1160]);
add('Old Town',MAIN,[-1950,-2384],[-1950,-1160]);
add('Old Town',MAIN,[-1620,-2340],[-1620,0]);
add('Financial District',MAIN,[-1200,-1594],[-550,-1594]);
add('Financial District',LOCAL,[-1200,-1830],[-550,-1830]);
add('Financial District',LOCAL,[-1200,-1390],[-550,-1390]);
for(const x of [-900,-720,-550])add('Financial District',LOCAL,[x,-2060],[x,-1200]);
avenue('University',MAIN,[-3190,-2240],[-3050,-2880],[-2460,-3030],[-1450,-2900],[-1220,-3320]);
avenue('Hill Street',LOCAL,[-3990,-2240],[-3660,-2510],[-3100,-2650],[-2390,-2590],[-1740,-2780],[-1200,-2340]);
add('Campus',LOCAL,[-2770,-2240],[-2770,-2952]);
add('Campus',MAIN,[-2090,-2420],[-2090,-2980]);
add('Campus',LOCAL,[-1550,-2340],[-1550,-2922]);
avenue('Observatory',MAIN,[-4500,-2240],[-4090,-2820],[-3400,-3020],[-2820,-3270],[-2040,-3370],[-1220,-3320]);
avenue('Park Loop',LOCAL,[-790,-3320],[-560,-3160],[-520,-2640],[-160,-2450],[310,-2500],[460,-2730],[450,-3190],[690,-3320]);

// Branches on both banks, an additional bridge and a coastal route
// past the airfield. The old eastern bypass continues out of town.
avenue('North Bank',MAIN,[260,-2340],[980,-2530],[1520,-2500],[2070,-2440],[2454,-2520]);
add('Canopy Street',LOCAL,[880,-3320],[880,-2310],[1136,-2169]);
add('Civic Way',LOCAL,[1630,-3320],[1630,-2520]);
avenue('Eastbank',MAIN,[1630,-2520],[1710,-1820],[1700,-1300],[1450,-840],[1500,-290],[1650,460]);
add('Eastbank',MAIN,[1266,-1157],[2170,-1190]);
add('Eastbank',LOCAL,[1128,-360],[2170,-360]);
add('Eastbank',MAIN,[1050,0],[2170,0]);
avenue('Canal Bridge',MAIN,[260,-420],[780,-490],[1320,-800]);
add('Water Street',LOCAL,[950,-1200],[950,-2073]);
add('Water Street',LOCAL,[260,-1370],[950,-1370]);
add('Water Street',LOCAL,[260,-1850],[950,-1850]);
add('Canal Road',MAIN,[2170,-1190],[2170,-2040],[2940,-2040]);
add('Lake Avenue',MAIN,[2170,-1430],[3890,-1430]);
add('Lake Avenue',LOCAL,[2940,-1840],[3890,-1840]);
for(const x of [3220,3430])add('Lake Avenue',LOCAL,[x,-1840],[x,-1190]);
avenue('Hillcrest Drive',MAIN,[3890,-1190],[4250,-1380],[4970,-1150],[5420,-980]);
add('International',MAIN,[3890,-770],[5420,-980]);
add('International',LOCAL,[3890,-360],[5420,-510]);
add('Terminal Drive',MAIN,[3890,460],[5420,460]);
for(const [x,z] of [[4210,-1336],[4530,-1290],[4940,-1158],[5200,-1060]])add('Marina',LOCAL,[x,460],[x,z]);
avenue('Seaview',MAIN,[5420,-1440],[5780,-1930],[6460,-2120],[6870,-1910],[7000,-1440]);
add('Seaview',LOCAL,[5800,-1440],[5800,-1910]);
add('Seaview',MAIN,[6200,-1440],[6200,-2045]);
avenue('Old Coast Road',LOCAL,[7000,-980],[7550,-880],[7760,-500],[7440,-220],[7000,-510]);
add('Taxiway',LOCAL,[5980,460],[5980,870],[5420,870]);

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
  const edge={x,z,dx,dz,l,half,road,along:i===1?0:SEGMENTS.at(-1).along+SEGMENTS.at(-1).l,first:i===1,last:i===points.length-1};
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
// The actual arm lengths determine which sides of a junction get a
// crosswalk. This includes the new local streets and T junctions.
const northSouth=SEGMENTS.filter(e=>!e.dx&&e.half<15&&!e.road.gate);
const eastWest=SEGMENTS.filter(e=>!e.dz&&e.half<15&&!e.road.gate);
const corners=new Map();
for(const a of northSouth)for(const b of eastWest){
 const x=a.x,z=b.z,key=x+','+z;
 if((x-b.x)*(x-b.x-b.dx)>0||(z-a.z)*(z-a.z-a.dz)>0||a.road===b.road)continue;
 const c=corners.get(key)||{x,z,w:0,d:0,west:0,east:0,north:0,south:0,arms:{}};
 // Width at each approach can change across a junction.
 if(x>Math.min(b.x,b.x+b.dx))c.arms.west=Math.max(c.arms.west||0,b.half);
 if(x<Math.max(b.x,b.x+b.dx))c.arms.east=Math.max(c.arms.east||0,b.half);
 if(z>Math.min(a.z,a.z+a.dz))c.arms.north=Math.max(c.arms.north||0,a.half);
 if(z<Math.max(a.z,a.z+a.dz))c.arms.south=Math.max(c.arms.south||0,a.half);
 c.w=Math.max(c.w,a.half);c.d=Math.max(c.d,b.half);
 c.west=Math.max(c.west,x-Math.min(b.x,b.x+b.dx));c.east=Math.max(c.east,Math.max(b.x,b.x+b.dx)-x);
 c.north=Math.max(c.north,z-Math.min(a.z,a.z+a.dz));c.south=Math.max(c.south,Math.max(a.z,a.z+a.dz)-z);
 corners.set(key,c);
}
for(const c of corners.values())if([c.west,c.east,c.north,c.south].filter(d=>d>22).length>=3)CROSSINGS.push(c);

// The local X axis points out from the crossing. Local +Z is the
// right side of an outbound lane. Skip stubs too short for a crossing.
export function* approaches(){
 for(const {x,z,w,d,west,east,north,south,arms} of CROSSINGS){
  for(const [ux,uz,reach,width,across,turn,through] of [
   [-1,0,west,w,arms.west,south,east],[1,0,east,w,arms.east,north,west],
   [0,-1,north,d,arms.north,west,south],[0,1,south,d,arms.south,east,north]
  ]){
   if(reach<22)continue;
   yield {x,z,ux,uz,reach,width,across,turn:turn>=22,through:through>=22,major:Math.min(w,d)>=7};
  }
 }
}

export function streetDistance(x,z,out,skip,ignoreLots=false){
 let best=Infinity;
 for(const e of cells.get(cell(x,z))||[]){
  if(e.road===skip||ignoreLots&&e.half>15)continue;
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
