// A fictional Swiss mountain pass. Stations are metres along the driven
// centreline. Its road block is independent of both the old city and Kaze GP.
export const LOOP_LENGTH=40*1609.344;
export const SECTORS=[
 [0,'Lac d’Azur','lake'],
 [4400,'Val des Pins','woods'],
 [9600,'Gorge du Loup','gorge'],
 [14600,'Fichtenwald','woods'],
 [20100,'Grünsee','lake'],
 [26100,'Steinwand','gorge'],
 [31500,'Weissgrat','summit'],
 [38100,'Gletscherpass','summit'],
 [43100,'Alpenwiesen','pasture'],
 [49600,'Sonnenalp','village'],
 [54900,'Val Fleuri','pasture'],
 [59800,'Bellevue','village']
].map(([start,name,style])=>({start,name,style}));
export function sectorAt(s){
 for(let i=SECTORS.length-1;i>=0;i--)if(s>=SECTORS[i].start)return SECTORS[i];
 return SECTORS[0];
}
export const VILLAGES=[1020,5790,18700,45700,50010,51340,52600,59960,62880];
export const LOWER_LAKE=24;
export const RESERVOIR={from:20500,to:25600,height:325,width:240};
export const waterLevel=s=>s>=RESERVOIR.from&&s<=RESERVOIR.to?RESERVOIR.height:LOWER_LAKE;
export const RAILWAYS=[3830,47650];
export const BORES=[[2730,3100],[9890,10610],[15220,16020],[28700,29360],[36240,37170],[42350,42900],[54700,55260],[58000,58390]];
export const CROSSINGS=[[3650,4300],[11100,11680],[22400,23330],[33900,34500],[61300,62000]];

export const LAKE_SPAN=22900, ICE_SPAN=34190;
export const GALLERIES=[[12456,12616],[27280,27520],[37960,38128],[40880,41016]];

// Which side of the road rises into the cliff. Change banks gradually
// at the head of each valley and keep the outer edge open to the view.
export function uphill(s){
 return -Math.tanh(2.7*Math.cos((s/LOOP_LENGTH*10+.05)*Math.PI));
}
export function inside(s,ranges){
 let depth=-Infinity;
 for(const [a,b] of ranges)depth=Math.max(depth,Math.min(s-a,b-s));
 return depth;
}

// Intersecting tangents in plan view. Fit spiral transitions on both
// ends of every arc so steering builds progressively on corner entry.
const knots=[
 [-6400,5370],[-4860,5370],[-3950,6010],[-3080,6020],[-2030,5100],
 [-1010,4950],[-270,5480],[510,5250],[1550,6160],[2520,5950],[2080,4930],[3620,5500],[4790,5050],[5650,5370],[6640,5060],
 [7560,3820],[7080,2850],[8020,2110],[8730,2650],[9860,1780],
 [9720,650],[8290,410],[7710,-120],[9310,-480],[9170,-1420],[8490,-2170],[7650,-1690],
 [6610,-2230],[6810,-3220],[8020,-3910],[8130,-4680],[7140,-5200],[6100,-4460],
 [4760,-6060],[3430,-5920],[3180,-5000],[3960,-4300],
 [3700,-3330],[2480,-3650],[1480,-5200],[560,-5640],[-720,-5100],
 [-1650,-5620],[-300,-6130],[-1580,-6860],[-2720,-7240],[-3590,-6750],[-3930,-5660],
 [-4930,-5220],[-6430,-5790],[-7400,-5110],[-5850,-4760],[-7040,-4000],[-5760,-3150],
 [-4720,-3450],[-4020,-2780],[-2980,-3040],[-1740,-2150],[-600,-2380],[490,-1740],
 [1230,-350],[2870,-730],[3700,190],[3090,1280],[1730,1470],[390,630],
 [-660,1350],[-1780,1230],[-2460,360],[-2360,-870],[-3420,-1540],[-4570,-1110],[-6020,-1950],[-6650,-1420],[-7130,-2490],
 [-8110,-2190],[-8460,-910],[-7550,-340],[-6400,-580],[-5970,260],
 [-7030,1030],[-8260,900],[-9270,1480],[-9070,2810],[-7970,3660],
 [-7120,3620],[-6560,4220],[-6860,4890]
];
const heights=[[0,51],[1600,68],[3150,41],[4800,76],[6830,151],[8200,124],
 [10500,207],[13000,283],[14900,230],[18400,360],[21300,392],[22900,355],
 [24300,380],[27400,522],[29500,548],[32300,686],[34400,764],[36900,718],
 [38700,748],[41400,634],[44200,548],[46300,449],[48600,382],[50000,422],
 [52600,318],[55400,237],[58500,119],[60600,153],[63200,61],[LOOP_LENGTH,51]];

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
