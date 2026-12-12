// Northline City Expressway: one closed loop through an original city.
//
// The eastbound carriageway (A) leaves the harbour, climbs over downtown, rides
// under the westbound deck for a stacked section, drops into the river tunnel,
// crosses the bay bridge and runs the fast industrial sweepers. At the east end
// a wide loop turns it round onto the westbound carriageway (B), which
// follows A back to the harbour, where a second loop turns it east again. The
// whole drive is one loop of arc length TRACK_LENGTH, so it never ends, and
// traffic on the far part of the loop is the oncoming carriageway.
//
// Coordinates: y up, ground at 0. Heading h: forward is (sin h, 0, -cos h), so
// h = 0 is north and h = PI/2 east; curvature k = dh/ds is positive turning
// right. Lateral offsets x are measured to the right of the direction of
// travel on the carriageway centreline. The decks are flat across (no
// banking in the bends): bank b is always 0, kept for the frame's shape.

export const LANE_WIDTH=3.7,LANES=3,STEP=2;
// Lane 0 is the fast lane beside the median, lane 2 the slow lane.
export const laneOffset=lane=>(lane-1)*LANE_WIDTH;
// Barrier faces either side of a carriageway (median side left).
export const EDGE=Object.freeze({left:-6.9,right:8.4});
export const DECK=Object.freeze({left:-7.6,right:9.1});

// Centre to centre of A and B side by side: the decks meet at the median, so
// their two parapets stand back to back as one central barrier, with no gap.
const SPACING=-2*DECK.left;
const STACK=7.8;                // B above A on the double deck
// The turnarounds: off the end of each carriageway the road swings right
// (`neck` radius), sweeps round a wide left loop (`radius`) and swings right
// again onto the other carriageway beside it, eased in and out (clothoids).
// `swing` (the length of each neck arc) is solved so the loop lands exactly
// on the other carriageway.
const TURNAROUND=Object.freeze({radius:180,neck:240,ease:80,reverse:120});

// Horizontal plan of A from the west loop: [length, curvature at the end];
// curvature changes linearly along each piece (clothoids), so a repeated
// value is a circular arc.
const R=r=>1/r;
const A_PLAN=[
 [720,0],                                        // harbour: parking area at grade
 [110,R(620)],[260,R(620)],[110,0],[160,0],       // harbour viaduct
 [110,-R(250)],[200,-R(250)],[160,R(230)],[170,R(230)],[110,0], // downtown S-bends
 [90,0],[110,-R(200)],[150,-R(200)],[110,0],      // around the tower block
 [380,0],[150,R(720)],[300,R(720)],[150,0],       // river tunnel
 [430,0],[150,R(460)],[250,R(460)],[150,0],       // riverside
 [300,0],[200,-R(1600)],[480,-R(1600)],[200,0],[250,0], // bay bridge
 [200,-R(920)],[400,-R(920)],[200,0],[620,0],     // industrial straight
 [200,R(820)],[340,R(820)],[200,0],               // airport sweeper
 [480,0],[150,-R(520)],[210,-R(520)],[150,0],[170,0] // east end
];
// Elevation of A (metres) against distance along A, smooth between keys.
const A_HEIGHT=[[0,0],[720,0],[1350,16],[1700,22],[2300,24],[3300,22],[3700,12],[4400,14],
 [5050,40],[5350,42.5],[5650,40],[6300,12],[7000,10],[7600,9],[8100,-8.5],[8650,-8.5],[9150,12],[1e9,12]];

// Districts along A (and B beside it) for the scenery and the map labels.
export const DISTRICTS=Object.freeze([
 {from:0,to:1350,name:'Harbor',style:'harbor'},
 {from:1350,to:3300,name:'Downtown',style:'downtown'},
 {from:3300,to:4500,name:'Riverside',style:'riverside'},
 {from:4500,to:6300,name:'Bay Bridge',style:'bay'},
 {from:6300,to:7900,name:'Industrial',style:'industrial'},
 {from:7900,to:8850,name:'Airport Tunnel',style:'airport'},
 {from:8850,to:1e9,name:'East Loop',style:'east'}
]);
// A distance ranges (shared by B) for the tunnel under the airport, the bay
// bridge and the stacked downtown deck (B rides above A).
export const TUNNEL=Object.freeze({from:8010,to:8735});
export const BRIDGE=Object.freeze({from:4860,to:5800,pylons:[5080,5580]});
export const DOUBLE_DECK=Object.freeze({from:2100,to:2700});
// Harbour parking area beside A (the meet): A distance range and width.
export const PARKING=Object.freeze({from:240,to:640,taper:80,width:38});

