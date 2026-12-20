import {makeLoop,BORES,CROSSINGS,sectorAt} from './grand-loop.js';
import {streetHeight} from './elevation.js';
// A session uses one surface for the player, remote cars and tyre forces.
let ground=streetHeight,groundSlope=null;
export function setSurface(sample=streetHeight,slope=null){ground=sample;groundSlope=slope;}
export function surfaceSlope(x,z,out){
 if(groundSlope)return groundSlope(x,z,out);
 out.g=ground(x,z-.5)-ground(x,z+.5);
 out.b=Math.atan(ground(x-.5,z)-ground(x+.5,z));
 return out;
}
// Northline City Expressway: a network of elevated roads through an original
// city by the sea.
//
// Three circuits share traffic. Skyline crosses the city and climbs into the
// northern hills. Surface streets and freeway ramps share the same world.
// The Bayshore Line runs east along the coast (the
// eastbound carriageway), crosses the bay on a cable-stayed bridge, dives
// under the airport channel and, at the east end, a wide three-lane loop
// turns it round onto the westbound carriageway beside it; that one runs
// back to the harbour, where a second loop turns it east again. The Inner
// Ring circles downtown one way (anticlockwise on the map), with technical
// corners and a tunnel under the park. Ramps join them at a west and an east
// junction, and a parking area beside the Bayshore is where drivers meet.
//
// Every road is a block of one global distance coordinate: road i covers
// [i*BLOCK, i*BLOCK + length). A circuit wraps within its block; a ramp runs
// from 0 to its length. A ramp leaves a road from an extra lane on its right
// (the road is AUX wider there, up to the nose) and joins one the same way:
// crossing a nose line moves a car from one block to the other, its world
// position and heading unchanged (see transfer).
//
// Coordinates: y up, ground at 0. Heading h: forward is (sin h, 0, -cos h),
// so h = 0 is north and h = PI/2 east; curvature k = dh/ds is positive
// turning right. Lateral offsets x are measured to the right of the
// direction of travel from the road's centreline. Decks are flat across
// (bank b is always 0, kept for the frame's shape).

export const LANE_WIDTH=3.7,LANES=3,STEP=2;
// Lane 0 is the fast lane beside the median, lane 2 the slow lane.
export const laneOffset=lane=>(lane-1)*LANE_WIDTH;
// Barrier faces either side of a carriageway (median side left) and its deck.
export const EDGE=Object.freeze({left:-6.9,right:8.4});
export const DECK=Object.freeze({left:-7.6,right:9.1});
// A ramp: one lane with a wide shoulder on its right.
export const RAMP_EDGE=Object.freeze({left:-2.6,right:4.2});
export const RAMP_DECK=Object.freeze({left:-3.3,right:4.9});
// The extra lane where a ramp leaves or joins (as wide as the ramp between
// its barriers) and how far the ramp's centreline sits from the road's.
export const AUX=RAMP_EDGE.right-RAMP_EDGE.left;
export const RAMP_OFFSET=EDGE.right-RAMP_EDGE.left;
// The extra lane opens over TAPER metres and runs full width for AUX_RUN
// before a nose (after one, for a ramp joining).
export const TAPER=150,AUX_RUN=220;
export const BLOCK=100000;

// Centre to centre of the Bayshore's two carriageways side by side: the
// decks meet at the median, their parapets back to back as one barrier.
const SPACING=-2*DECK.left;
const STACK=7.8;                // westbound above eastbound on the double deck
// Onto the double deck the westbound carriageway first climbs (CLIMB
// metres), then moves across over the eastbound one (SHIFT metres), and off
// it the other way round. The shift is long so its S-bend is gentle: a
// 15 m move over 450 m bends the road at R 2,300 m at most, which a car
// takes flat out (over 150 m it was R 250 m, a sharp kink at speed).
const CLIMB=450,SHIFT=450;
// The Bayshore turnarounds: off the end of each carriageway the road swings
// right (`neck` radius), sweeps round a wide left loop (`radius`) and swings
// right again onto the other carriageway beside it, eased in and out
// (clothoids). `swing` is solved so the loop lands on the other carriageway.
const TURNAROUND=Object.freeze({radius:320,neck:520,ease:160,reverse:220});

const smoother=(a,b,u)=>{const t=Math.max(0,Math.min(1,(u-a)/(b-a)));return t*t*t*(t*(t*6-15)+10);};
const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const headingOf=(dx,dz)=>Math.atan2(dx,-dz);
function pchip(keys){
 const n=keys.length,u=keys.map(k=>k[0]),y=keys.map(k=>k[1]),h=[],d=[],m=new Array(n).fill(0);
 for(let i=0;i<n-1;i++){h[i]=u[i+1]-u[i];d[i]=(y[i+1]-y[i])/h[i];}
 for(let i=1;i<n-1;i++)if(d[i-1]*d[i]>0){const w1=2*h[i]+h[i-1],w2=h[i]+2*h[i-1];m[i]=(w1+w2)/(w1/d[i-1]+w2/d[i]);}
 return x=>{if(x<=u[0])return y[0];if(x>=u[n-1])return y[n-1];let lo=0,hi=n-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(u[mid]<=x)lo=mid;else hi=mid;}
  const t=(x-u[lo])/h[lo],t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*y[lo]+(t3-2*t2+t)*h[lo]*m[lo]+(-2*t3+3*t2)*y[lo+1]+(t3-t2)*h[lo]*m[lo+1];};
}

