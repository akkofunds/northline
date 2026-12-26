import {bloomSource} from './material-patch.js';
import {directionMap,inGallery} from './expressway.js';
import {streetDistance} from './streets.js';
import * as THREE from 'three';
import {GRAND,ROADS,ROAD_SAMPLES,JUNCTIONS,TUNNELS,BRIDGES,BRIDGE,BAYSHORE,EDGE,DECK,RAMP_EDGE,PARKING,LOT,LOT_SHIFT,MODE,
 auxWidth,parkingOpenAt,shaderScale,isCovered,inTunnel,sOnA,sOnB,basis,roadIndex,SAMPLES as T} from './track.js';
import {LAMPS,AUX_CODE,asphaltMaterial,litConcrete,tunnelTiles,uplitConcrete,metalMaterial,glowMaterial} from './night-materials.js';
import {waterField,WATER_LEVEL,GROUND_Y} from './terrain.js';
export {WATER_LEVEL,GROUND_Y};

// The expressways themselves, built once from the road samples: deck
// surfaces (wider where an extra lane leaves or joins), parapets meeting in
// a V at every ramp nose, deck slabs and box girders, piers (portal frames
// where one Bayshore deck passes over the other, none where another road
// runs underneath), embankments where a road comes down to the ground, the
// airport and park tunnels with their cuttings and portals, the
// cable-stayed bay bridge, overhead signs before every exit, street lamps
// and the parking area with its rest hall. Each road's geometry is merged
// per material in chunks along it so the renderer can cull what is out of
// view.

const CHUNK=200,PIER=36,VIADUCT=4.5,CEILING=6;
export const SECTION=Object.freeze({tunnel:1,covered:2,bridge:4,elevated:8,cutting:16,water:32,overDeck:64,underDeck:128});
const MAIN_LEFT=[[DECK.left,0],[DECK.left,1.07],[-7.3,1.07],[-7.05,.33],[EDGE.left,0]];

// ---------- Per-road section data ----------
// Frames, right edge (extra lane, lot), extra-lane widths, flags and girder
// depths at every sample of every road, with an index helper that wraps
// round a circuit or stops at a ramp's ends.
const RD=ROADS.map(road=>{
 const S=ROAD_SAMPLES[road.index],N=S.count,step=S.step,closed=road.closed,ramp=road.kind!=='circuit',bay=road.index===0;
 const F=new Float32Array(N*3),R=new Float32Array(N*3),U=new Float32Array(N*3),RIGHT=new Float32Array(N),AUXW=new Float32Array(N),FLAG=new Uint8Array(N),GIRDER=new Float32Array(N);
 const b={f:[0,0,0],r:[0,0,0],u:[0,0,0]};
 for(let i=0;i<N;i++){const l=i*step;basis(road.start+l,b);F.set(b.f,i*3);R.set(b.r,i*3);U.set(b.u,i*3);
  AUXW[i]=ramp?0:auxWidth(road.index,l);RIGHT[i]=road.edge.right+AUXW[i]+(road.index===PARKING.road?parkingOpenAt(road.index,l)*LOT.width:0);
  const bridge=BRIDGES.some(q=>q.road===road.index&&l>=q.from&&l<=q.to);
  const y=S.y[i],water=road===GRAND?bridge:waterField(S.x[i],S.z[i])>0;
  let f=0;
  if(inTunnel(road.index,l))f|=SECTION.tunnel;
  if(isCovered(road.index,l)&&!(f&SECTION.tunnel))f|=SECTION.covered;
  // The westbound deck right over the eastbound one, and the eastbound deck
  // where the westbound one is over any of it.
  if(bay&&S.part[i]===1&&BAYSHORE.offsetB(S.u[i])<14.3&&BAYSHORE.stackB(S.u[i])>7)f|=SECTION.overDeck;
  if(bay&&S.part[i]===0&&BAYSHORE.offsetB(S.u[i])<15.1&&BAYSHORE.stackB(S.u[i])>2)f|=SECTION.underDeck;
  if(bridge)f|=SECTION.bridge;
  if(water)f|=SECTION.water;
  if(y>.6&&(y>=VIADUCT||water)&&!(f&SECTION.tunnel))f|=SECTION.elevated;
  if(y<-.1&&!(f&SECTION.tunnel))f|=SECTION.cutting;
  FLAG[i]=f;GIRDER[i]=ramp?1.3:f&SECTION.overDeck?1.6:y<VIADUCT?1.02:f&SECTION.bridge?3.4:2.6;}
 // Ease girder depth changes over 60 m.
 const g=Float32Array.from(GIRDER),k=i=>closed?((i%N)+N)%N:Math.max(0,Math.min(N-1,i));
 for(let i=0;i<N;i++){let sum=0;for(let j=-15;j<=15;j++)sum+=g[k(i+j)];GIRDER[i]=sum/31;}
 return {road,S,N,step,closed,ramp,bay,F,R,U,RIGHT,AUXW,FLAG,GIRDER,k,scale:shaderScale(road.index),left:road.edge.left,
  GAP:new Float32Array(N).fill(9),WL:new Float32Array(N).fill(.7),WR:new Float32Array(N).fill(.7),NODE:null};
});
export const sectionAt=s=>{const d=RD[roadIndex(s)],l=s-d.road.start;let i=Math.round(l/d.step);i=d.closed?((i%d.N)+d.N)%d.N:Math.max(0,Math.min(d.N-1,i));return d.FLAG[i];};