const smoother=(a,b,u)=>{const t=Math.max(0,Math.min(1,(u-a)/(b-a)));return t*t*t*(t*(t*6-15)+10);};
function pchip(keys){
 const n=keys.length,u=keys.map(k=>k[0]),y=keys.map(k=>k[1]),h=[],d=[],m=new Array(n).fill(0);
 for(let i=0;i<n-1;i++){h[i]=u[i+1]-u[i];d[i]=(y[i+1]-y[i])/h[i];}
 for(let i=1;i<n-1;i++)if(d[i-1]*d[i]>0){const w1=2*h[i]+h[i-1],w2=h[i]+2*h[i-1];m[i]=(w1+w2)/(w1/d[i-1]+w2/d[i]);}
 return x=>{let lo=0,hi=n-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(u[mid]<=x)lo=mid;else hi=mid;}
  const t=Math.max(0,Math.min(1,(x-u[lo])/h[lo])),t2=t*t,t3=t2*t;
  return (2*t3-3*t2+1)*y[lo]+(t3-2*t2+t)*h[lo]*m[lo]+(-2*t3+3*t2)*y[lo+1]+(t3-t2)*h[lo]*m[lo+1];};
}
const heightA=pchip(A_HEIGHT);

// Integrate a curvature plan in fine steps: x, z, heading.
function integrate(plan,start,dk=.25){
 const xs=[start.x],zs=[start.z],hs=[start.h];let x=start.x,z=start.z,h=start.h,k=start.k||0;
 for(const [length,kEnd] of plan){const n=Math.max(1,Math.round(length/dk)),k0=k;
  for(let i=1;i<=n;i++){const kMid=k0+(kEnd-k0)*(i-.5)/n,hMid=h+kMid*length/n/2;h+=kMid*length/n;x+=Math.sin(hMid)*length/n;z-=Math.cos(hMid)*length/n;xs.push(x);zs.push(z);hs.push(h);}
  k=kEnd;}
 return {xs,zs,hs,step:dk};
}
// A turnaround from its neck arc length: right, a wide left loop, right again,
// turning 180 degrees to the left in all. Its curvature runs the same either
// way round, so it ends level with where it began, facing back.
function loopPlan(swing,t=TURNAROUND){
 const k1=1/t.neck,k2=-1/t.radius,right=t.ease*k1/2+swing*k1+t.reverse*(k1+k2)/2;
 return [[t.ease,k1],[swing,k1],[t.reverse,k2],[t.radius*(Math.PI+2*right),k2],[t.reverse,k1],[swing,k1],[t.ease,0]];
}
// How far to the left of its start a turnaround ends.
const loopWidth=swing=>{const p=integrate(loopPlan(swing),{x:0,z:0,h:Math.PI/2},.5);return -p.zs[p.zs.length-1];};
// The neck arc that lands the loop on the other carriageway (SPACING across).
const SWING=(()=>{let lo=0,hi=1000;for(let i=0;i<50;i++){const m=(lo+hi)/2;if(loopWidth(m)>SPACING)lo=m;else hi=m;}return (lo+hi)/2;})();