// ---------- Alignments ----------
// Integrate a curvature plan ([length, curvature at the end], linear in
// between: clothoids) in fine steps.
function integrate(plan,start,dk=.25){
 const xs=[start.x],zs=[start.z],hs=[start.h];let x=start.x,z=start.z,h=start.h,k=start.k||0;
 for(const [length,kEnd] of plan){if(length<=0){k=kEnd;continue;}const n=Math.max(1,Math.round(length/dk)),k0=k;
  for(let i=1;i<=n;i++){const kMid=k0+(kEnd-k0)*(i-.5)/n,hMid=h+kMid*length/n/2;h+=kMid*length/n;x+=Math.sin(hMid)*length/n;z-=Math.cos(hMid)*length/n;xs.push(x);zs.push(z);hs.push(h);}
  k=kEnd;}
 return {xs,zs,hs,step:dk};
}
// A symmetric spiral-arc-spiral curve turning by `turn` (right positive) at
// radius R with spirals L long, from the origin heading north; tIn and tOut
// are its tangent lengths (from the point of intersection back to where it
// leaves the straight, and on to where it joins the next).
function piCurve(turn,R,L){
 const k=Math.sign(turn)/R,abs=Math.abs(turn);L=Math.min(L,abs*R);
 const arc=Math.max(0,abs*R-L),c=integrate([[L,k],[arc,k],[L,0]],{x:0,z:0,h:0},.25);
 const ex=c.xs[c.xs.length-1],ez=c.zs[c.zs.length-1],dx=Math.sin(turn),dz=-Math.cos(turn);
 const tOut=Math.abs(dx)>1e-9?ex/dx:0,tIn=-(ez-tOut*dz);
 return {c,tIn,tOut};
}
// A road through points of intersection, the way highways are laid out:
// straight legs joined by spiral-arc-spiral curves (spec {R, L} at each
// PI). Open: the first and last points are the ends; closed: every point is
// a PI and the road comes back on itself. Returns a dense polyline.
export function alignPI(points,specs,{closed=false}={}){
 const n=points.length,at=i=>points[((i%n)+n)%n],pis=[];
 for(let i=0;i<n;i++){
  if(!closed&&(i===0||i===n-1)){pis.push(null);continue;}
  const a=at(i-1),b=at(i),c=at(i+1),hIn=headingOf(b[0]-a[0],b[1]-a[1]),hOut=headingOf(c[0]-b[0],c[1]-b[1]),turn=wrapAngle(hOut-hIn),s=specs[i];
  pis.push({b,hIn,hOut,turn,...piCurve(turn,s.R,s.L??0)});
 }
 for(let i=0;i<(closed?n:n-1);i++){const a=at(i),b=at(i+1),len=Math.hypot(b[0]-a[0],b[1]-a[1]),t0=pis[i]?.tOut||0,t1=pis[(i+1)%n]?.tIn||0;
  if(len-t0-t1<-.01)throw Error(`Alignment leg ${i}: curves need ${(t0+t1).toFixed(0)} m of a ${len.toFixed(0)} m leg`);}
 const X=[],Z=[],H=[];
 const push=(x,z,h)=>{X.push(x);Z.push(z);H.push(h);};
 const straight=(a,b)=>{const len=Math.hypot(b[0]-a[0],b[1]-a[1]),h=headingOf(b[0]-a[0],b[1]-a[1]),m=Math.max(1,Math.ceil(len/.5));for(let j=1;j<=m;j++)push(a[0]+(b[0]-a[0])*j/m,a[1]+(b[1]-a[1])*j/m,h);};
 // The curve at PI i in place, and where it ends on the next leg.
 const place=i=>{const p=pis[i],cs=Math.cos(p.hIn),sn=Math.sin(p.hIn),ts=[p.b[0]-Math.sin(p.hIn)*p.tIn,p.b[1]+Math.cos(p.hIn)*p.tIn],pts=[];
  for(let j=1;j<p.c.xs.length;j++){const x=p.c.xs[j],z=p.c.zs[j];pts.push([ts[0]+x*cs-z*sn,ts[1]+x*sn+z*cs,p.hIn+p.c.hs[j]]);}
  return {ts,pts,st:[p.b[0]+Math.sin(p.hOut)*p.tOut,p.b[1]-Math.cos(p.hOut)*p.tOut]};};
 if(!closed){
  let cur=points[0];push(cur[0],cur[1],headingOf(points[1][0]-cur[0],points[1][1]-cur[1]));
  for(let i=1;i<n-1;i++){const pl=place(i);straight(cur,pl.ts);for(const q of pl.pts)push(...q);cur=pl.st;}
  straight(cur,points[n-1]);
 }else{
  const first=place(0);let cur=first.st;push(cur[0],cur[1],pis[0].hOut);
  for(let i=1;i<=n;i++){const pl=i===n?first:place(i);straight(cur,pl.ts);for(const q of pl.pts)push(...q);cur=pl.st;}
  X.pop();Z.pop();H.pop();// back where it started
 }
 return {X,Z,H,closed};
}

// ---------- The roads ----------
// The Bayshore Line's eastbound carriageway (the corridor), west to east.
const BAY_PI=[[-7200,900],[-5400,1100],[-3600,850],[-1900,1100],[0,1000],[1900,1200],[3700,900],[5500,1150],[7200,1000]];
const BAY_SPEC=[null,{R:1600,L:200},{R:1300,L:200},{R:1100,L:180},{R:2400,L:150},{R:1500,L:200},{R:1000,L:200},{R:1200,L:200},null];
// Its height (metres) along the corridor: a viaduct over the harbour and
// the port, the bay bridge, the dive under the airport channel. Flat where
// the junctions are.
const BAY_HEIGHT=[[0,14],[2000,14],[2500,15],[4300,15],[6400,15],[6900,36],[7300,44.5],[7500,44.5],[7900,36],[8400,16],[8600,15],
 [10700,15],[11150,11],[11600,-4],[11850,-10],[12650,-10],[12900,-4],[13350,11],[13800,14],[1e9,14]];
// Corridor ranges: the stacked deck (westbound above eastbound), the
// cable-stayed bridge and its pylons, the tunnel under the airport channel.
export const DOUBLE_DECK=Object.freeze({from:2600,to:3500});
export const BRIDGE=Object.freeze({from:6800,to:8000,pylons:Object.freeze([7150,7650])});
export const TUNNEL=Object.freeze({from:11650,to:12850});

// The Inner Ring, anticlockwise on the map from the north side.
const RING_PI=[[0,-3100],[-1300,-2800],[-1750,-1800],[-1300,-700],[0,-380],[1250,-650],[1700,-1700],[1300,-2750]];
const RING_SPEC=[{R:400,L:150},{R:360,L:150},{R:480,L:150},{R:380,L:150},{R:600,L:150},{R:380,L:150},{R:480,L:150},{R:360,L:150}];
// The ring's viaduct height, and where its tunnel is: centred `before`
// metres short of the ring's start (the north side), `half` either way.
const RING_LEVEL=12,RING_TUNNEL_AT=Object.freeze({before:280,half:880});

