// Pure layout of the Northline freeway corridor (no DOM, no three.js).
// Everything is expressed in road coordinates: s = distance along the loop,
// x = lateral offset from the road centre line (+x is the lake side, right).
// The terrain, verges, structures and tree placement all share these
// functions, so the geometry builders and tests agree on every edge.
import {LOOP_LENGTH,roadPoint,wrapDistance,loopDelta,hasServiceRoad,serviceCenter,serviceRight,getRouteSeed} from './route.js';

export const SECTION=180,SECTIONS=LOOP_LENGTH/SECTION,ROW=3,FAR_ROW=15,COLUMN=30,COLUMNS=LOOP_LENGTH/COLUMN;
export const MEDIAN_X=-9.1;                       // jersey barrier centre; base faces at -9.45 / -8.75
export const ROAD_LEFT=-27.6,ROAD_RIGHT=9.4;      // paved carriageway edges
export const RAIL_LEFT=-27.2,RAIL_RIGHT=9;          // W-beam lines (faces meet the +-8.7 physics bounds)
// Three 4 m lanes each way between solid edge lines, with full shoulders.
// The oncoming carriageway mirrors ours about the median.
export const LANES=3,LANE_WIDTH=4;
export const OUR_EDGES=Object.freeze([-6,6]),ONCOMING_EDGES=Object.freeze([2*MEDIAN_X-6,2*MEDIAN_X+6]);
export const BAND_LEFT=-46,BAND_MARGIN=9,BAND_MIN_RIGHT=22; // verge band owned by road sections
export const WATER_LEVEL=-1.6,VALLEY=-.6;
export const DASH=12,DASH_PAINT=3;                // 3 m paint, 9 m gap
export const TUNNELS=Object.freeze([
 Object.freeze({start:2520,end:2940,height:36}),
 Object.freeze({start:4710,end:5250,height:44})
]);
// Bore cross-section: two carriageways split by a 1 m median wall.
export const BORE=Object.freeze({ours:Object.freeze([-8.75,10.2]),oncoming:Object.freeze([-28.2,-9.75]),ceiling:7.2,walk:.3,walkRight:8.8,walkLeft:-26.8});
export const PORTAL_TOP=11.6;
export const BRIDGES=Object.freeze([1350,3690,6030,8370]);
// Overhead sign gantries: slot = atlas sign, x = panel centre, w = width (m).
export const GANTRIES=Object.freeze([
 {s:125,signs:[{slot:0,x:-3.4,w:7.6},{slot:1,service:true,w:6.2}]},
 {s:1205,signs:[{slot:2,x:-3.8,w:7.4},{slot:4,x:4,w:7.4}]},
 {s:2285,signs:[{slot:3,x:0,w:9.2}]},
 {s:3365,signs:[{slot:5,x:-3.8,w:7.4},{slot:4,x:4,w:7.4}]},
 {s:4445,signs:[{slot:10,x:0,w:9.2}]},
 {s:5525,signs:[{slot:11,x:-3.8,w:7.4},{slot:4,x:4,w:7.4}]},
 {s:6605,signs:[{slot:2,x:0,w:9.2}]},
 {s:7685,signs:[{slot:8,x:-3.8,w:7.4},{slot:4,x:4,w:7.4}]},
 {s:8765,signs:[{slot:8,x:-3.8,w:7.4},{slot:6,x:4,w:7.4}]},
 {s:9125,signs:[{slot:8,x:-1.5,w:8.6},{slot:7,service:true,w:6.2}]}
].map(g=>Object.freeze(g)));
export const MEET_SIGN=Object.freeze({s:9262,slot:9,x:44,w:9});
export const LOUNGE=Object.freeze({s0:9300,s1:9336,x0:64,x1:80});
export const LAMP_SPACING=48,LAMP_OFFSET=24,LAMP_ARM=4.1,LAMP_HEIGHT=11.3;

const TAU=Math.PI*2;
export const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const wave=(s,k,p)=>Math.sin(TAU*k*s/LOOP_LENGTH+p);

