// A single, counterclockwise expressway around the bay, mountain passes and lake.
// Stations are metres from the south waterfront. The route is independent
// of the older city's ramp graph and the flat Kaze race course.
export const LOOP_LENGTH=40*1609.344;
export const SECTORS=[
 [0,'Shiba Skyline','芝浦','city'],
 [4200,'Rainbow Sound','虹橋','bay'],
 [9700,'Cape Aoi','青岬','coast'],
 [15500,'Hinoki Pass','檜峠','pine'],
 [21300,'Lake Kagami','鏡湖','lake'],
 [26800,'Maple Gorge','紅葉峡','maple'],
 [32500,'Kumo Ridge','雲峰','ridge'],
 [39100,'Cedar Valley','杉谷','pine'],
 [44600,'Sakura Hills','桜ヶ丘','sakura'],
 [49800,'West Harbour','西港','port'],
 [55100,'Akasaka Lights','赤坂','city'],
 [60400,'Canal Street','運河','canal']
].map(([start,name,jp,style])=>({start,name,jp,style}));
export function sectorAt(s){
 for(let i=SECTORS.length-1;i>=0;i--)if(s>=SECTORS[i].start)return SECTORS[i];
 return SECTORS[0];
}
export const LAKE_HEIGHT=93;
export const BORES=[[2670,3340],[13360,14460],[19460,20800],[29060,29880],[36720,38400],[42240,42980],[53160,54280],[58380,59200]];
export const CROSSINGS=[[4830,8580],[22400,24400],[33900,34960],[50540,52540],[61200,62500]];

// Intersecting tangents in plan view. Fit spiral transitions on both
// ends of every arc so steering builds progressively on corner entry.
const knots=[
 [-6400,5370],[-4860,5370],[-3950,6010],[-3080,6020],[-2030,5100],
 [-810,5100],[3800,5500],[4790,5050],[5650,5370],[6640,5060],
 [7560,3820],[7080,2850],[8020,2110],[8730,2650],[9860,1780],
 [9760,630],[8680,-60],[9060,-1410],[8490,-2170],[7650,-1690],
 [6610,-2230],[6810,-3220],[8020,-3910],[8050,-4840],[6920,-5240],
 [5990,-4890],[4760,-6060],[3430,-5920],[3180,-5000],[3960,-4300],
 [3700,-3330],[2480,-3650],[1480,-5200],[560,-5640],[-430,-5170],
 [-1130,-5580],[-1580,-6860],[-2720,-7240],[-3590,-6750],[-3930,-5660],
 [-4930,-5220],[-6070,-5750],[-6970,-5090],[-6940,-4020],[-5760,-3150],
 [-4720,-3450],[-4020,-2780],[-2980,-3040],[-1740,-2150],[-600,-2380],[490,-1740],
 [1230,-350],[2870,-730],[3700,190],[3090,1280],[1730,1470],[390,630],
 [-660,1350],[-1780,1230],[-2460,360],[-2360,-870],[-3420,-1540],[-4900,-1230],[-6940,-2600],
 [-8110,-2190],[-8460,-910],[-7550,-340],[-6400,-580],[-5970,260],
 [-7030,1030],[-8260,900],[-9270,1480],[-9070,2810],[-7970,3660],
 [-7120,3620],[-6560,4220],[-6860,4890]
];
const heights=[[0,17],[2350,11],[3200,10],[4800,24],[6650,49],[8510,23],[10700,11],
 [12700,37],[14400,32],[16700,89],[18200,75],[20700,129],[22900,113],[24950,118],
 [26700,149],[28900,104],[31100,130],[32900,181],[34800,189],[37500,127],[38600,120],
 [40700,68],[42300,86],[44900,36],[46200,55],[48400,16],[49900,13],[51500,37],
 [53500,12],[56100,21],[58100,11],[59100,12],[60800,25],[62800,13],[LOOP_LENGTH,17]];

export function makeLoop(alignPI,resample,pchip){
 const spec=knots.map(([x,z],i)=>{
  const [a,b]=knots[(i+knots.length-1)%knots.length],[c,d]=knots[(i+1)%knots.length];
  const angle=Math.abs(Math.atan2((x-a)*(d-z)-(z-b)*(c-x),(x-a)*(c-x)+(z-b)*(d-z)));
  const room=Math.min(Math.hypot(x-a,z-b),Math.hypot(c-x,d-z))*.47;
  const L=Math.min(136,.24*room);
  return {R:Math.min(1550,(room-.56*L)/Math.tan(.5*angle)),L};
 });
 const {X,Z}=alignPI(knots,spec,{closed:true});
 const station=new Float64Array(X.length);
 for(let i=1;i<X.length;i++)station[i]=station[i-1]+Math.hypot(X[i]-X[i-1],Z[i]-Z[i-1]);
 const length=station.at(-1)+Math.hypot(X[0]-X.at(-1),Z[0]-Z.at(-1));
 const elevation=pchip(heights),pts=[];
 // Keep the legacy network in its own coordinate range for saved poses.
 for(let i=0;i<X.length;i+=4){
  const s=station[i]*LOOP_LENGTH/length;
  pts.push([X[i]*LOOP_LENGTH/length,elevation(s),Z[i]*LOOP_LENGTH/length,0,s]);
 }
 const S=resample(pts,true),scale=LOOP_LENGTH/S.length;
 for(let i=0;i<S.count;i++){
  S.x[i]=S.x[i]*scale+24000;S.y[i]*=scale;S.z[i]*=scale;S.k[i]/=scale;
  S.u[i]=i*LOOP_LENGTH/S.count;
 }
 S.length=LOOP_LENGTH;S.step=LOOP_LENGTH/S.count;
 return S;
}