// Ramps: from a nose on one road to a nose on another. `from` and `to`
// name the road and where on it (a corridor distance u on a Bayshore
// carriageway, or the world point nearest the nose on the ring). The ramp
// is laid out through points of intersection: `lead` [metres, R, L] is the
// one on the leaving tangent, `via` [x, z, R, L] the ones in between, `tail`
// [metres, R, L] the one on the joining tangent (R: curve radius, L: spiral
// length). `heights` are [share of the ramp's length, height] between its
// ends; where it runs beside the road it leaves or joins, it keeps that
// road's height.
//  westIn: eastbound to the ring: a loop south of the Bayshore that turns
//   back under its own entry and the Bayshore, north to the ring's south side.
//  westOut: the ring's west side to the westbound carriageway.
//  eastIn: westbound to the ring's east side.
//  eastOut: the ring's south side to the eastbound carriageway, under the
//   bay bridge's east approach and round onto its right.
//  pa: the parking area beside the eastbound carriageway at the harbour.
const RAMPS=[
 {key:'westIn',name:'Inner Ring',sign:'INNER RING',from:{road:'bayshore',side:'east',u:6000},to:{road:'ring',near:[-223,-435]},
  lead:[200,1400,0],via:[[-556,1159,240,60],[-528,1679,240,60],[-1127,1710,240,60],[-1000,-612,250,70]],tail:[250,1400,0],heights:[[.55,6],[.62,6.2]]},
 {key:'westOut',name:'Bayshore West',sign:'BAYSHORE WEST',from:{road:'ring',near:[-1533,-2281]},to:{road:'bayshore',side:'west',u:4560},
  lead:[1100,600,100],via:[[-1990,1036,300,90]],tail:[250,1400,0],heights:[]},
 {key:'eastIn',name:'Inner Ring',sign:'INNER RING',from:{road:'bayshore',side:'west',u:9900},to:{road:'ring',near:[1530,-1302]},
  lead:[350,400,100],via:[[1650,-200,600,80]],tail:[250,400,100],heights:[]},
 {key:'eastOut',name:'Bayshore East',sign:'BAYSHORE EAST',from:{road:'ring',near:[446,-476]},to:{road:'bayshore',side:'east',u:8820},
  lead:[450,300,90],via:[[885,1250,200,60],[1309,1149,500,0]],tail:[120,1400,0],heights:[]},
 {key:'pa',name:'Parking Area',sign:'PARKING AREA',kind:'pa',from:{road:'bayshore',side:'east',u:420},to:{road:'bayshore',side:'east',u:1900},
  lead:[120,600,0],via:[[-6455,1078,600,0],[-5660,1167,600,0]],tail:[120,600,0],heights:[]}
];
// The parking area's lot: beside the ramp on its right, between these
// shares of its length.
export const LOT=Object.freeze({from:.33,to:.7,width:46,taper:30});
// Across the lot, from its edge beside the ramp's lane: an aisle along the
// lane, a row of bays, an aisle, a double row, an aisle, a row of bays
// along the far parapet and a walkway under the lamps (metres; they add up
// to the lot's width). Drivers meet in the aisles, facing the exit.
export const LOT_LAYOUT=Object.freeze({entry:7,bay:5.5,aisle:7.5,walk:2,
 rows:Object.freeze([[7,12.5],[20,31],[38.5,44]]),aisles:Object.freeze([3.5,16.25,34.75])});

// Resample a raw polyline [x, y, z, part, u] at about STEP: headings,
// grade, curvature (lightly smoothed) and bank (none).
function resample(pts,closed){
 const n=pts.length,cum=new Float64Array(n+1);
 for(let i=0;i<n;i++){const p=pts[i],q=pts[closed?(i+1)%n:Math.min(n-1,i+1)];cum[i+1]=cum[i]+Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]);}
 const length=closed?cum[n]:cum[n-1],count=closed?Math.round(length/STEP):Math.round(length/STEP)+1,step=closed?length/count:length/(count-1);
 const S={length,count,step,closed,x:new Float64Array(count),y:new Float64Array(count),z:new Float64Array(count),h:new Float64Array(count),k:new Float64Array(count),g:new Float64Array(count),b:new Float64Array(count),part:new Uint8Array(count),u:new Float64Array(count)};
 let j=0;
 for(let i=0;i<count;i++){const s=Math.min(i*step,length);while(j<n-1&&cum[j+1]<s)j++;const jn=closed?(j+1)%n:Math.min(n-1,j+1),span=cum[j+1]-cum[j],t=span>0?(s-cum[j])/span:0,p=pts[j],q=pts[jn];
  S.x[i]=p[0]+(q[0]-p[0])*t;S.y[i]=p[1]+(q[1]-p[1])*t;S.z[i]=p[2]+(q[2]-p[2])*t;S.part[i]=p[3];S.u[i]=p[4]+(q[3]===p[3]?(q[4]-p[4])*t:0);}
 const nb=i=>closed?((i%count)+count)%count:Math.max(0,Math.min(count-1,i));
 for(let i=0;i<count;i++){const a0=nb(i-1),a1=nb(i+1);
  S.h[i]=Math.atan2(S.x[a1]-S.x[a0],-(S.z[a1]-S.z[a0]));const run=Math.hypot(S.x[a1]-S.x[a0],S.z[a1]-S.z[a0]);S.g[i]=(S.y[a1]-S.y[a0])/Math.max(1e-6,run);}
 // (Round a circuit's seam the neighbours are still two steps apart, though
 // their indices are not.)
 const raw=new Float64Array(count);for(let i=0;i<count;i++){const a0=nb(i-1),a1=nb(i+1),d=wrapAngle(S.h[a1]-S.h[a0]),span=closed?2:a1-a0;raw[i]=d/Math.max(1e-6,span*step);}
 for(let i=0;i<count;i++){let sum=0,w=0;for(let k=-3;k<=3;k++){const m=i+k;if(!closed&&(m<0||m>=count))continue;sum+=raw[nb(m)];w++;}S.k[i]=sum/w;}
 return S;
}
// Interpolated frame of a resampled road at its own distance s.
function sampleFrame(S,s,out={}){
 if(S.closed)s=((s%S.length)+S.length)%S.length;else s=Math.max(0,Math.min(S.length,s));
 const f=s/S.step;let i=Math.floor(f),t=f-i;
 if(S.closed)i%=S.count;else if(i>=S.count-1){i=S.count-2;t=1;}
 const j=S.closed?(i+1)%S.count:i+1,dh=wrapAngle(S.h[j]-S.h[i]);
 out.x=S.x[i]+(S.x[j]-S.x[i])*t;out.y=S.y[i]+(S.y[j]-S.y[i])*t;out.z=S.z[i]+(S.z[j]-S.z[i])*t;
 out.h=S.h[i]+dh*t;out.k=S.k[i]+(S.k[j]-S.k[i])*t;out.g=S.g[i]+(S.g[j]-S.g[i])*t;out.b=0;
 out.part=S.part[t<.5?i:j];out.u=S.u[i]+(S.part[i]===S.part[j]?(S.u[j]-S.u[i])*t:0);return out;
}
// Distance along a resampled road nearest a world point (coarse, then fine).
function nearestS(S,x,z){let best=Infinity,bi=0;for(let i=0;i<S.count;i++){const d=(S.x[i]-x)**2+(S.z[i]-z)**2;if(d<best){best=d;bi=i;}}
 const h=S.h[bi];return bi*S.step+(x-S.x[bi])*Math.sin(h)-(z-S.z[bi])*Math.cos(h);}