export function tunnelAt(s){s=wrapDistance(s);for(const t of TUNNELS)if(s>=t.start&&s<t.end)return t;return null;}
// Metres inside the nearest portal; negative values are distances outside.
export function tunnelDepth(s){let best=-Infinity;for(const t of TUNNELS)best=Math.max(best,Math.min(loopDelta(s,t.start),loopDelta(t.end,s)));return best;}
export function bridgeNear(s,range){for(const b of BRIDGES)if(Math.abs(loopDelta(s,b))<range)return b;return null;}
export const gantryNear=(s,range)=>GANTRIES.find(g=>Math.abs(loopDelta(s,g.s))<range)||null;

// Right edge of pavement (main road or slip road / meet court).
export function pavedRight(s){s=wrapDistance(s);return hasServiceRoad(s)?Math.max(ROAD_RIGHT,serviceRight(s)+.35):ROAD_RIGHT;}
export function bandRight(s){return Math.max(BAND_MIN_RIGHT,pavedRight(s)+BAND_MARGIN);}
export const rightRailClosed=s=>{s=wrapDistance(s);return !hasServiceRoad(s)||serviceCenter(s)>12.9;};

function bridgeDamp(s){let d=1;for(const b of BRIDGES)d=Math.min(d,.08+.92*smooth(110,330,Math.abs(loopDelta(s,b))));return d;}
export function shoreX(s){
 s=wrapDistance(s);let x=128+36*wave(s,5,.7)+20*wave(s,11,2.2)+10*wave(s,23,4.1);
 for(const b of BRIDGES)x=Math.max(x,240-.7*Math.abs(loopDelta(s,b)));
 return Math.max(x,bandRight(s)+78);
}
const foothill=s=>Math.max(10,52+34*wave(s,3,1.3)+22*wave(s,7,.4)+14*wave(s,13,2.1));
const massif=s=>560+190*wave(s,2,.8)+120*wave(s,5,2.6)+70*wave(s,9,.3);
function tunnelRidge(t,s,x,right){
 const half=(t.end-t.start)/2,mid=t.start+half,ds=Math.abs(loopDelta(s,mid)),along=1-smooth(half-30,half+170,ds);
 if(along<=0)return 0;
 const lake=x>right?1-smooth(right+25,shoreX(s)+130,x):1;
 return t.height*along*lake*(.9+.1*Math.cos(ds*.02));
}
// Height of the natural ground in road coordinates. Inside the verge band
// (BAND_LEFT..bandRight) it is the flat valley floor the sections build on.
export function groundHeight(s,x){
 s=wrapDistance(s);const right=bandRight(s);let base=VALLEY;
 if(x>right){
  const shore=shoreX(s),d=x-right;
  base+=.45*smooth(10,60,d)*(1-smooth(shore-30,shore,x))*(.6*Math.sin(x*.043+s*.011)+.4*wave(s,41,x*.017));
  base-=10.4*smooth(shore,shore+150,x);
 }else if(x<BAND_LEFT){
  const d=BAND_LEFT-x;
  base+=foothill(s)*bridgeDamp(s)*smooth(8,240,d)*(.8+.2*Math.sin(d*.029+2*wave(s,19,.5)));
  const r1=1-Math.abs(Math.sin(TAU*9*s/LOOP_LENGTH+d*.0042+1.1)),r2=1-Math.abs(Math.sin(TAU*23*s/LOOP_LENGTH-d*.0067+.3));
  base+=massif(s)*smooth(220,2300,d)*(.42+.38*r1+.2*r2);
 }
 let h=base;
 for(const t of TUNNELS){
  const ridge=tunnelRidge(t,s,x,right);if(ridge<=0)continue;
  const din=Math.min(loopDelta(s,t.start),loopDelta(t.end,s)),lateral=x<BAND_LEFT?BAND_LEFT-x:x>right?x-right:0;
  // A V-shaped cut around each portal; the hill is never lowered below the natural ground.
  h=Math.max(h,Math.min(base+ridge,Math.max(base,11+.75*din+.9*lateral)));
 }
 return h;
}

// Terrain grid columns are every COLUMN metres. The verge band edges are the
// straight chords between column vertices, so road sections can meet the
// terrain mesh without cracks: bandEdge() returns the exact chord point.
let cache=null;
function columns(){
 const seed=getRouteSeed();if(cache&&cache.seed===seed)return cache;
 const left=[],right=[];
 for(let k=0;k<=COLUMNS;k++){const s=k*COLUMN;for(const [list,x] of [[left,BAND_LEFT],[right,bandRight(s)]]){const p=roadPoint(s,x);list.push({x,X:p.x,Z:p.z,y:groundHeight(s,x)});}}
 return cache={seed,left,right};
}
export function bandEdge(side,s){
 const list=columns()[side],w=wrapDistance(s),k=Math.min(COLUMNS-1,Math.floor(w/COLUMN)),t=(w-k*COLUMN)/COLUMN,a=list[k],b=list[k+1];
 return {x:a.x+(b.x-a.x)*t,X:a.X+(b.X-a.X)*t,Z:a.Z+(b.Z-a.Z)*t,y:a.y+(b.y-a.y)*t};
}