function build(){
 const a=integrate(A_PLAN,{x:-4300,z:420,h:Math.PI/2}),U=(a.xs.length-1)*a.step;
 const atA=u=>{const f=Math.max(0,Math.min(a.xs.length-1.000001,u/a.step)),i=Math.floor(f),t=f-i;
  const h=a.hs[i]+(a.hs[i+1]-a.hs[i])*t;return {x:a.xs[i]+(a.xs[i+1]-a.xs[i])*t,z:a.zs[i]+(a.zs[i+1]-a.zs[i])*t,h};};
 // B: beside A to its left, the decks meeting at the median; stacked above
 // it downtown.
 const offsetB=u=>SPACING*(1-(smoother(DOUBLE_DECK.from-150,DOUBLE_DECK.from,u)-smoother(DOUBLE_DECK.to,DOUBLE_DECK.to+150,u)));
 const stackB=u=>STACK*(smoother(DOUBLE_DECK.from-600,DOUBLE_DECK.from-150,u)-smoother(DOUBLE_DECK.to+150,DOUBLE_DECK.to+600,u));
 const pts=[];// raw polyline: x, y, z, part, u
 const push=(x,y,z,part,u)=>pts.push([x,y,z,part,u]);
 for(let u=0;u<U;u+=.5){const p=atA(u);push(p.x,heightA(u),p.z,0,u);}
 {const p=atA(U),loop=integrate(loopPlan(SWING),{x:p.x,z:p.z,h:p.h},.5),y=heightA(U);
  for(let i=0;i<loop.xs.length-1;i++)push(loop.xs[i],y,loop.zs[i],2,U);}
 for(let u=U;u>0;u-=.5){const p=atA(u),o=offsetB(u);push(p.x-Math.cos(p.h)*o,heightA(u)+stackB(u),p.z-Math.sin(p.h)*o,1,u);}
 {const p=atA(0),o=offsetB(0),loop=integrate(loopPlan(SWING),{x:p.x-Math.cos(p.h)*o,z:p.z-Math.sin(p.h)*o,h:p.h+Math.PI},.5);
  for(let i=0;i<loop.xs.length-1;i++)push(loop.xs[i],heightA(0),loop.zs[i],3,0);}
 // Arc length of the raw polyline (horizontal and vertical).
 const n=pts.length,cum=new Float64Array(n+1);
 for(let i=0;i<n;i++){const p=pts[i],q=pts[(i+1)%n];cum[i+1]=cum[i]+Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]);}
 // Centre the city on the origin (float precision on the GPU).
 let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;for(const p of pts){x0=Math.min(x0,p[0]);x1=Math.max(x1,p[0]);z0=Math.min(z0,p[2]);z1=Math.max(z1,p[2]);}
 const cx=Math.round((x0+x1)/2),cz=Math.round((z0+z1)/2);for(const p of pts){p[0]-=cx;p[2]-=cz;}
 const length=cum[n],count=Math.round(length/STEP),step=length/count;
 const S={length,count,step,U,x:new Float64Array(count),y:new Float64Array(count),z:new Float64Array(count),h:new Float64Array(count),k:new Float64Array(count),g:new Float64Array(count),b:new Float64Array(count),part:new Uint8Array(count),u:new Float64Array(count),offsetB,stackB,atA:u=>{const p=atA(u);return {x:p.x-cx,z:p.z-cz,h:p.h};},heightA,spacing:SPACING,turnaround:{...TURNAROUND,swing:SWING},center:[cx,cz]};
 let j=0;
 for(let i=0;i<count;i++){const s=i*step;while(cum[j+1]<s)j++;const t=(s-cum[j])/(cum[j+1]-cum[j]),p=pts[j],q=pts[(j+1)%n];
  S.x[i]=p[0]+(q[0]-p[0])*t;S.y[i]=p[1]+(q[1]-p[1])*t;S.z[i]=p[2]+(q[2]-p[2])*t;S.part[i]=p[3];S.u[i]=p[4]+(q[3]===p[3]?(q[4]-p[4])*t:0);}
 for(let i=0;i<count;i++){const a0=(i-1+count)%count,a1=(i+1)%count;
  S.h[i]=Math.atan2(S.x[a1]-S.x[a0],-(S.z[a1]-S.z[a0]));const run=Math.hypot(S.x[a1]-S.x[a0],S.z[a1]-S.z[a0]);S.g[i]=(S.y[a1]-S.y[a0])/Math.max(1e-6,run);}
 // Curvature from the heading change, lightly smoothed against sampling noise.
 const raw=new Float64Array(count);for(let i=0;i<count;i++){let d=S.h[(i+1)%count]-S.h[(i-1+count)%count];d=Math.atan2(Math.sin(d),Math.cos(d));raw[i]=d/(2*step);}
 for(let i=0;i<count;i++){let sum=0;for(let k=-3;k<=3;k++)sum+=raw[(i+k+count)%count];S.k[i]=sum/7;}
 // No superelevation: the decks stay flat across through every bend.
 S.b.fill(0);
 return S;
}
const T=build();
export const TRACK_LENGTH=T.length;
export const A_LENGTH=T.U;
export const wrapS=s=>((s%T.length)+T.length)%T.length;
// Signed shortest distance from b to a along the loop.
export const deltaS=(a,b)=>wrapS(a-b+T.length/2)-T.length/2;

// Loop distance at the start of each part: A, east loop, B, west loop.
export const PARTS=(()=>{const starts=[0,0,0,0];for(let i=1;i<T.count;i++)if(T.part[i]!==T.part[i-1])starts[T.part[i]]=i*T.step;return Object.freeze({A:0,eastLoop:starts[2],B:starts[1],westLoop:starts[3]});})();
// Loop distance where A (or B beside it) is at distance u along A.
function partS(part,u){
 let lo=0,hi=T.count-1;const inPart=i=>T.part[i]===part;
 while(lo<T.count&&!inPart(lo))lo++;hi=lo;while(hi+1<T.count&&inPart(hi+1))hi++;
 const up=T.u[hi]>=T.u[lo];u=Math.max(Math.min(T.u[lo],T.u[hi]),Math.min(Math.max(T.u[lo],T.u[hi]),u));
 let a=lo,b=hi;while(b-a>1){const m=(a+b)>>1;if((T.u[m]<=u)===up)a=m;else b=m;}
 const t=T.u[b]===T.u[a]?0:(u-T.u[a])/(T.u[b]-T.u[a]);return (a+t*(b-a))*T.step;
}
export const sOnA=u=>partS(0,u),sOnB=u=>partS(1,u);