// A turnaround from its neck arc length: right, a wide left loop, right
// again, turning 180 degrees to the left in all.
function loopPlan(swing,t=TURNAROUND){
 const k1=1/t.neck,k2=-1/t.radius,right=t.ease*k1/2+swing*k1+t.reverse*(k1+k2)/2;
 return [[t.ease,k1],[swing,k1],[t.reverse,k2],[t.radius*(Math.PI+2*right),k2],[t.reverse,k1],[swing,k1],[t.ease,0]];
}
const loopWidth=swing=>{const p=integrate(loopPlan(swing),{x:0,z:0,h:Math.PI/2},.5);return -p.zs[p.zs.length-1];};
const SWING=(()=>{let lo=0,hi=2000;for(let i=0;i<60;i++){const m=(lo+hi)/2;if(loopWidth(m)>SPACING)lo=m;else hi=m;}return (lo+hi)/2;})();

// The Bayshore circuit: eastbound (part 0, u = corridor distance), the east
// loop (2), westbound beside it (1), the west loop (3).
function buildBayshore(){
 const a=alignPI(BAY_PI,BAY_SPEC),cum=[0];for(let i=1;i<a.X.length;i++)cum.push(cum[i-1]+Math.hypot(a.X[i]-a.X[i-1],a.Z[i]-a.Z[i-1]));
 const U=cum[cum.length-1],height=pchip(BAY_HEIGHT);
 const atA=u=>{u=Math.max(0,Math.min(U,u));let lo=0,hi=cum.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(cum[m]<=u)lo=m;else hi=m;}const t=(u-cum[lo])/Math.max(1e-9,cum[hi]-cum[lo]);return {x:a.X[lo]+(a.X[hi]-a.X[lo])*t,z:a.Z[lo]+(a.Z[hi]-a.Z[lo])*t,h:a.H[lo]+wrapAngle(a.H[hi]-a.H[lo])*t};};
 const DD=DOUBLE_DECK;
 const offsetB=u=>SPACING*(1-(smoother(DD.from-SHIFT,DD.from,u)-smoother(DD.to,DD.to+SHIFT,u)));
 const stackB=u=>STACK*(smoother(DD.from-SHIFT-CLIMB,DD.from-SHIFT,u)-smoother(DD.to+SHIFT,DD.to+SHIFT+CLIMB,u));
 const pts=[],push=(x,y,z,part,u)=>pts.push([x,y,z,part,u]);
 for(let u=0;u<U;u+=.5){const p=atA(u);push(p.x,height(u),p.z,0,u);}
 {const p=atA(U),loop=integrate(loopPlan(SWING),{x:p.x,z:p.z,h:p.h},.5),y=height(U);for(let i=0;i<loop.xs.length-1;i++)push(loop.xs[i],y,loop.zs[i],2,U);}
 for(let u=U;u>0;u-=.5){const p=atA(u),o=offsetB(u);push(p.x-Math.cos(p.h)*o,height(u)+stackB(u),p.z-Math.sin(p.h)*o,1,u);}
 {const p=atA(0),o=offsetB(0),loop=integrate(loopPlan(SWING),{x:p.x-Math.cos(p.h)*o,z:p.z-Math.sin(p.h)*o,h:p.h+Math.PI},.5);for(let i=0;i<loop.xs.length-1;i++)push(loop.xs[i],height(0),loop.zs[i],3,0);}
 const S=resample(pts,true);
 Object.assign(S,{U,atA,height,offsetB,stackB,turnaround:{...TURNAROUND,swing:SWING}});
 return S;
}
// The Inner Ring (part 4, u = its own distance).
function buildRing(){
 const a=alignPI(RING_PI,RING_SPEC,{closed:true}),pts=[];let u=0;
 for(let i=0;i<a.X.length;i++){if(i)u+=Math.hypot(a.X[i]-a.X[i-1],a.Z[i]-a.Z[i-1]);pts.push([a.X[i],0,a.Z[i],4,u]);}
 const length=u+Math.hypot(a.X[0]-a.X[a.X.length-1],a.Z[0]-a.Z[a.Z.length-1]);
 // The tunnel under the park on the north side, centred a little before
 // the road's start (it wraps round it): down from the viaduct, level
 // underground, back up.
 const centre=length-RING_TUNNEL_AT.before,half=RING_TUNNEL_AT.half;
 const profile=pchip([[0,-9],[half-120,-9],[half+80,-6],[half+700,RING_LEVEL],[1e9,RING_LEVEL]]);
 const height=s=>{const d=((s-centre)%length+length*1.5)%length-length/2;return profile(Math.abs(d));};
 for(const p of pts)p[1]=height(p[4]);
 const S=resample(pts,true);Object.assign(S,{height,tunnel:[(centre-half+length)%length,(centre+half)%length]});return S;
}

// Skyline runs east on the south side, then doubles back along the ridge.
// Keep the two long straights level at the interchanges.
function buildSkyline(){
 const pi=[[-3780,-1800],[3650,-1800],[4630,-2430],[4840,-3590],[4110,-4580],[2900,-4210],[1490,-4670],[120,-3940],[-1210,-4190],[-2690,-3800],[-3810,-4390],[-4780,-4050],[-5110,-2830]];
 const {X,Z}=alignPI(pi,pi.map((_,i)=>({R:i<2?740:460,L:130})),{closed:true});
 return resample(X.map((x,i)=>[x,25+15*smoother(-2400,-3900,Z[i])+5*Math.sin(x/510)*smoother(-2600,-3500,Z[i]),Z[i],7,0]),true);
}
const bay=buildBayshore(),ring=buildRing(),skyline=buildSkyline();
// Keep the original seven road IDs stable for peers.
const SKY=2+RAMPS.length;
const LINKS=[
 {key:'citySouth',name:'Inner Ring',sign:'INNER RING',from:{road:'skyline',near:[-2420,-1800]},to:{road:'ring',near:[-1140,-665]},
  lead:[165,450,45],via:[[-1830,-1620,325,45],[-1660,-860,280,60]],tail:[205,320,40],heights:[[.48,25]]},
 {key:'skyEast',name:'Skyline',sign:'SKYLINE',from:{road:'bayshore',side:'west',u:14370},to:{road:'skyline',near:[4740,-3100]},
  lead:[140,440,45],via:[[5430,880,420,100],[4970,-1180,530,100]],tail:[180,720,60],heights:[[.18,32],[.45,30],[.78,26]]}
];
const highway=name=>name==='skyline'?skyline:name==='ring'?ring:bay;
// Distance on the eastbound (part 0) or westbound (part 1) carriageway where
// the corridor distance is u.
function partS(S,part,u){
 let lo=0;while(lo<S.count&&S.part[lo]!==part)lo++;let hi=lo;while(hi+1<S.count&&S.part[hi+1]===part)hi++;
 const up=S.u[hi]>=S.u[lo];u=Math.max(Math.min(S.u[lo],S.u[hi]),Math.min(Math.max(S.u[lo],S.u[hi]),u));
 let a=lo,b=hi;while(b-a>1){const m=(a+b)>>1;if((S.u[m]<=u)===up)a=m;else b=m;}
 const t=S.u[b]===S.u[a]?0:(u-S.u[a])/(S.u[b]-S.u[a]);return (a+t*(b-a))*S.step;
}
const eastS=u=>partS(bay,0,u),westS=u=>partS(bay,1,u);