// A world point on a road's deck frame at (possibly fractional) sample i:
// lateral x, height up.
function at(d,i,x,up,out=[0,0,0]){
 const i0=Math.floor(i),w=i-i0,a=d.k(i0),b=d.k(i0+1),S=d.S,R=d.R,U=d.U,ja=a*3,jb=b*3;
 for(let c=0;c<3;c++){const P=c===0?S.x:c===1?S.y:S.z,base=P[a]+(P[b]-P[a])*w,r=R[ja+c]+(R[jb+c]-R[ja+c])*w,u=U[ja+c]+(U[jb+c]-U[ja+c])*w;out[c]=base+r*x+u*up;}
 return out;
}
function axes(d,i){const k=d.k(Math.round(i)),j=k*3;return {f:[d.F[j],d.F[j+1],d.F[j+2]],r:[d.R[j],d.R[j+1],d.R[j+2]],u:[d.U[j],d.U[j+1],d.U[j+2]],c:[d.S.x[k],d.S.y[k],d.S.z[k]],k};}
function dir(d,i,x,up){const j=d.k(Math.round(i))*3,v=[d.R[j]*x+d.U[j]*up,d.R[j+1]*x+d.U[j+1]*up,d.R[j+2]*x+d.U[j+2]*up],l=Math.hypot(v[0],v[1],v[2])||1;return [v[0]/l,v[1]/l,v[2]/l];}

// ---------- Noses ----------
// Where a ramp runs beside the road it leaves or joins, the road's right
// parapet and the ramp's left one are back to back: each is thinned to half
// the gap between the two edge lines so they meet in a V at the nose.
{
 const WIN=30,REACH=700;
 const edge=(d,i,x)=>at(d,i,x,0);
 for(const j of JUNCTIONS){
  const road=RD[j.road],ramp=RD[j.ramp],nr=j.s/road.step,n=Math.min(ramp.N,Math.round(REACH/ramp.step)),split=j.type==='split';
  // The ramp's samples from its nose end, against the road's samples near
  // the same distance from the nose (either way round).
  for(let m=0;m<n;m++){
   const pi=split?m:ramp.N-1-m,guess=Math.round(split?nr+m*ramp.step/road.step:nr-m*ramp.step/road.step),b=edge(ramp,pi,RAMP_EDGE.left);
   let best=Infinity,bk=-1;
   for(let q=-WIN;q<=WIN;q++){const rk=road.k(guess+q),a=edge(road,rk,EDGE.right);if(Math.abs(a[1]-b[1])>2)continue;const gap=Math.hypot(a[0]-b[0],a[2]-b[2]);if(gap<best){best=gap;bk=rk;}}
   if(bk<0)continue;
   ramp.GAP[pi]=Math.min(ramp.GAP[pi],best);road.GAP[bk]=Math.min(road.GAP[bk],best);
  }
 }
 // Fill road samples the search skipped between two it found.
 for(const d of RD){if(d.ramp)continue;for(let i=0;i<d.N;i++){if(d.GAP[i]<9)continue;const a=d.GAP[d.k(i-1)],b=d.GAP[d.k(i+1)];if(a<9&&b<9)d.GAP[i]=(a+b)/2;}}
}
const thick=gap=>Math.max(.04,Math.min(.7,gap/2-.02));
for(const d of RD)for(let i=0;i<d.N;i++){
 if(d.ramp)d.WL[i]=thick(d.GAP[i]);
 else d.WR[i]=d.RIGHT[i]>d.road.edge.right+.3?.7:thick(d.GAP[i]);
}
function rightProfile(r,w){const k=Math.min(1,w/.7);return [[r,0],[r+.15*k,.33],[r+.4*k,1.07],[r+w,1.07],[r+w,0]];}
function leftProfile(l,w){const k=Math.min(1,w/.7);return [[l-w,0],[l-w,1.07],[l-.4*k,1.07],[l-.15*k,.33],[l,0]];}

// Sweep nodes: every road's cross-sections are laid at the same samples, as
// far apart as 16 m where the road runs straight and level and nothing about
// its section changes, as close as 4 m in the tightest bends.
for(const d of RD){
 const NODE=new Uint8Array(d.N+1),S=d.S,same=(i,j)=>{const a=d.k(i),b=d.k(j);return d.FLAG[a]===d.FLAG[b]&&Math.abs(d.RIGHT[a]-d.RIGHT[b])<.04&&Math.abs(d.GAP[a]-d.GAP[b])<.04&&Math.abs(d.GIRDER[a]-d.GIRDER[b])<.06;};
 const turn=(i,j)=>{const a=d.k(i),b=d.k(j);let dh=S.h[b]-S.h[a];dh=Math.atan2(Math.sin(dh),Math.cos(dh));return Math.abs(dh);};
 const end=d.closed?d.N:d.N-1;let i=0;NODE[0]=1;
 while(i<end){let j=i+2;
  while(j+2<=end&&j+2-i<=8&&(j+2)%CHUNK!==2&&turn(i,j+2)<.012&&Math.abs(S.g[d.k(j+2)]-S.g[d.k(i)])<.006&&same(i,j+2)&&same(j,j+2))j+=2;
  if(j>end)j=end;NODE[j]=1;i=j;}
 for(let c=0;c<=end;c+=CHUNK)NODE[c]=1;NODE[end]=1;
 d.NODE=NODE;
}

// Whether another road runs under a point (x, z) at height y, within
// `radius` of it plus that road's half width: a pier would stand in it.
const CELL=40,UNDER=new Map();
for(let i=0;i<T.count;i+=2){const key=Math.floor(T.x[i]/CELL)+','+Math.floor(T.z[i]/CELL);if(!UNDER.has(key))UNDER.set(key,[]);UNDER.get(key).push(i);}
function roadBelow(x,z,y,radius){
 const cx=Math.floor(x/CELL),cz=Math.floor(z/CELL),r=Math.ceil((radius+17)/CELL);
 for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){const list=UNDER.get((cx+a)+','+(cz+b));if(!list)continue;
  for(const i of list){if(T.y[i]>y-3.5)continue;const road=ROADS[T.road[i]],d=RD[road.index],k=i-road.i0;
   const half=road.kind==='circuit'?Math.max(9.6,d.RIGHT[k]+1.2):Math.max(5.4,d.RIGHT[k]+1.2);if(Math.hypot(T.x[i]-x,T.z[i]-z)<radius+half)return true;}}
 return false;
}