// Interpolated centreline frame at loop distance s (written into out).
export function frame(s,out={}){
 s=wrapS(s);const f=s/T.step,i=Math.floor(f)%T.count,j=(i+1)%T.count,t=f-Math.floor(f);
 let dh=T.h[j]-T.h[i];dh=Math.atan2(Math.sin(dh),Math.cos(dh));
 out.x=T.x[i]+(T.x[j]-T.x[i])*t;out.y=T.y[i]+(T.y[j]-T.y[i])*t;out.z=T.z[i]+(T.z[j]-T.z[i])*t;
 out.h=T.h[i]+dh*t;out.k=T.k[i]+(T.k[j]-T.k[i])*t;out.g=T.g[i]+(T.g[j]-T.g[i])*t;out.b=T.b[i]+(T.b[j]-T.b[i])*t;
 out.part=T.part[t<.5?i:j];out.u=T.u[i]+(T.part[i]===T.part[j]?(T.u[j]-T.u[i])*t:0);return out;
}
// World point on the deck surface at lateral offset x (right positive) and
// height above it (written into out).
const tmp={};
export function deckPoint(s,x,up=0,out={}){
 frame(s,tmp);const ch=Math.cos(tmp.h),sh=Math.sin(tmp.h),cb=Math.cos(tmp.b),sb=Math.sin(tmp.b);
 out.x=tmp.x+ch*(cb*x+sb*up);out.y=tmp.y-sb*x+cb*up;out.z=tmp.z+sh*(cb*x+sb*up);return out;
}
// Orthonormal basis of the deck at s: forward (along travel, with grade),
// right (with bank) and up, as plain arrays.
export function basis(s,out={f:[0,0,0],r:[0,0,0],u:[0,0,0]}){
 frame(s,tmp);const ch=Math.cos(tmp.h),sh=Math.sin(tmp.h),cb=Math.cos(tmp.b),sb=Math.sin(tmp.b),gl=Math.hypot(1,tmp.g);
 const f=out.f,r=out.r,u=out.u;f[0]=sh/gl;f[1]=tmp.g/gl;f[2]=-ch/gl;
 r[0]=ch*cb;r[1]=-sb;r[2]=sh*cb;
 // up = r x f, then make r exactly orthogonal: r = f x up.
 u[0]=r[1]*f[2]-r[2]*f[1];u[1]=r[2]*f[0]-r[0]*f[2];u[2]=r[0]*f[1]-r[1]*f[0];let l=Math.hypot(u[0],u[1],u[2]);u[0]/=l;u[1]/=l;u[2]/=l;
 r[0]=f[1]*u[2]-f[2]*u[1];r[1]=f[2]*u[0]-f[0]*u[2];r[2]=f[0]*u[1]-f[1]*u[0];l=Math.hypot(r[0],r[1],r[2]);r[0]/=l;r[1]/=l;r[2]/=l;
 return out;
}

// Where a car may drive across the carriageway at s: barrier faces, wider at
// the harbour parking area beside A.
export function bounds(s,out={}){
 frame(s,tmp);out.left=EDGE.left;out.right=EDGE.right;
 if(tmp.part===0){const p=PARKING,u=tmp.u;const open=smoother(p.from-p.taper,p.from,u)*(1-smoother(p.to,p.to+p.taper,u));out.right=EDGE.right+open*p.width;}
 return out;
}
export const parkingOpen=s=>{frame(s,tmp);if(tmp.part!==0)return 0;const p=PARKING;return smoother(p.from-p.taper,p.from,tmp.u)*(1-smoother(p.to,p.to+p.taper,tmp.u));};

// Section type at s: deck height over the ground decides viaduct, grade,
// cutting or tunnel; the bridge spans water.
export function section(s){
 frame(s,tmp);const u=tmp.u,onMain=tmp.part<2;
 if(onMain&&u>=TUNNEL.from&&u<=TUNNEL.to)return 'tunnel';
 if(onMain&&u>=BRIDGE.from&&u<=BRIDGE.to)return 'bridge';
 if(tmp.y>3)return 'viaduct';if(tmp.y<-1.5)return 'cutting';return 'grade';
}
export function district(s){frame(s,tmp);const u=tmp.part===2?T.U:tmp.part===3?0:tmp.u;return DISTRICTS.find(d=>u>=d.from&&u<d.to)||DISTRICTS[0];}

// Players start in the harbour parking area, facing along A.
export function meetSpawn(slot=0){const u=PARKING.from+60+(slot%8)*24;return {distance:sOnA(u),x:EDGE.right+10+Math.floor(slot/8)%3*9};}
// Raw access for geometry builders and the map (read-only by convention).
export const SAMPLES=T;