// Where a ramp end sits: the road, its distance there and the frame of the
// ramp's own centreline (RAMP_OFFSET to the road's right).
function anchor(end){
 const S=highway(end.road),s=S!==bay?nearestS(S,end.near[0],end.near[1]):(end.side==='west'?westS(end.u):eastS(end.u));
 const f=sampleFrame(S,s);return {road:S===skyline?SKY:S===ring?1:0,s,x:f.x+Math.cos(f.h)*RAMP_OFFSET,y:f.y,z:f.z+Math.sin(f.h)*RAMP_OFFSET,h:f.h,g:f.g};
}
// Distance from a world point to the nearest sample of a road, and that
// sample's height.
function nearest(S,x,z){let best=Infinity,bi=0;for(let j=0;j<S.count;j+=2){const d=(S.x[j]-x)**2+(S.z[j]-z)**2;if(d<best){best=d;bi=j;}}return [Math.sqrt(best),S.y[bi]];}
function buildRamp(def){
 const a=anchor(def.from),b=anchor(def.to),fwd=h=>[Math.sin(h),-Math.cos(h)];
 const P=[[a.x,a.z],[a.x+fwd(a.h)[0]*def.lead[0],a.z+fwd(a.h)[1]*def.lead[0]],...def.via.map(v=>[v[0],v[1]]),[b.x-fwd(b.h)[0]*def.tail[0],b.z-fwd(b.h)[1]*def.tail[0]],[b.x,b.z]];
 const specs=[null,{R:def.lead[1],L:def.lead[2]},...def.via.map(v=>({R:v[2],L:v[3]})),{R:def.tail[1],L:def.tail[2]},null];
 const al=alignPI(P,specs),pts=[];let u=0;
 for(let i=0;i<al.X.length;i++){if(i)u+=Math.hypot(al.X[i]-al.X[i-1],al.Z[i]-al.Z[i-1]);pts.push([al.X[i],0,al.Z[i],def.kind==='pa'?6:5,u]);}
 const L=u,SA=highway(def.from.road),SB=highway(def.to.road),BLEND=40;
 // How far it runs beside the road it leaves, and the one it joins.
 let h0=0;for(const p of pts){if(nearest(SA,p[0],p[2])[0]>25)break;h0=p[4];}
 let h1=0;for(let i=pts.length-1;i>=0;i--){const p=pts[i];if(nearest(SB,p[0],p[2])[0]>25)break;h1=L-p[4];}
 const keys=[[0,a.y],[h0+BLEND,a.y],...def.heights.map(([f,y])=>[f*L,y]),[L-h1-BLEND,b.y-(h1+BLEND)*b.g],[L,b.y]].sort((p,q)=>p[0]-q[0]);
 const height=pchip(keys);
 for(const p of pts){let y=height(p[4]);
  if(p[4]<h0+BLEND){const w=Math.min(1,(h0+BLEND-p[4])/BLEND);y+=(nearest(SA,p[0],p[2])[1]-y)*w;}
  if(p[4]>L-h1-BLEND){const w=Math.min(1,(p[4]-(L-h1-BLEND))/BLEND);y+=(nearest(SB,p[0],p[2])[1]-y)*w;}
  p[1]=y;}
 const S=resample(pts,false);Object.assign(S,{from:a,to:b,beside:[h0,L-h1]});return S;
}
// Each access road has one motorway nose and one open end at street level.
// A smooth lateral offset peels away before the grade changes. At the
// first metres follow the actual carriageway, including its curvature.
const ACCESS=[
 // Key, district, entering freeway, nose, run, lateral displacement
 ['westport','Westport',true,{road:'skyline',near:[-3190,-1800]},720,195],
 ['midtown','Midtown',false,{road:'skyline',near:[-970,-1800]},720,195],
 ['downtown','Downtown',true,{road:'skyline',near:[1070,-1800]},720,195],
 ['riverside','Riverside',false,{road:'skyline',near:[3070,-1800]},710,195],
 ['harbor','Harbor',false,{road:'bayshore',side:'west',u:2280},720,175],
 ['port','Harbor',true,{road:'bayshore',side:'west',u:490},710,175],
 ['eastBay','East Bay',false,{road:'bayshore',side:'east',u:13480},720,175],
 ['airport','Airport',true,{road:'bayshore',side:'west',u:13540},730,175],
 ['uptown','Uptown',false,{road:'skyline',near:[900,-4380]},1410,360],
 ['ridge','North Ridge',true,{road:'skyline',near:[-3510,-4230]},1510,390]
];
function slip([key,name,on,end,run,offset]){
 const a=anchor(end),dir=on?-1:1,pts=[],base=highway(end.road);
 for(let i=0;i<=run;i++){
  const d=on?run-i:i,t=d/run;
  const f=sampleFrame(base,a.s+d*dir),w=smoother(0,.45,t),r=RAMP_OFFSET+offset*t*t*(3-2*t);
  const x=(f.x+r*Math.cos(f.h))*(1-w)+(a.x+dir*d*Math.sin(a.h)+(r-RAMP_OFFSET)*Math.cos(a.h))*w;
  const z=(f.z+r*Math.sin(f.h))*(1-w)+(a.z-dir*d*Math.cos(a.h)+(r-RAMP_OFFSET)*Math.sin(a.h))*w;
  pts.push([x,((1-w)*f.y+w*a.y)*(1-smoother(.15,.98,t)),z,8,i]);
 }
 const S=resample(pts,false);
 S[on?'to':'from']=a;
 return {key,name,kind:on?'entry':'exit',sign:on?'NO HESI':name.toUpperCase()+' CITY',S};
}
const ramps=[...RAMPS.map(def=>({...def,S:buildRamp(def)})),{key:'skyline',name:'Skyline',kind:'circuit',S:skyline},
 ...LINKS.map(def=>({...def,S:buildRamp(def)})),...ACCESS.map(slip)];