// ---------- Geometry ----------
// Accumulator for one material in one chunk. Lit geometry carries shading
// coordinates (lateral x, distance s, height, mode) and the road's axes for
// the street-lighting shader.
class Geo{
 constructor(lit){this.lit=lit;this.pos=[];this.nor=[];this.idx=[];if(lit){this.road=[];this.fwd=[];this.right=[];}}
 vertex(p,n,d,i,x,up,mode){
  this.pos.push(p[0],p[1],p[2]);this.nor.push(n[0],n[1],n[2]);
  if(this.lit){if(d){const k=d.k(Math.round(i))*3;this.road.push(x,i*d.step*d.scale,up,mode);this.fwd.push(d.F[k],d.F[k+1],d.F[k+2]);this.right.push(d.R[k],d.R[k+1],d.R[k+2]);}
   else{this.road.push(0,0,0,MODE.none);this.fwd.push(0,0,-1);this.right.push(1,0,0);}}
  return this.pos.length/3-1;
 }
 quad(a,b,c,dd){this.idx.push(a,b,c,b,dd,c);}
 geometry(){
  if(!this.idx.length)return null;const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.nor,3));
  if(this.lit){g.setAttribute('aRoad',new THREE.Float32BufferAttribute(this.road,4));g.setAttribute('aFwd',new THREE.Float32BufferAttribute(this.fwd,3));g.setAttribute('aRight',new THREE.Float32BufferAttribute(this.right,3));}
  g.setIndex(this.pos.length/3>65535?new THREE.Uint32BufferAttribute(this.idx,1):new THREE.Uint16BufferAttribute(this.idx,1));g.computeBoundingSphere();return g;
 }
}
// Sweep a cross-section (points [x, up], wound so the outward normal of
// each edge is (-dy, dx)) along a road from (fractional) sample i0 to i1.
// mode(i): the shading mode; shiftX(i, mode): the shading x offset.
function sweep(d,geo,i0,i1,profile,mode=()=>MODE.none,shiftX=null){
 if(i1-i0<1e-3)return;
 const list=[i0];for(let i=Math.floor(i0)+1;i<i1-.25;i++)if(d.NODE[i]&&i>i0+.25)list.push(i);list.push(i1);
 let prev=null;
 for(const i of list){
  const pts=profile(i),m=mode(i),sx=shiftX?shiftX(i,m):0,row=[];
  for(let j=0;j<pts.length-1;j++){const [x0,y0]=pts[j],[x1,y1]=pts[j+1],n=dir(d,i,-(y1-y0),x1-x0);
   row.push(geo.vertex(at(d,i,x0,y0),n,d,i,x0+sx,y0,m),geo.vertex(at(d,i,x1,y1),n,d,i,x1+sx,y1,m));}
  if(prev)for(let j=0;j<row.length;j+=2)geo.quad(prev[j],prev[j+1],row[j],row[j+1]);
  prev=row;
 }
}
// Runs of whole samples in [a, b] where test(sample) holds.
function runs(d,a,b,test){const out=[];let start=-1;for(let i=a;i<=b;i++){const ok=test(d.k(i));if(ok&&start<0)start=i;if((!ok||i===b)&&start>=0){const end=ok?i:i-1;if(end>start)out.push([start,end]);start=-1;}}return out;}
// The same, clipped to the fractional range [i0, i1].
function clipped(d,i0,i1,test){return runs(d,Math.floor(i0),Math.ceil(i1),test).map(([a,b])=>[Math.max(a,i0),Math.min(b,i1)]).filter(([a,b])=>b-a>1e-3);}
// An oriented box: centre c, unit axes ax/ay/az with half sizes.
function box(geo,c,ax,ay,az,hx,hy,hz){
 const faces=[[ax,ay,az,hx,hy,hz],[neg(ax),ay,neg(az),hx,hy,hz],[az,ay,neg(ax),hz,hy,hx],[neg(az),ay,ax,hz,hy,hx],[ay,az,ax,hy,hz,hx],[neg(ay),az,neg(ax),hy,hz,hx]];
 for(const [n,u,v,hn,hu,hv] of faces){const corner=(su,sv)=>[c[0]+n[0]*hn+u[0]*hu*su+v[0]*hv*sv,c[1]+n[1]*hn+u[1]*hu*su+v[1]*hv*sv,c[2]+n[2]*hn+u[2]*hu*su+v[2]*hv*sv];
  const a=geo.vertex(corner(-1,-1),n,null),b=geo.vertex(corner(1,-1),n,null),cc=geo.vertex(corner(-1,1),n,null),dd=geo.vertex(corner(1,1),n,null);
  geo.idx.push(a,cc,b,b,cc,dd);}
}
const neg=a=>[-a[0],-a[1],-a[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const norm=a=>{const l=Math.hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l];},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const flat=a=>norm([a[0],0,a[2]]),UP=[0,1,0];
// A thin beam from p to q (cables, arms).
function beam(geo,p,q,w,h=w){const dd=sub(q,p),len=Math.hypot(dd[0],dd[1],dd[2]),az=scale(dd,1/len),side=cross(UP,az),ax=Math.hypot(...side)<1e-3?[1,0,0]:norm(side),ay=cross(az,ax);box(geo,scale(add(p,q),.5),ax,ay,az,w/2,h/2,len/2);}

// ---------- Signs ----------
// Overhead gantry signs: white type on expressway green, lit at night.
const SIGN_CACHE=new Map();
function signMaterial(lines,arrow){
 const key=lines.join('|')+'|'+arrow;if(SIGN_CACHE.has(key))return SIGN_CACHE.get(key);
 let map=null;
 if(typeof document!=='undefined'){
  map=directionMap(lines[0],lines[1],arrow);
 }
 const m=new THREE.MeshStandardMaterial({color:map?'#ffffff':'#0d5b37',map,emissive:'#ffffff',emissiveMap:map,emissiveIntensity:.3,roughness:.55,metalness:0});
 bloomSource(m);SIGN_CACHE.set(key,m);return m;
}

const MATERIAL_KEYS=['road','barrier','wall','tiles','structure','pylon','metal','lamp','tunnelLamp','cable','beacon','parkLamp','cushion','stripe','hall','window','vend'];
const LIT_KEYS=new Set(['road','barrier','wall','tiles']);

export function buildWorld(scene,loopOnly=false){
 const materials={road:asphaltMaterial(),barrier:litConcrete('#9a978f','barrier'),wall:litConcrete('#8c8a84','wall'),tiles:tunnelTiles(),
  structure:uplitConcrete('#86837c'),pylon:uplitConcrete('#b6b2a8'),metal:metalMaterial(),lamp:glowMaterial('#cdebff',5),tunnelLamp:glowMaterial('#ffb45b',2.7),
  cable:glowMaterial('#add7ff',.94),beacon:glowMaterial('#ff2a1c',9),parkLamp:glowMaterial('#ffc58a',6),
  cushion:new THREE.MeshStandardMaterial({color:'#e8b81c',emissive:'#e8b81c',emissiveIntensity:.14,roughness:.6}),stripe:new THREE.MeshStandardMaterial({color:'#18191b',roughness:.6}),
  hall:new THREE.MeshStandardMaterial({color:'#2c2e31',roughness:.7}),window:glowMaterial('#ffe6bf',3.2),vend:glowMaterial('#9fd8ff',4)};
 const group=new THREE.Group();group.name='expressway';
 const lamps=[],signs=[],chunkOf=new Map();
 const fresh=()=>Object.fromEntries(MATERIAL_KEYS.map(k=>[k,new Geo(LIT_KEYS.has(k))]));
 const geoAt=(road,i)=>{const list=chunkOf.get(road),d=RD[road];return list[Math.min(list.length-1,Math.floor(d.k(Math.round(i))/CHUNK))];};

 for(const d of RD){
  if((d.road===GRAND)!==loopOnly)continue;
  const road=d.road,list=[];chunkOf.set(road.index,list);
  const noses=JUNCTIONS.filter(j=>j.road===road.index).map(j=>j.s/d.step);
  const covered=k=>d.FLAG[k]&(SECTION.tunnel|SECTION.covered);
  const lotAt=i=>road.index===PARKING.road&&parkingOpenAt(road.index,d.k(Math.round(i))*d.step)>.5;
  const roadMode=i=>{const k=d.k(Math.round(i));if(d.ramp)return lotAt(i)?MODE.parking:MODE.ramp;return (covered(k)?MODE.covered:MODE.open)+Math.min(d.AUXW[k],AUX_CODE*.43)/AUX_CODE;};
  const wallMode=i=>{const m=roadMode(i);return d.ramp?m:Math.floor(m);};
  const lotShift=(i,m)=>m===MODE.parking?LOT_SHIFT:0;
  // The right edge either side of a nose (the extra lane ends or starts
  // there), or anywhere else.
  const rightAt=(i,side=0)=>{if(d.ramp)return d.RIGHT[d.k(Math.round(i))];const l=((i*d.step+side*.01)%road.length+road.length)%road.length;return road.edge.right+auxWidth(road.index,l);};
  const right=(i,i0,i1)=>i===i0?rightAt(i,1):i===i1?rightAt(i,-1):d.RIGHT[d.k(Math.round(i))];
  const wRight=(i,r)=>d.ramp?.7:r>road.edge.right+.3?.7:d.WR[d.k(Math.round(i))];
  const wLeft=i=>d.WL[d.k(Math.round(i))];
  const count=d.closed?Math.ceil(d.N/CHUNK):Math.ceil((d.N-1)/CHUNK);
  for(let c=0;c<count;c++){
   const a=c*CHUNK,b=d.closed?Math.min(d.N,(c+1)*CHUNK):Math.min(d.N-1,(c+1)*CHUNK),geo=fresh();list.push(geo);
   // Segments of this chunk between noses.
   const cuts=[a,...noses.filter(n=>n>a&&n<b).sort((x,y)=>x-y),b],segs=[];for(let n=0;n+1<cuts.length;n++)segs.push([cuts[n],cuts[n+1]]);
   // Deck surface: the carriageway, then the extra lane or the lot beside it.
   sweep(d,geo.road,a,b,()=>[[d.left,0],[road.edge.right,0]],roadMode,lotShift);
   for(const [s0,s1] of segs)for(const [i0,i1] of clipped(d,s0,s1,k=>d.RIGHT[k]>road.edge.right+.02||d.RIGHT[d.k(k+1)]>road.edge.right+.02||d.RIGHT[d.k(k-1)]>road.edge.right+.02))
    sweep(d,geo.road,i0,i1,i=>[[road.edge.right,0],[Math.max(road.edge.right+.01,right(i,s0===i0?i0:-1,s1===i1?i1:-1)),0]],d.ramp?()=>MODE.parking:roadMode,d.ramp?()=>LOT_SHIFT:null);
   // Parapets: the left one (the median half on the Bayshore), and the right
   // one along the edge, the extra lane or the lot, broken at the noses.
   if(road===GRAND){
    for(const n of [-1,1]){
     const x=n<0?EDGE.left:EDGE.right;
     // The W-beam and the exposed lip of the tarmac follow the exact
     // same road samples as the collision boundary.
     const profile=points=>n>0?points:points.reverse();
     sweep(d,geo.barrier,a,b,()=>profile([[x,0],[x,.078],[x+n*.041,.12],[x+n*.42,.12],[x+n*.48,.079],[x+n*.48,-.05]]),wallMode);
     sweep(d,geo.metal,a,b,()=>profile([[x+.15*n,.437],[x+.106*n,.44],[x+.021*n,.491],[x,.518],[x,.569],[x+.016*n,.59],[x+.079*n,.634],[x+.079*n,.66],
       [x+.016*n,.7],[x,.725],[x,.789],[x+.021*n,.81],[x+.11*n,.848],[x+.16*n,.843],[x+.16*n,.46]]));
     for(const [i0,i1] of runs(d,a,b,k=>d.FLAG[k]&SECTION.tunnel))
      sweep(d,geo.barrier,i0,i1,()=>profile([[x+.2*n,0],[x+.32*n,1.1],[x+.76*n,1.1]]),wallMode);
    }
   }else{
   sweep(d,geo.barrier,a,b,i=>d.bay?MAIN_LEFT:leftProfile(d.left,wLeft(i)),wallMode,lotShift);
   for(const [i0,i1] of segs)sweep(d,geo.barrier,i0,i1,i=>{const r=right(i,i0,i1);return rightProfile(r,wRight(i,r));},
    i=>d.ramp&&d.RIGHT[d.k(Math.round(i))]>RAMP_EDGE.right+.5?MODE.parking:wallMode(i),lotShift);
   }
   // Deck slab and box girder over a viaduct; a filled embankment between
   // retaining walls where the road is low over the land.
   for(const [s0,s1] of segs){
    const ends=i=>{const r=right(i,s0,s1);return [r+wRight(i,r),d.left-(d.bay?.7:wLeft(i))];};
    for(const [i0,i1] of clipped(d,s0,s1,k=>(d.FLAG[k]&SECTION.elevated)>0))
     sweep(d,geo.structure,i0,i1,i=>{const [rd,ld]=ends(i),k=d.k(Math.round(i)),g=Math.max(1.02,d.GIRDER[k]),cw=d.ramp?1.9:3.6,bw=d.ramp?1.3:2.6,slab=d.ramp?-1.03:-1;
      return [[rd,0],[rd,slab],[cw,slab],[bw,-g],[-bw,-g],[-cw,slab],[ld,slab],[ld,0]];});
    for(const [i0,i1] of clipped(d,s0,s1,k=>d.S.y[k]>-.1&&!(d.FLAG[k]&(SECTION.elevated|SECTION.tunnel|SECTION.water))))
     sweep(d,geo.wall,i0,i1,i=>{const [rd,ld]=ends(i),base=GROUND_Y-.5-d.S.y[d.k(Math.round(i))];return [[rd,0],[rd,base],[ld,base],[ld,0]];},()=>MODE.open);
   }
   // Tunnels: a tiled tube with a line of ceiling lights.
   for(const [i0,i1] of runs(d,a,b,k=>d.FLAG[k]&SECTION.tunnel)){
    sweep(d,geo.tiles,i0,i1,()=>[[DECK.right,1.07],[DECK.right,5.8],[DECK.left,5.8],[DECK.left,1.07]],()=>MODE.covered);
    for(let n=Math.ceil(i0*d.step*d.scale/CEILING);n*CEILING/d.scale/d.step<=i1;n++){const i=n*CEILING/d.scale/d.step,{f,r,u}=axes(d,i);box(geo.tunnelLamp,at(d,i,.8,5.72),r,u,f,.22,.05,1.1);}
   }
   // Under the stacked deck: a line of lights on its underside.
   for(const [i0,i1] of runs(d,a,b,k=>d.FLAG[k]&SECTION.covered))
    for(let n=Math.ceil(i0*d.step*d.scale/CEILING);n*CEILING/d.scale/d.step<=i1;n++){
     const i=n*CEILING/d.scale/d.step,k=d.k(Math.round(i)),{f,r,u}=axes(d,i),u0=d.S.u[k],above=RD[0],j=above.k(Math.round(sOnB(u0)/above.step));
     const h=BAYSHORE.stackB(u0)-Math.max(1.02,above.GIRDER[j])-.08;if(h<5)continue;box(geo.tunnelLamp,at(d,i,.8,h),r,u,f,.22,.05,1.1);}
   // Retaining walls through the cuttings either side of a tunnel, from
   // below the ground to a coping above it (the Bayshore's two carriageways
   // share one cutting: no wall between them). The ground is cut away
   // between them (see cuttingHoles).
   const inCut=k=>(d.FLAG[k]&SECTION.cutting)>0||((d.FLAG[k]&SECTION.tunnel)>0&&((d.FLAG[d.k(k-1)]|d.FLAG[d.k(k+1)])&SECTION.cutting)>0);
   for(const [i0,i1] of runs(d,a,b,inCut)){
    const y=i=>d.S.y[d.k(Math.round(i))],top=i=>Math.max(1.6,.9-y(i)),base=i=>GROUND_Y-.4-y(i);
    if(!d.bay)sweep(d,geo.wall,i0,i1,i=>[[DECK.left-.6,base(i)],[DECK.left-.6,top(i)],[DECK.left,top(i)],[DECK.left,1.07]],()=>MODE.open);
    sweep(d,geo.wall,i0,i1,i=>[[DECK.right,1.07],[DECK.right,top(i)],[DECK.right+.6,top(i)],[DECK.right+.6,base(i)]],()=>MODE.open);
    for(const i of [i0,i1]){const k=d.k(i),next=i===i0?d.k(k-1):d.k(k+1);if(inCut(next)||d.FLAG[next]&SECTION.tunnel)continue;
     const {f,r,u}=axes(d,i),h=(top(i)-base(i))/2,mid=(top(i)+base(i))/2;
     for(const x of d.bay?[DECK.right+.3]:[DECK.left-.3,DECK.right+.3])box(geo.wall,at(d,i,x,mid),r,u,f,.3,h,.05);}
   }
   // Street lamps on the left parapet, their heads over the fast lane (over
   // the lane on a ramp), every LAMPS.spacing of shading distance: none in
   // tunnels, under the stacked deck or on a parapet thinned at a nose.
   {const pole=d.ramp?LAMPS.rampPole:LAMPS.pole,hx=d.ramp?LAMPS.rampX:LAMPS.x;
    for(let n=Math.ceil(a*d.step*d.scale/LAMPS.spacing);n*LAMPS.spacing/d.scale/d.step<b-1e-6;n++){
     const i=n*LAMPS.spacing/d.scale/d.step,k=d.k(Math.round(i));
     if(road===GRAND&&!(d.FLAG[k]&SECTION.bridge))continue;
     if(d.FLAG[k]&(SECTION.tunnel|SECTION.covered|SECTION.underDeck)||d.WL[k]<.66||inGallery(road,i*d.step))continue;
     const {f,r,u}=axes(d,i),base=at(d,i,pole,road===GRAND?.12:1.07),top=at(d,i,pole,LAMPS.height+.55),head=at(d,i,hx,LAMPS.height+.1);
     box(geo.metal,scale(add(base,top),.5),r,u,f,.13,(LAMPS.height+(road===GRAND?.43:-.52))/2,.13);
     beam(geo.metal,top,at(d,i,hx-.2,LAMPS.height+.42),.12,.12);
     box(geo.metal,at(d,i,hx,LAMPS.height+.28),r,u,f,.62,.1,.24);
     box(geo.lamp,at(d,i,hx,LAMPS.height+.16),r,u,f,.5,.03,.17);
     lamps.push({x:head[0],y:head[1],z:head[2],s:road.start+k*d.step,kind:'street'});
    }}
   // The lot's tall lamps stand on its far parapet, their heads leaning in.
   if(road.index===PARKING.road){const head=LAMPS.parkRow-LOT_SHIFT;
    for(let n=Math.ceil(a*d.step/LAMPS.parkSpacing);n*LAMPS.parkSpacing/d.step<b-1e-6;n++){
     const i=n*LAMPS.parkSpacing/d.step,k=d.k(Math.round(i));if(d.RIGHT[k]<RAMP_EDGE.right+LOT.width-.5)continue;
     const {f,r,u}=axes(d,i),pole=d.RIGHT[k]+.35;
     box(geo.metal,at(d,i,pole,(LAMPS.parkHeight+1.07)/2+.5),r,u,f,.18,(LAMPS.parkHeight-1.07)/2+.5,.18);beam(geo.metal,at(d,i,pole,LAMPS.parkHeight+.9),at(d,i,head,LAMPS.parkHeight+.3),.14,.14);
     box(geo.metal,at(d,i,head,LAMPS.parkHeight+.2),r,u,f,.7,.12,.32);
     for(const side of [-.45,.45])box(geo.parkLamp,at(d,i,head+side,LAMPS.parkHeight+.06),r,u,f,.3,.03,.22);
     const h=at(d,i,head,LAMPS.parkHeight);lamps.push({x:h[0],y:h[1],z:h[2],s:road.start+k*d.step,kind:'park'});}}
   // Piers every 36 m under the viaducts, none where another road passes
   // underneath; portal frames under the stacked deck so their legs stand
   // either side of the deck below; a grid of columns under the lot.
   for(let n=Math.ceil(a*d.step/PIER);n*PIER/d.step<b-1e-6;n++){
    const i=Math.round(n*PIER/d.step),k=d.k(i),flag=d.FLAG[k],y=d.S.y[k];
    if(!(flag&SECTION.elevated)||road===GRAND&&!(flag&SECTION.bridge))continue;
    if(d.bay&&flag&SECTION.bridge){const u=d.S.u[k];if(u>BRIDGE.pylons[0]-30&&u<BRIDGE.pylons[1]+30)continue;if(BRIDGE.pylons.some(p=>Math.abs(u-p)<40))continue;}
    const {c,f,r}=axes(d,i);if(streetDistance(c[0],c[2])<5)continue;
    const ground=flag&SECTION.water?WATER_LEVEL-.4:GROUND_Y-.2,soffit=c[1]-Math.max(1.02,d.GIRDER[k])-.05,R=flat(r),F=flat(f);
    if(flag&SECTION.overDeck){
     const below=RD[0],j=below.k(Math.round(sOnA(d.S.u[k])/below.step)),off=(below.S.x[j]-c[0])*R[0]+(below.S.z[j]-c[2])*R[2];
     const x0=Math.min(off-9.9,-10.2)-1.3,x1=Math.max(off+9.9,10.2)+1.3,h=soffit-1.4-ground;
     for(const x of [x0,x1])box(geo.structure,[c[0]+R[0]*x,ground+h/2,c[2]+R[2]*x],R,UP,F,1.1,h/2,1.3);
     box(geo.structure,[c[0]+R[0]*(x0+x1)/2,soffit-.75,c[2]+R[2]*(x0+x1)/2],R,UP,F,(x1-x0)/2+1.1,.75,1.5);
     continue;
    }
    const lot=road.index===PARKING.road&&d.RIGHT[k]>RAMP_EDGE.right+12;
    if(!lot&&roadBelow(c[0],c[2],y,d.ramp?2.6:4.6))continue;
    const h=soffit-1.5-ground;if(h<.3)continue;
    if(d.ramp){box(geo.structure,[c[0],ground+h/2,c[2]],R,UP,F,.9,h/2,.9);box(geo.structure,[c[0],soffit-.6,c[2]],R,UP,F,2.6,.6,1);}
    else{box(geo.structure,[c[0],ground+h/2,c[2]],R,UP,F,1.15,h/2,1.5);box(geo.structure,[c[0],soffit-.75,c[2]],R,UP,F,4.6,.75,1.35);}
    if(lot){const span=d.RIGHT[k];for(let x=12;x<span-2;x+=12){const p=add(c,scale(R,x)),hh=c[1]-1.03-.9-ground;box(geo.structure,[p[0],ground+hh/2,p[2]],R,UP,F,.6,hh/2,.6);}
     const mid=(span+.7-2.6)/2;box(geo.structure,add(add(c,scale(R,mid+1.3)),[0,-1.03-.45,0]),R,UP,F,(span+.7+2.6)/2,.45,.7);}
   }
  }
 }
 if(!loopOnly){
 // Yellow and black tips on the V where each ramp leaves: the first metres
 // of both parapets, just proud of the concrete.
 for(const j of JUNCTIONS){if(j.type!=='split')continue;
  const road=RD[j.road],ramp=RD[j.ramp],i0=j.s/road.step;
  for(let n=0;n<7;n++){
   const key=n%2?'stripe':'cushion',a=i0+n,b=i0+n+1,gr=geoAt(j.road,a),gp=geoAt(j.ramp,n);
   sweep(road,gr[key],a,b,i=>rightProfile(EDGE.right-.012,road.WR[road.k(Math.round(i))]+.024));
   sweep(ramp,gp[key],n,n+1,i=>leftProfile(RAMP_EDGE.left+.012,ramp.WL[ramp.k(Math.round(i))]+.024));
  }
 }
 // Overhead signs 640 m and 260 m before each exit: a gantry standing on
 // both parapets with the road ahead over the lanes and the exit over the
 // extra lane.
 for(const j of JUNCTIONS){if(j.type!=='split')continue;const d=RD[j.road],exit=ROADS[j.ramp];
  for(const back of [640,260]){
   const i=(j.s-back)/d.step,k=d.k(Math.round(i));if(d.FLAG[k]&(SECTION.tunnel|SECTION.covered|SECTION.underDeck))continue;
   const geo=geoAt(j.road,i),{f,r,u}=axes(d,i),leftPost=d.left-.35,rightPost=d.RIGHT[k]+.35;
   for(const x of [leftPost,rightPost])box(geo.metal,at(d,i,x,4.41),r,u,f,.2,3.34,.2);
   box(geo.metal,at(d,i,(leftPost+rightPost)/2,7.75),r,u,f,(rightPost-leftPost)/2+.3,.3,.3);
   const ahead=d.bay?['BAYSHORE LINE',d.S.part[k]===0?'EAST':'WEST']:[d.road.name.toUpperCase(),'NO HESI'];
   const out=[exit.kind==='exit'?'CITY · '+exit.name.toUpperCase():exit.sign,'EXIT  '+back+' m'];
   signs.push({material:signMaterial(ahead,'up'),at:at(d,i,-.6,8.6),r,u,f,w:7.2},{material:signMaterial(out,'right'),at:at(d,i,Math.max(EDGE.right+1.4,d.RIGHT[k]-3.6),8.6),r,u,f,w:7.2});
  }}
 // The parking area's rest hall beyond the lot's far parapet: lit windows,
 // a row of vending machines, columns under its slab.
 {const d=RD[PARKING.road],mid=(PARKING.from+PARKING.to)/2/d.step,geo=geoAt(PARKING.road,mid),{f,r,u}=axes(d,mid),x=RAMP_EDGE.right+LOT.width+9.2;
  const c=at(d,mid,x,0),R=flat(r),F=flat(f);box(geo.structure,add(c,scale(u,-.6)),r,u,f,8.4,.6,48);
  box(geo.hall,add(c,scale(u,3)),r,u,f,6,3,30);
  for(let s=-26;s<=26;s+=4)box(geo.window,add(add(c,scale(u,2.6)),add(scale(r,-6.02),scale(f,s))),r,u,f,.02,1.2,1.5);
  for(let s=34;s<=42;s+=1.6)box(geo.vend,add(add(c,scale(u,1)),add(scale(r,-7.2),scale(f,s))),r,u,f,.4,1,.6);
  const ground=waterField(c[0],c[2])>0?WATER_LEVEL-.4:GROUND_Y-.2,h=c[1]-1.2-ground;
  for(const s of [-42,-14,14,42])for(const side of [-5,5]){const p=add(c,add(scale(R,side),scale(F,s)));box(geo.structure,[p[0],ground+h/2,p[2]],R,UP,F,.6,h/2,.6);}}
 // Bay bridge pylons (H-frames shared by both carriageways) and stay cables.
 {const d=RD[0];
  for(const u of BRIDGE.pylons){
   const ia=Math.round(sOnA(u)/d.step),ib=Math.round(sOnB(u)/d.step),A=axes(d,ia),B=axes(d,ib),geo=geoAt(0,ia);
   const legA=add(A.c,scale(flat(A.r),d.RIGHT[A.k]+.7+2.6)),legB=add(B.c,scale(flat(B.r),d.RIGHT[B.k]+.7+2.6));
   const across=norm(sub(legB,legA)),along=norm(cross(across,UP)),deckY=Math.max(A.c[1],B.c[1]),top=deckY+82;
   for(const leg of [legA,legB]){
    for(const [y0,y1,hx,hz] of [[WATER_LEVEL-2,deckY-4,3,3.6],[deckY-4,deckY+40,2.5,3.1],[deckY+40,top,2,2.6]])box(geo.pylon,[leg[0],(y0+y1)/2,leg[2]],across,UP,along,hx,(y1-y0)/2,hz);
    box(geo.beacon,[leg[0],top+.5,leg[2]],across,UP,along,.45,.45,.45);
    box(geo.beacon,[leg[0],deckY+40.5,leg[2]],across,UP,along,2.55,.25,3.15);
   }
   const mid=scale(add(legA,legB),.5),span=Math.hypot(...sub(legB,legA))/2;
   for(const [y,h] of [[deckY-5.5,1.6],[deckY+38,1.8],[top-3,2.2]])box(geo.pylon,[mid[0],y,mid[2]],across,UP,along,span,h,1.6);
   for(const [leg,base,dirn] of [[legA,ia,1],[legB,ib,-1]])for(const side of [-1,1])for(let n=0;n<12;n++){
    const k=d.k(Math.round(base+side*dirn*(36+n*17.5)/d.step)),deck=at(d,k,d.RIGHT[k]+.55,.9);
    beam(geo.cable,[leg[0],top-4-n*3.4,leg[2]],deck,.2,.2);
   }
  }}
 }
 // Tunnel portals: a concrete face above the bore and pillars either side
 // (between the Bayshore's two bores, its half of the pillar).
 for(const t of TUNNELS){const d=RD[t.road];if((d.road===GRAND)!==loopOnly)continue;
  for(const [l,face] of [[t.from,-1],[t.to,1]]){
   // A range that only stops at a circuit's start has no portal there.
   if(d.closed&&((l<=.5&&TUNNELS.some(o=>o!==t&&o.road===t.road&&o.to>=d.road.length-.5))||(l>=d.road.length-.5&&TUNNELS.some(o=>o!==t&&o.road===t.road&&o.from<=.5))))continue;
   const i=l/d.step,{f,r,u}=axes(d,i),geo=geoAt(t.road,i),toward=scale(f,face*.6),height=Math.max(7.5,1.5-d.S.y[d.k(Math.round(i))]);
   const slab=(x0,x1,y0,y1)=>box(geo.wall,add(at(d,i,(x0+x1)/2,(y0+y1)/2),toward),r,u,f,(x1-x0)/2,(y1-y0)/2,.6);
   slab(DECK.left,DECK.right,5.8,height);
   slab(d.bay?DECK.left:DECK.left-2,EDGE.left-.02,0,5.8);
   slab(EDGE.right+.02,DECK.right+2,0,height);
  }}
 // Meshes per chunk and material.
 const meshes=[];
 for(const list of chunkOf.values())list.forEach((geo,c)=>{const chunk=new THREE.Group();chunk.name='chunk-'+c;
  for(const [key,g] of Object.entries(geo)){const geometry=g.geometry();if(!geometry)continue;const mesh=new THREE.Mesh(geometry,materials[key]);mesh.name=key;
   mesh.receiveShadow=!/lamp|cable|beacon|window|vend/i.test(key);mesh.castShadow=/barrier|structure|pylon|wall|metal|tiles|hall/.test(key);mesh.matrixAutoUpdate=false;chunk.add(mesh);meshes.push(mesh);}
  chunk.matrixAutoUpdate=false;if(chunk.children.length)group.add(chunk);});
 // The sign faces, one quad each, facing the oncoming traffic.
 const signGroup=new THREE.Group();signGroup.name='signs';
 const quad=new THREE.PlaneGeometry(1,1),M=new THREE.Matrix4();
 for(const s of signs){const m=new THREE.Mesh(quad,s.material);m.scale.set(s.w,s.w*.375,1);
  M.makeBasis(new THREE.Vector3(...s.r),new THREE.Vector3(...s.u),new THREE.Vector3(...neg(s.f)));m.quaternion.setFromRotationMatrix(M);
  m.position.set(s.at[0]-s.f[0]*.4,s.at[1]-s.f[1]*.4,s.at[2]-s.f[2]*.4);m.name='sign';signGroup.add(m);meshes.push(m);}
 group.add(signGroup);
 scene.add(group);
 const sphere=new THREE.Sphere();
 return {group,materials,lamps,meshes,signs:signGroup,
  // Hide chunks beyond the view distance (by their meshes' bounding spheres).
  cull(camera,range){const p=camera.position;
   for(const chunk of group.children){if(chunk===signGroup){for(const m of chunk.children)m.visible=p.distanceTo(m.position)<range;continue;}
    let near=false;for(const m of chunk.children){sphere.copy(m.geometry.boundingSphere);if(p.distanceTo(sphere.center)-sphere.radius<range){near=true;break;}}chunk.visible=near;}},
  // The signs' glow follows the street lamps (0 by day, 1 at night).
  night(level){for(const m of SIGN_CACHE.values())m.emissiveIntensity=.1+.78*level;}};
}

// Where the ground is cut away over the cuttings: between the middles of the
// retaining walls' copings (on the Bayshore, from the median), as
// cross-sections [left x, left z, right x, right z] every `every` samples.
// One list per cutting, from one end to the other.
export function cuttingHoles(every=10){
 const out=[];
 for(const d of RD){
  const inCut=k=>(d.FLAG[k]&SECTION.cutting)>0||((d.FLAG[k]&SECTION.tunnel)>0&&((d.FLAG[d.k(k-1)]|d.FLAG[d.k(k+1)])&SECTION.cutting)>0);
  // On a circuit, start where there is no cutting so none is split in two.
  let s0=0;if(d.closed)while(s0<d.N&&inCut(s0))s0++;
  for(const [i0,i1] of runs(d,s0,s0+(d.closed?d.N:d.N-1)-1,inCut)){
   const list=[];for(let i=i0;i<i1;i+=every)list.push(i);if(list[list.length-1]!==i1)list.push(i1);
   out.push(list.map(i=>{const l=at(d,i,d.bay?DECK.left:DECK.left-.3,0),r=at(d,i,DECK.right+.3,0);return [l[0],l[2],r[0],r[2]];}));
  }
 }
 return out;
}