// Surface of the terrain strip that covers the road band over a tunnel.
export function coverHeight(s,x){const l=bandEdge('left',s),r=bandEdge('right',s),t=Math.min(1,Math.max(0,(x-l.x)/(r.x-l.x)));return l.y+(r.y-l.y)*t;}

// Median lamp stations (one twin-arm pole each).
export function lampStations(){
 const out=[];
 for(let k=0;k<LOOP_LENGTH/LAMP_SPACING;k++){const s=LAMP_OFFSET+k*LAMP_SPACING;if(tunnelDepth(s)>-14||bridgeNear(s,15)!==null||gantryNear(s,10))continue;out.push(s);}
 return out;
}
// High-mast lights around the meet court.
export const MEET_MASTS=Object.freeze([{s:9246,x:58},{s:9318,x:58},{s:24,x:60},{s:9282,x:30}]);

// Deterministic tree placement for the whole loop.
export function treePlacements(){
 const seed=getRouteSeed();let state=(seed^0x9e3779b9)>>>0;const rnd=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const out=[];
 const blocked=(s,x)=>{
  s=wrapDistance(s);
  for(const b of BRIDGES){const d=Math.abs(loopDelta(s,b));if(d<26&&x>-200&&x<240)return true;}
  for(const t of TUNNELS){const din=Math.min(loopDelta(s,t.start),loopDelta(t.end,s));if(din>-45&&din<24&&x>BAND_LEFT-30&&x<bandRight(s)+30)return true;}
  const meet=s>9200||s<200;if(meet&&x>-2&&x<bandRight(s)+22)return true;
  if(x>shoreX(s)-18)return true;
  const g=gantryNear(s,7);if(g&&x>-12&&x<bandRight(s))return true;
  return false;
 };
 const ground=(s,x)=>x<BAND_LEFT||x>bandRight(s)?groundHeight(s,x):tunnelAt(s)?coverHeight(s,x):VALLEY;
 const add=(s,x,kind,scale)=>{s=wrapDistance(s);if(blocked(s,x))return;const y=ground(s,x);if(y>360)return;
  const slope=Math.abs(ground(s,x+4)-ground(s,x-4))/8;if(slope>.9)return;
  out.push({s,x,y,kind,height:(kind?9+rnd()*5:12+rnd()*9)*scale,variant:rnd()<.5?0:1,shade:.82+rnd()*.3,turn:rnd()*TAU});};
 // Lake side: a loose maple row behind the verge, then meadow groves.
 for(let s=0;s<LOOP_LENGTH;s+=19+rnd()*14){const right=bandRight(s);add(s,right-4+rnd()*9,rnd()<.82?1:0,1);
  if(rnd()<.24){const cx=right+22+rnd()*Math.max(4,shoreX(s)-right-50),n=3+Math.floor(rnd()*5);for(let i=0;i<n;i++)add(s+(rnd()-.5)*26,cx+(rnd()-.5)*22,rnd()<.55?1:0,.9+rnd()*.3);}}
 // Tunnel hills: a wooded crest over each bore.
 for(const t of TUNNELS)for(let i=0;i<(t.end-t.start)/5;i++)add(t.start+24+rnd()*(t.end-t.start-48),-110+rnd()*(bandRight(t.start)+190),rnd()<.25?1:0,.85+rnd()*.35);
 // Mountain side: verge maples and a fir forest climbing the foothills.
 for(let s=0;s<LOOP_LENGTH;s+=7+rnd()*6){
  if(rnd()<.16)add(s,-38-rnd()*6,1,.9);
  const n=2+Math.floor(rnd()*3);for(let i=0;i<n;i++){const d=Math.pow(rnd(),1.6)*330;add(s+rnd()*8,BAND_LEFT-6-d,rnd()<.12?1:0,.8+rnd()*.5);}
 }
 return out;
}