// ---------- The network in one coordinate ----------
const LIST=[
 {key:'bayshore',name:'Bayshore Line',kind:'circuit',S:bay,edge:EDGE,deck:DECK,lanes:LANES},
 {key:'ring',name:'Inner Ring',kind:'circuit',S:ring,edge:EDGE,deck:DECK,lanes:LANES},
 ...ramps.map(def=>def.S.closed?{...def,edge:EDGE,deck:DECK,lanes:LANES}:
  {...def,kind:def.kind||'ramp',edge:RAMP_EDGE,deck:RAMP_DECK,lanes:1}),
 {key:'grand',name:'Tokyo Grand Loop',kind:'circuit',S:makeLoop(alignPI,resample,pchip),edge:EDGE,deck:DECK,lanes:LANES}
];
let total=0;for(const r of LIST)total+=r.S.count;
const T={count:total,step:STEP,x:new Float64Array(total),y:new Float64Array(total),z:new Float64Array(total),h:new Float64Array(total),k:new Float64Array(total),g:new Float64Array(total),b:new Float64Array(total),part:new Uint8Array(total),road:new Uint8Array(total),u:new Float64Array(total),local:new Float64Array(total)};
export const ROADS=[];
{let i0=0;LIST.forEach((r,index)=>{const S=r.S;
 for(const key of ['x','y','z','h','k','g','b','part','u'])T[key].set(S[key],i0);
 for(let i=0;i<S.count;i++){T.road[i0+i]=index;T.local[i0+i]=i*S.step;}
 ROADS.push(Object.freeze({index,key:r.key,name:r.name,sign:r.sign||r.name.toUpperCase(),kind:r.kind,closed:S.closed,start:index*BLOCK,length:S.length,i0,count:S.count,step:S.step,edge:r.edge,deck:r.deck,lanes:r.lanes}));
 i0+=S.count;});}
const SAMPLE_OF=LIST.map(r=>r.S);
export const ROAD=Object.freeze(Object.fromEntries(ROADS.map(r=>[r.key,r])));
export const GRAND=ROAD.grand;
// The connected circuits of the original interchange network.
export const CIRCUITS=Object.freeze(ROADS.filter(r=>r.closed&&r!==GRAND));
// Total length of road in the network.
export const TRACK_LENGTH=ROADS.reduce((sum,r)=>sum+r.length,0);
export const A_LENGTH=bay.U;

// On the street grid the driver can turn freely. Reserve a separate block
// for a north-facing Cartesian frame. x is easting and s increases north.
// Deck and street poses can share a single packet, camera and physics model.
export const CITY=90*BLOCK;
export const inCity=s=>Math.abs(s-CITY)<12000;
const STREETS=Object.freeze({kind:'street',index:90,name:'City',start:CITY-12000,length:24000,closed:false});
export const playerX=(s,x)=>inCity(s)?Math.max(-10000,Math.min(10000,x)):Math.max(-12,Math.min(60,x));
export const roadIndex=s=>inCity(s)?STREETS.index:Math.max(0,Math.min(ROADS.length-1,Math.floor((s+BLOCK*.25)/BLOCK)));
export const roadAt=s=>inCity(s)?STREETS:ROADS[roadIndex(s)];
// Global distance of a road's local distance.
export const globalS=(road,local)=>ROADS[road].start+local;
// Wrap round a circuit; a ramp is clamped to its ends.
export const wrapS=s=>{if(inCity(s))return Math.max(CITY-3000,Math.min(CITY+8800,s));const r=ROADS[roadIndex(s)],l=s-r.start;return r.closed?r.start+((l%r.length)+r.length)%r.length:r.start+Math.max(0,Math.min(r.length,l));};
// Signed distance from b to a along the road (shortest way round a circuit).
// On different roads the plain difference, which is always a long way.
export const deltaS=(a,b)=>{const ra=roadIndex(a);if(inCity(a)||ra!==roadIndex(b))return a-b;const r=ROADS[ra];if(!r.closed)return a-b;const L=r.length;return ((a-b+L*1.5)%L+L)%L-L/2;};
// Length of the circuit (or ramp) s is on.
export const circuitLength=s=>roadAt(s).length;
export const localS=s=>{const r=roadAt(s);return wrapS(s)-r.start;};

// Corridor distance u on the Bayshore carriageways, as global distances.
export const sOnA=u=>eastS(u),sOnB=u=>westS(u);
export const PARTS=(()=>{const starts=[0,0,0,0];for(let i=1;i<bay.count;i++)if(bay.part[i]!==bay.part[i-1])starts[bay.part[i]]=i*bay.step;return Object.freeze({A:0,eastLoop:starts[2],B:starts[1],westLoop:starts[3]});})();
export const RING_TUNNEL=Object.freeze([...ring.tunnel]);
// Local ranges [from, to] on each road: the tunnels (the airport channel on
// both Bayshore carriageways, the park on the ring, which wraps round the
// ring's start and so comes in two pieces) and the bay bridge.
const span=(road,a,b)=>Object.freeze({road,from:Math.min(a,b),to:Math.max(a,b)});
export const TUNNELS=Object.freeze([...BORES.map(([a,b])=>span(GRAND.index,a,b)),span(0,eastS(TUNNEL.from),eastS(TUNNEL.to)),span(0,westS(TUNNEL.from),westS(TUNNEL.to)),
 ...(ring.tunnel[0]>ring.tunnel[1]?[span(1,ring.tunnel[0],ring.length),span(1,0,ring.tunnel[1])]:[span(1,ring.tunnel[0],ring.tunnel[1])])]);
export const BRIDGES=Object.freeze([...CROSSINGS.map(([a,b])=>span(GRAND.index,a,b)),span(0,eastS(BRIDGE.from),eastS(BRIDGE.to)),span(0,westS(BRIDGE.from),westS(BRIDGE.to))]);
export const inTunnel=(road,l)=>TUNNELS.some(t=>t.road===road&&l>=t.from&&l<=t.to);
// The eastbound deck under the westbound one (the double deck).
const lowerDeck=(road,l)=>{if(road!==0)return false;const f=sampleFrame(bay,l,tmpFrame);return f.part===0&&bay.offsetB(f.u)<11&&bay.stackB(f.u)>5;};
const tmpFrame={};
export const isCovered=(road,l)=>inTunnel(road,l)||lowerDeck(road,l);

// ---------- Junctions ----------
// A split: on `road` at local `s` (the nose), a car right of `threshold`
// carries on onto `ramp` (local 0), x shifted by -RAMP_OFFSET. A merge: the
// ramp's end (local length) carries on onto `road` at local `s`, x shifted
// by +RAMP_OFFSET. The road is AUX wider on its right before a split's nose
// and after a merge's.
export const JUNCTIONS=Object.freeze(ramps.flatMap(({S,sign,key},i)=>{
 const ramp=i+2,out=[];
 if(S.from)out.push(Object.freeze({type:'split',road:S.from.road,s:S.from.s,ramp,sign,key}));
 if(S.to)out.push(Object.freeze({type:'merge',road:S.to.road,s:S.to.s,ramp,key}));
 return out;
}));
const BY_ROAD=ROADS.map(r=>JUNCTIONS.filter(j=>j.road===r.index));
// Distance from a to b going forward round road r (cyclic on a circuit).
const ahead=(r,a,b)=>{const d=b-a;return r.closed?((d%r.length)+r.length)%r.length:d;};
// How much wider the road is on its right at local s (the extra lanes).
export function auxWidth(road,s){
 if(road===STREETS.index)return 0;
 const r=ROADS[road];let w=0;
 for(const j of BY_ROAD[road]){
  if(j.type==='split'){const d=ahead(r,s,j.s);if(r.closed&&d>r.length-1)continue;// d: metres before the nose
   if(d>=0&&d<TAPER+AUX_RUN)w=Math.max(w,AUX*smoother(TAPER+AUX_RUN,AUX_RUN,d));}
  else{const d=ahead(r,j.s,s);if(r.closed&&d>r.length-1)continue;// d: metres past the nose
   if(d>=0&&d<TAPER+AUX_RUN)w=Math.max(w,AUX*smoother(TAPER+AUX_RUN,AUX_RUN,d));}
 }
 return w;
}
// The parking area's lot, beside its ramp (local distances).
const PA=ROADS.find(r=>r.kind==='pa');
export const PARKING=Object.freeze({road:PA.index,from:PA.length*LOT.from,to:PA.length*LOT.to,taper:LOT.taper,width:LOT.width});
export const parkingOpenAt=(road,s)=>road!==PARKING.road?0:smoother(PARKING.from-PARKING.taper,PARKING.from,s)*(1-smoother(PARKING.to,PARKING.to+PARKING.taper,s));
export const parkingOpen=s=>{if(inCity(s))return 0;const r=roadIndex(s);return parkingOpenAt(r,wrapS(s)-ROADS[r].start);};

// Move a car across a nose it has just passed (prev: its distance before
// the step). Returns the shift applied ({ds, dx}: add to a distance and an
// offset on the old road to get the new road's) or null.
// The mouth of each ramp is a finite line segment. Crossing it carries
// the car's velocity, steering, heading and excess travel into the new frame.
export const GATES=ROADS.filter(r=>r.kind==='entry'||r.kind==='exit').map(r=>{
 const on=r.kind==='entry',s=r.start+(on?0:r.length),p=frame(s);
 return Object.freeze({r,on,s,x:p.x,z:p.z,h:p.h,sin:Math.sin(p.h),cos:Math.cos(p.h)});
});
function shiftFrame(car,s,x,angle){
 const shift={ds:s-car.s,dx:x-car.x,rotated:true};
 car.s=s;car.x=x;car.psi=wrapAngle(car.psi+angle);car.heading=car.psi;return shift;
}
export function transfer(car,prev,prevX=car.x){
 if(inCity(prev)){
  for(const g of GATES){
   if(Math.abs(g.x-car.x)>10||Math.abs(g.z+car.s-CITY)>10)continue;
   const side=g.on?1:-1;
   const d=(car.x-g.x)*g.sin+(car.s-CITY+g.z)*g.cos;
   if(side*d<=0||side*((prevX-g.x)*g.sin+(prev-CITY+g.z)*g.cos)>0)continue;
   const x=(car.x-g.x)*g.cos-(car.s-CITY+g.z)*g.sin;
   if(x>=RAMP_EDGE.left&&x<=RAMP_EDGE.right)return shiftFrame(car,g.s+d,x,-g.h);
  }
  return null;
 }
 const r=roadAt(prev),lp=prev-r.start,l=car.s-r.start;
 if(r.kind==='circuit'){
  for(const j of BY_ROAD[r.index]){
   if(j.type==='split'){const before=ahead(r,lp,j.s),moved=ahead(r,lp,l);
    if(before<=moved&&moved<r.length/2&&car.x>EDGE.right){const into=ROADS[j.ramp],ds=into.start-(r.start+j.s),dx=-RAMP_OFFSET;
     car.s=into.start+ahead(r,j.s,l);car.x+=dx;return {ds:car.s-(r.start+l),dx};}}
   else{// backing out of a merge into its ramp
    const back=ahead(r,l,j.s),went=ahead(r,l,lp);if(back>0&&back<=went&&went<r.length/2&&car.x>EDGE.right){const from=ROADS[j.ramp];
     const ns=from.start+from.length-back;const shift={ds:ns-(r.start+l),dx:-RAMP_OFFSET};car.s=ns;car.x-=RAMP_OFFSET;return shift;}}
  }
  return null;
 }
 if((r.kind==='entry'&&l<0)||(r.kind==='exit'&&l>=r.length)){
  const g=GATES.find(o=>o.r===r),d=car.s-g.s;
  return shiftFrame(car,CITY-g.z+d*g.cos-car.x*g.sin,g.x+d*g.sin+car.x*g.cos,g.h);
 }
 // On a ramp: past its end onto the road it joins, or back past its start.
 if(l>=r.length){const j=JUNCTIONS.find(q=>q.type==='merge'&&q.ramp===r.index),into=ROADS[j.road];const ns=into.start+(((j.s+l-r.length)%into.length)+into.length)%into.length;const shift={ds:ns-(r.start+l),dx:RAMP_OFFSET};car.s=ns;car.x+=RAMP_OFFSET;return shift;}
 if(l<0){const j=JUNCTIONS.find(q=>q.type==='split'&&q.ramp===r.index),into=ROADS[j.road];const ns=into.start+(((j.s+l)%into.length)+into.length)%into.length;const shift={ds:ns-(r.start+l),dx:RAMP_OFFSET};car.s=ns;car.x+=RAMP_OFFSET;return shift;}
 return null;
}

// ---------- Frames ----------
// Interpolated centreline frame at global distance s (written into out):
// position, heading, curvature, grade, bank, part (0 eastbound, 1
// westbound, 2/3 the Bayshore loops, 4 the ring, 5 a ramp, 6 the parking
// area's ramp), u (the corridor distance on the Bayshore, else the road's
// own), road and local (the road's own distance).
export function frame(s,out={}){
 if(inCity(s)){
  out.x=out.y=out.h=out.k=out.g=out.b=0;out.z=CITY-s;
  out.road=STREETS.index;out.part=9;out.u=out.local=s-STREETS.start;return out;
 }
 const ri=roadIndex(s),r=ROADS[ri],l=wrapS(s)-r.start;sampleFrame(SAMPLE_OF[ri],l,out);out.road=ri;out.local=l;return out;
}
// World point on the deck surface at lateral offset x (right positive) and
// height above it (written into out).
const tmp={};
export function deckPoint(s,x,up=0,out={}){
 if(inCity(s)){out.x=x;out.z=CITY-s;out.y=ground(x,out.z)+up;return out;}
 frame(s,tmp);const ch=Math.cos(tmp.h),sh=Math.sin(tmp.h);
 out.x=tmp.x+ch*x;out.y=tmp.y+up;out.z=tmp.z+sh*x;return out;
}
// Orthonormal basis of the deck at s: forward (along travel, with grade),
// right and up, as plain arrays.
export function basis(s,out={f:[0,0,0],r:[0,0,0],u:[0,0,0]},x=0){
 if(inCity(s)){
  const {g,b}=surfaceSlope(x,CITY-s,tmp),{f,r,u}=out;
  const dx=-Math.tan(b),len=Math.hypot(1,g),up=Math.hypot(len,dx);
  f[0]=0;f[1]=g/len;f[2]=-1/len;
  u[0]=-dx/up;u[1]=1/up;u[2]=g/up;
  r[0]=len/up;r[1]=dx/(len*up);r[2]=r[1]*g;
  return out;
 }
 frame(s,tmp);const ch=Math.cos(tmp.h),sh=Math.sin(tmp.h),gl=Math.hypot(1,tmp.g);
 const f=out.f,r=out.r,u=out.u;f[0]=sh/gl;f[1]=tmp.g/gl;f[2]=-ch/gl;
 r[0]=ch;r[1]=0;r[2]=sh;
 u[0]=r[1]*f[2]-r[2]*f[1];u[1]=r[2]*f[0]-r[0]*f[2];u[2]=r[0]*f[1]-r[1]*f[0];const l=Math.hypot(u[0],u[1],u[2]);u[0]/=l;u[1]/=l;u[2]/=l;
 return out;
}
// Where a car may drive across the road at s: barrier faces, wider where an
// extra lane runs beside it and across the parking area's lot.
export function bounds(s,out={}){
 if(inCity(s)){out.left=-10000;out.right=10000;return out;}
 const ri=roadIndex(s),r=ROADS[ri],l=wrapS(s)-r.start;
 out.left=r.edge.left;out.right=r.edge.right+auxWidth(ri,l)+(ri===PARKING.road?parkingOpenAt(ri,l)*LOT.width:0);
 return out;
}

// Section type at s: the tunnels, the bridge, otherwise the deck's height
// over the ground decides viaduct, grade or cutting.
export function section(s){
 frame(s,tmp);
 if(inTunnel(tmp.road,tmp.local))return 'tunnel';
 if(BRIDGES.some(b=>b.road===tmp.road&&tmp.local>=b.from&&tmp.local<=b.to))return 'bridge';
 if(tmp.y>3)return 'viaduct';if(tmp.y<-1.5)return 'cutting';return 'grade';
}

// ---------- Shading coordinates ----------
// Road surface modes for the street-lighting shaders (vertex attribute
// aRoad.w): none, open road (lamps over the fast lane), covered (ceiling
// strips in the tunnels and under the double deck), the parking area's lot,
// a ramp (lamps over its one lane).
export const MODE=Object.freeze({none:0,open:1,covered:2,parking:3,ramp:4});
// The shaders put lamps every LAMP_SPACING and lane dashes every DASH_PERIOD
// along a road's shading distance: its own distance, scaled a hair on a
// circuit so both close up round it.
export const LAMP_SPACING=42,DASH_PERIOD=12;
const SHADER_SCALE=ROADS.map(r=>r.closed?Math.round(r.length/(LAMP_SPACING*2))*LAMP_SPACING*2/r.length:1);
export const shaderScale=road=>SHADER_SCALE[road];
// The lot's bays are painted in shading x from 8.4 at its edge.
export const LOT_SHIFT=EDGE.right-RAMP_EDGE.right;
// Shading coordinates of a point at global distance s, offset x: lateral x,
// shading distance and mode (written into out).
export function shading(s,x,out={}){
 if(inCity(s)){out.x=0;out.s=x+CITY-s;out.mode=MODE.open;out.road=STREETS.index;return out;}
 const ri=roadIndex(s),r=ROADS[ri],l=wrapS(s)-r.start;out.s=l*SHADER_SCALE[ri];out.x=x;out.road=ri;
 if(ri===PARKING.road&&parkingOpenAt(ri,l)>.5){out.mode=MODE.parking;out.x=x+LOT_SHIFT;}
 else if(isCovered(ri,l))out.mode=MODE.covered;
 else out.mode=r.kind==='circuit'?MODE.open:MODE.ramp;
 return out;
}
// Streets have no highway samples. Use deckPoint for their world position.
export function sampleIndex(s){if(inCity(s))return -1;const ri=roadIndex(s),r=ROADS[ri],l=wrapS(s)-r.start;let i=Math.round(l/r.step);if(r.closed)i%=r.count;else i=Math.min(r.count-1,i);return r.i0+i;}

// Districts of the city, by their middles (the scenery and the map labels).
export const DISTRICTS=Object.freeze([
 {name:'North Ridge',style:'riverside',x:-5100,z:-3950},
 {name:'Harbor',style:'harbor',x:-6300,z:850},
 {name:'Westport',style:'industrial',x:-4320,z:-1260},
 {name:'Midtown',style:'riverside',x:-2230,z:-490},
 {name:'Downtown',style:'downtown',x:0,z:-1750},
 {name:'Uptown',style:'riverside',x:-600,z:-3900},
 {name:'Bay Bridge',style:'bay',x:250,z:900},
 {name:'Riverside',style:'riverside',x:2700,z:-1600},
 {name:'Industrial',style:'industrial',x:3200,z:700},
 {name:'Airport',style:'airport',x:5780,z:1280},
 {name:'East Bay',style:'east',x:6660,z:-670}
].map(d=>Object.freeze(d)));
export function districtAt(x,z){let best=DISTRICTS[0],bd=Infinity;for(const d of DISTRICTS){const dd=(d.x-x)**2+(d.z-z)**2;if(dd<bd){bd=dd;best=d;}}return best;}
export function district(s,x=0){if(roadAt(s)===GRAND)return sectorAt(localS(s));if(inCity(s))return districtAt(x,CITY-s);frame(s,tmp);return districtAt(tmp.x,tmp.z);}

// Drivers meet in the parking area's lot: eight to an aisle, facing the exit.
export function meetSpawn(slot=0){
 const n=((slot%24)+24)%24,row=Math.floor(n/8),col=n%8,l=PARKING.from+50+col*26;
 return {distance:ROADS[PARKING.road].start+l,x:RAMP_EDGE.right+LOT_LAYOUT.aisles[row]};
}
// Raw access for geometry builders and the map (read-only by convention):
// every road's samples one after another (T.road, T.local), and each
// road's own (SAMPLE_OF).
export const SAMPLES=T;
export const ROAD_SAMPLES=SAMPLE_OF;
export const BAYSHORE=Object.freeze({atA:bay.atA,height:bay.height,offsetB:bay.offsetB,stackB:bay.stackB,U:bay.U,spacing:SPACING,turnaround:bay.turnaround});
