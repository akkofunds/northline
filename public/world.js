import * as THREE from 'three';
import {SAMPLES as T,TRACK_LENGTH,EDGE,DECK,TUNNEL,BRIDGE,DOUBLE_DECK,basis,bounds,sOnA,sOnB} from './track.js';
import {LAMPS,MODE,asphaltMaterial,litConcrete,tunnelTiles,uplitConcrete,metalMaterial,glowMaterial} from './night-materials.js';

// The expressway itself, built once from the track samples: deck surface,
// parapets, deck edges and box girders, piers (portal frames where one deck
// passes over the other), the airport tunnel, the cable-stayed bay bridge,
// street lamps and the harbour car park. Geometry is merged per material in
// chunks along the loop so the renderer can cull what is out of view.

const N=T.count,STEP=T.step,STRIDE=2,CHUNK=200,PIER=36;
export const WATER_LEVEL=-1.6;
// The city's ground (streets and lots), a little under the road at grade.
export const GROUND_Y=-.15;
const BAY=Object.freeze({from:4885,to:5775});
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};

// Per-sample section data.
const F=new Float32Array(N*3),R=new Float32Array(N*3),U=new Float32Array(N*3);
const RIGHT=new Float32Array(N),GIRDER=new Float32Array(N),FLAG=new Uint8Array(N);
export const SECTION=Object.freeze({tunnel:1,covered:2,bridge:4,elevated:8,cutting:16,water:32,overDeck:64});
{
 const b={f:[0,0,0],r:[0,0,0],u:[0,0,0]},bd={};
 for(let i=0;i<N;i++){const s=i*STEP;basis(s,b);F.set(b.f,i*3);R.set(b.r,i*3);U.set(b.u,i*3);bounds(s,bd);RIGHT[i]=bd.right;
  const part=T.part[i],u=T.u[i],y=T.y[i],main=part<2;let f=0;
  if(main&&u>=TUNNEL.from&&u<=TUNNEL.to)f|=SECTION.tunnel;
  if(part===0&&T.offsetB(u)<11&&T.stackB(u)>5)f|=SECTION.covered;
  if(part===1&&T.offsetB(u)<16&&T.stackB(u)>7)f|=SECTION.overDeck;
  if(main&&u>=BRIDGE.from&&u<=BRIDGE.to)f|=SECTION.bridge;
  if(main&&u>=BAY.from&&u<=BAY.to)f|=SECTION.water;
  if(y>.6)f|=SECTION.elevated;
  // A cutting wherever the deck runs below the ground (outside the tunnel).
  if(y<-.1&&!(f&SECTION.tunnel))f|=SECTION.cutting;
  FLAG[i]=f;
  GIRDER[i]=f&SECTION.overDeck?1.6:y<3.5?1:f&SECTION.bridge?3.4:2.6;}
 // Ease girder depth changes over 60 m.
 const g=Float32Array.from(GIRDER);for(let i=0;i<N;i++){let sum=0;for(let k=-15;k<=15;k++)sum+=g[(i+k+N)%N];GIRDER[i]=sum/31;}
}
export const sectionAt=s=>FLAG[Math.round(((s%TRACK_LENGTH)+TRACK_LENGTH)%TRACK_LENGTH/STEP)%N];
// The cuttings, up to the portal plane (the first tunnel sample beside one).
const inCutting=k=>(FLAG[k]&SECTION.cutting)>0||((FLAG[k]&SECTION.tunnel)>0&&((FLAG[(k-1+N)%N]|FLAG[(k+1)%N])&SECTION.cutting)>0);
// Where the ground is cut away over the cuttings: between the middles of the
// retaining walls' copings, as cross-sections [left x, left z, right x,
// right z] every `every` samples (12 m: the chords stay within 6 cm of the
// curve). One list per cutting, from its shallow end to its deep end.
export function cuttingHoles(every=6){
 const out=[];
 for(const [i0,i1] of runs(0,N-1,inCutting)){
  const list=[];for(let i=i0;i<i1;i+=every)list.push(i);if(list[list.length-1]!==i1)list.push(i1);
  out.push(list.map(i=>{const l=at(i,DECK.left-.3,0),r=at(i,DECK.right+.3,0);return [l[0],l[2],r[0],r[2]];}));
 }
 return out;
}
const groundBelow=i=>FLAG[i]&SECTION.water?WATER_LEVEL-.4:0;

// Geometry accumulator for one material in one chunk. Lit geometry carries
// road coordinates for the street-lighting shader.
class Geo{
 constructor(lit){this.lit=lit;this.pos=[];this.nor=[];this.idx=[];if(lit){this.road=[];this.fwd=[];this.right=[];}}
 vertex(p,n,i,x,up,mode){
  const k=((i%N)+N)%N;this.pos.push(p[0],p[1],p[2]);this.nor.push(n[0],n[1],n[2]);
  if(this.lit){this.road.push(x,i*STEP,up,mode);this.fwd.push(F[k*3],F[k*3+1],F[k*3+2]);this.right.push(R[k*3],R[k*3+1],R[k*3+2]);}
  return this.pos.length/3-1;
 }
 quad(a,b,c,d){this.idx.push(a,b,c,b,d,c);}
 geometry(){
  if(!this.idx.length)return null;const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(this.pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.nor,3));
  if(this.lit){g.setAttribute('aRoad',new THREE.Float32BufferAttribute(this.road,4));g.setAttribute('aFwd',new THREE.Float32BufferAttribute(this.fwd,3));g.setAttribute('aRight',new THREE.Float32BufferAttribute(this.right,3));}
  g.setIndex(this.pos.length/3>65535?new THREE.Uint32BufferAttribute(this.idx,1):new THREE.Uint16BufferAttribute(this.idx,1));g.computeBoundingSphere();return g;
 }
}
// A world point on the deck frame of sample i: lateral x, height up.
function at(i,x,up,out=[0,0,0]){const k=((i%N)+N)%N,j=k*3;out[0]=T.x[k]+R[j]*x+U[j]*up;out[1]=T.y[k]+R[j+1]*x+U[j+1]*up;out[2]=T.z[k]+R[j+2]*x+U[j+2]*up;return out;}
function dir(i,x,up){const k=((i%N)+N)%N,j=k*3;const v=[R[j]*x+U[j]*up,R[j+1]*x+U[j+1]*up,R[j+2]*x+U[j+2]*up],l=Math.hypot(...v)||1;return [v[0]/l,v[1]/l,v[2]/l];}
// Sweep a cross-section (points [x, up], clockwise around the solid so the
// outward normal is (-dy, dx)) from sample i0 to i1.
function sweep(geo,i0,i1,profile,mode=()=>MODE.none){
 let prev=null;const list=[];for(let i=i0;i<i1;i+=STRIDE)list.push(i);list.push(i1);
 for(const i of list){
  const pts=profile(i),m=mode(i),row=[];
  for(let j=0;j<pts.length-1;j++){const [x0,y0]=pts[j],[x1,y1]=pts[j+1],n=dir(i,-(y1-y0),x1-x0);
   row.push(geo.vertex(at(i,x0,y0),n,i,x0,y0,m),geo.vertex(at(i,x1,y1),n,i,x1,y1,m));}
  if(prev)for(let j=0;j<row.length;j+=2)geo.quad(prev[j],prev[j+1],row[j],row[j+1]);
  prev=row;
 }
}
// Runs of samples in [a, b] where the test holds.
function runs(a,b,test){const out=[];let start=-1;for(let i=a;i<=b;i++){const ok=test(((i%N)+N)%N);if(ok&&start<0)start=i;if((!ok||i===b)&&start>=0){const end=ok?i:i-1;if(end>start)out.push([start,end]);start=-1;}}return out;}
// An oriented box: centre c, unit axes ax/ay/az with half sizes.
function box(geo,c,ax,ay,az,hx,hy,hz,i=0){
 const faces=[[ax,ay,az,hx,hy,hz],[ax.map(v=>-v),ay,az.map(v=>-v),hx,hy,hz],[az,ay,ax.map(v=>-v),hz,hy,hx],[az.map(v=>-v),ay,ax,hz,hy,hx],[ay,az,ax,hy,hz,hx],[ay.map(v=>-v),az,ax.map(v=>-v),hy,hz,hx]];
 for(const [n,u,v,hn,hu,hv] of faces){const corner=(su,sv)=>[c[0]+n[0]*hn+u[0]*hu*su+v[0]*hv*sv,c[1]+n[1]*hn+u[1]*hu*su+v[1]*hv*sv,c[2]+n[2]*hn+u[2]*hu*su+v[2]*hv*sv];
  const a=geo.vertex(corner(-1,-1),n,i,0,0,0),b=geo.vertex(corner(1,-1),n,i,0,0,0),cc=geo.vertex(corner(-1,1),n,i,0,0,0),d=geo.vertex(corner(1,1),n,i,0,0,0);
  geo.idx.push(a,cc,b,b,cc,d);}
}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],scale=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const norm=a=>{const l=Math.hypot(...a)||1;return [a[0]/l,a[1]/l,a[2]/l];},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// A thin beam from p to q (cables, arms, struts).
function beam(geo,p,q,w,h=w,i=0){const d=sub(q,p),len=Math.hypot(...d),az=scale(d,1/len);let ax=norm(cross([0,1,0],az));if(!isFinite(ax[0])||Math.hypot(...cross([0,1,0],az))<1e-3)ax=[1,0,0];const ay=cross(az,ax);box(geo,scale(add(p,q),.5),ax,ay,az,w/2,h/2,len/2,i);}
const frameAt=i=>{const k=((i%N)+N)%N;return {c:[T.x[k],T.y[k],T.z[k]],f:[F[k*3],F[k*3+1],F[k*3+2]],r:[R[k*3],R[k*3+1],R[k*3+2]],u:[U[k*3],U[k*3+1],U[k*3+2]],k};};
const sampleOf=s=>Math.round(((s%TRACK_LENGTH)+TRACK_LENGTH)%TRACK_LENGTH/STEP)%N;

// Profiles.
const LEFT_BARRIER=[[DECK.left,0],[DECK.left,1.07],[-7.3,1.07],[-7.05,.33],[EDGE.left,.075],[EDGE.left,0]];
const rightBarrier=i=>{const r=RIGHT[((i%N)+N)%N];return [[r,0],[r,.075],[r+.15,.33],[r+.4,1.07],[r+.7,1.07],[r+.7,0]];};
const deckUnder=i=>{const k=((i%N)+N)%N,rd=RIGHT[k]+.7,g=Math.max(1.02,GIRDER[k]);return [[rd,0],[rd,-1],[3.6,-1],[2.6,-g],[-2.6,-g],[-3.6,-1],[DECK.left,-1],[DECK.left,0]];};

export function buildWorld(scene){
 const materials={road:asphaltMaterial(),barrier:litConcrete('#9a978f','barrier'),wall:litConcrete('#8c8a84','wall'),tiles:tunnelTiles(),
  structure:uplitConcrete('#86837c'),pylon:uplitConcrete('#b6b2a8'),metal:metalMaterial(),lamp:glowMaterial('#fff2dc',6),tunnelLamp:glowMaterial('#eef6ff',5),
  cable:glowMaterial('#c9dcff',.55),beacon:glowMaterial('#ff2a1c',9),parkLamp:glowMaterial('#ffc58a',6)};
 const group=new THREE.Group();group.name='expressway';
 const lamps=[];// world positions of lamp heads (street, car park) for the light pool
 const chunks=[];
 const chunkCount=Math.ceil(N/CHUNK);
 for(let c=0;c<chunkCount;c++){
  const a=c*CHUNK,b=Math.min(N,(c+1)*CHUNK);
  const geo={road:new Geo(true),barrier:new Geo(true),wall:new Geo(true),tiles:new Geo(true),structure:new Geo(false),pylon:new Geo(false),metal:new Geo(false),lamp:new Geo(false),tunnelLamp:new Geo(false),cable:new Geo(false),beacon:new Geo(false),parkLamp:new Geo(false)};
  const roadMode=i=>FLAG[i]&(SECTION.tunnel|SECTION.covered)?MODE.covered:MODE.open;
  // Deck surface and the car park pad.
  sweep(geo.road,a,b,()=>[[EDGE.left,0],[EDGE.right,0]],i=>roadMode(((i%N)+N)%N));
  for(const [i0,i1] of runs(a,b,k=>RIGHT[k]>EDGE.right+.02||RIGHT[(k+1)%N]>EDGE.right+.02||RIGHT[(k-1+N)%N]>EDGE.right+.02))
   sweep(geo.road,i0,i1,i=>[[EDGE.right,0],[Math.max(EDGE.right+.01,RIGHT[((i%N)+N)%N]),0]],()=>MODE.parking);
  // Parapets.
  sweep(geo.barrier,a,b,()=>LEFT_BARRIER,i=>roadMode(((i%N)+N)%N));
  sweep(geo.barrier,a,b,rightBarrier,i=>{const k=((i%N)+N)%N;return RIGHT[k]>EDGE.right+.5?MODE.parking:roadMode(k);});
  // Deck edges, soffit and box girder where the road is off the ground.
  for(const [i0,i1] of runs(a,b,k=>FLAG[k]&SECTION.elevated&&!(FLAG[k]&SECTION.tunnel)))sweep(geo.structure,i0,i1,deckUnder);
  // Airport tunnel: tiled tube with ceiling lights.
  for(const [i0,i1] of runs(a,b,k=>FLAG[k]&SECTION.tunnel)){
   sweep(geo.tiles,i0,i1,()=>[[DECK.right,1.07],[DECK.right,5.8],[DECK.left,5.8],[DECK.left,1.07]],()=>MODE.covered);
   for(let i=i0;i<i1;i+=3){const p=at(i,.8,5.72),{f,r,u}=frameAt(i);box(geo.tunnelLamp,p,r,u,f,.22,.05,1.1,i);}
  }
  // Retaining walls through the cuttings either side of the tunnel: from
  // under the ground to a coping above it, closed at the shallow ends. The
  // ground is cut away between them (see cuttingHoles).
  for(const [i0,i1] of runs(a,b,inCutting)){
   const y=i=>T.y[((i%N)+N)%N],top=i=>Math.max(1.6,.9-y(i)),base=i=>GROUND_Y-.4-y(i);
   sweep(geo.wall,i0,i1,i=>[[DECK.left-.6,base(i)],[DECK.left-.6,top(i)],[DECK.left,top(i)],[DECK.left,1.07]],()=>MODE.open);
   sweep(geo.wall,i0,i1,i=>[[DECK.right,1.07],[DECK.right,top(i)],[DECK.right+.6,top(i)],[DECK.right+.6,base(i)]],()=>MODE.open);
   for(const i of [i0,i1]){const k=((i%N)+N)%N,next=i===i0?(k-1+N)%N:(k+1)%N;if(FLAG[next]&(SECTION.cutting|SECTION.tunnel))continue;
    const {f,r,u}=frameAt(i),h=(top(i)-base(i))/2,mid=(top(i)+base(i))/2;
    for(const x of [DECK.left-.3,DECK.right+.3])box(geo.wall,at(i,x,mid),r,u,f,.3,h,.05,i);}
  }
  // Covered deck under the stacked carriageway: ceiling strips on its soffit.
  for(const [i0,i1] of runs(a,b,k=>FLAG[k]&SECTION.covered))for(let i=i0;i<i1;i+=3){const {f,r,u}=frameAt(i);box(geo.tunnelLamp,at(i,.8,6.15),r,u,f,.22,.05,1.1,i);}
  // Street lamps on the median parapet.
  const first=Math.ceil(a*STEP/LAMPS.spacing),last=Math.floor((b*STEP-1e-6)/LAMPS.spacing);
  for(let n=first;n<=last;n++){
   const s=n*LAMPS.spacing,i=sampleOf(s);if(FLAG[i]&(SECTION.tunnel|SECTION.covered))continue;
   const {f,r,u}=frameAt(i),base=at(i,LAMPS.pole,1.07),top=at(i,LAMPS.pole,LAMPS.height+.55),head=at(i,LAMPS.x,LAMPS.height+.1);
   box(geo.metal,scale(add(base,top),.5),r,u,f,.13,(LAMPS.height-.52)/2,.13,i);
   beam(geo.metal,top,at(i,LAMPS.x-.2,LAMPS.height+.42),.12,.12,i);
   box(geo.metal,at(i,LAMPS.x,LAMPS.height+.28),r,u,f,.62,.1,.24,i);
   box(geo.lamp,at(i,LAMPS.x,LAMPS.height+.16),r,u,f,.5,.03,.17,i);
   lamps.push({x:head[0],y:head[1],z:head[2],s,kind:'street'});
  }
  // Car park lamps: tall poles with two heads along each row.
  {const p0=Math.ceil(a*STEP/LAMPS.parkSpacing),p1=Math.floor((b*STEP-1e-6)/LAMPS.parkSpacing);
   for(let n=p0;n<=p1;n++){const s=n*LAMPS.parkSpacing,i=sampleOf(s);for(const x of LAMPS.parkRows){if(RIGHT[i]<x+4)continue;const {f,r,u}=frameAt(i);
    box(geo.metal,at(i,x,LAMPS.parkHeight/2),r,u,f,.16,LAMPS.parkHeight/2,.16,i);box(geo.metal,at(i,x,LAMPS.parkHeight+.15),r,u,f,1.5,.12,.3,i);
    for(const side of [-1.1,1.1]){box(geo.parkLamp,at(i,x+side,LAMPS.parkHeight+.02),r,u,f,.38,.03,.2,i);const h=at(i,x,LAMPS.parkHeight);lamps.push({x:h[0],y:h[1],z:h[2],s,kind:'park'});}}}}
  // Piers every 36 m under the elevated deck; portal frames under the
  // stacked carriageway so its columns straddle the deck below.
  const q0=Math.ceil(a*STEP/PIER),q1=Math.floor((b*STEP-1e-6)/PIER);
  for(let n=q0;n<=q1;n++){
   const s=n*PIER,i=sampleOf(s),flag=FLAG[i],part=T.part[i],u=T.u[i];
   if(!(flag&SECTION.elevated)||flag&SECTION.tunnel||T.y[i]<3)continue;
   if(flag&SECTION.bridge&&u>BRIDGE.pylons[0]-30&&u<BRIDGE.pylons[1]+30)continue;
   if(flag&SECTION.bridge&&BRIDGE.pylons.some(p=>Math.abs(u-p)<40))continue;
   const {c,f,r,u:up}=frameAt(i),ground=groundBelow(i),soffit=c[1]-Math.max(1.02,GIRDER[i])-.05,flatR=norm([r[0],0,r[2]]),flatF=norm([f[0],0,f[2]]);
   if(flag&SECTION.overDeck){
    // Where the lower deck sits relative to this one (lateral offset).
    const other=part===1?sOnA(u):sOnB(u),j=sampleOf(other),d=(T.x[j]-c[0])*flatR[0]+(T.z[j]-c[2])*flatR[2];
    const left=d-9.9,right=d+9.9;
    for(const x of [Math.min(left,-10.2)-1.3,Math.max(right,10.2)+1.3]){const p=[c[0]+flatR[0]*x,0,c[2]+flatR[2]*x],h=soffit-1.4-ground;p[1]=ground+h/2;box(geo.structure,p,flatR,[0,1,0],flatF,1.1,h/2,1.3,i);}
    const mid=(Math.min(left,-10.2)-1.3+Math.max(right,10.2)+1.3)/2,span=Math.max(right,10.2)-Math.min(left,-10.2)+5.2;
    box(geo.structure,[c[0]+flatR[0]*mid,soffit-.75,c[2]+flatR[2]*mid],flatR,[0,1,0],flatF,span/2,.75,1.5,i);
    continue;
   }
   const h=soffit-1.5-ground;if(h<1)continue;
   box(geo.structure,[c[0],ground+h/2,c[2]],flatR,[0,1,0],flatF,1.15,h/2,1.5,i);
   box(geo.structure,[c[0],soffit-.75,c[2]],flatR,[0,1,0],flatF,4.6,.75,1.35,i);
  }
  chunks.push(geo);
 }
 // Bay bridge pylons and stay cables (A and B share each H-frame).
 for(const u of BRIDGE.pylons){
  const ia=sampleOf(sOnA(u)),ib=sampleOf(sOnB(u)),A=frameAt(ia),B=frameAt(ib),geo=chunks[Math.floor(ia/CHUNK)];
  const legA=add(A.c,scale(norm([A.r[0],0,A.r[2]]),RIGHT[ia]+.7+2.6)),legB=add(B.c,scale(norm([B.r[0],0,B.r[2]]),RIGHT[ib]+.7+2.6));
  const across=norm(sub(legB,legA)),along=norm(cross(across,[0,1,0])),deckY=Math.max(A.c[1],B.c[1]),top=deckY+82;
  for(const leg of [legA,legB]){
   // Tapered leg in three stacked blocks, beacon on top.
   const blocks=[[WATER_LEVEL-2,deckY-4,3,3.6],[deckY-4,deckY+40,2.5,3.1],[deckY+40,top,2,2.6]];
   for(const [y0,y1,hx,hz] of blocks)box(geo.pylon,[leg[0],(y0+y1)/2,leg[2]],across,[0,1,0],along,hx,(y1-y0)/2,hz,ia);
   box(geo.beacon,[leg[0],top+.5,leg[2]],across,[0,1,0],along,.45,.45,.45,ia);
   box(geo.beacon,[leg[0],deckY+40.5,leg[2]],across,[0,1,0],along,2.55,.25,3.15,ia);
  }
  // Cross beams under the decks, at mid height and at the top.
  const mid=scale(add(legA,legB),.5),span=Math.hypot(...sub(legB,legA))/2;
  for(const [y,h] of [[deckY-5.5,1.6],[deckY+38,1.8],[top-3,2.2]])box(geo.pylon,[mid[0],y,mid[2]],across,[0,1,0],along,span,h,1.6,ia);
  // Fans of stays to the outer deck edge either side of each pylon.
  for(const [leg,part,base] of [[legA,0,ia],[legB,1,ib]])for(const side of [-1,1])for(let j=0;j<12;j++){
   const sAnchor=base*STEP+side*(part===0?1:-1)*(36+j*17.5),k=sampleOf(sAnchor),deck=at(k,RIGHT[k]+.55,.9);
   const anchor=[leg[0],top-4-j*3.4,leg[2]];beam(geo.cable,anchor,deck,.2,.2,k);
  }
 }
 // Tunnel portals: a concrete face with the bore opening at each end.
 for(const u of [TUNNEL.from,TUNNEL.to])for(const sOf of [sOnA,sOnB]){
  const i=sampleOf(sOf(u)),{f,r,u:up}=frameAt(i),geo=chunks[Math.floor(i/CHUNK)],face=(u===TUNNEL.from)===(sOf===sOnA)?-1:1;
  const c=at(i,.75,0),toward=scale(f,face*.6),height=Math.max(7.5,1.5-T.y[i]);
  box(geo.wall,add(add(c,toward),scale(up,5.8+(height-5.8)/2)),r,up,f,10.6,(height-5.8)/2,.6,i);
  for(const x of [-9.6,11.1])box(geo.wall,add(add(at(i,x,0),toward),scale(up,height/2)),r,up,f,1.5,height/2,.6,i);
 }
 // Meshes per chunk and material.
 const meshes=[];
 chunks.forEach((geo,c)=>{const chunk=new THREE.Group();chunk.name='chunk-'+c;
  for(const [key,g] of Object.entries(geo)){const geometry=g.geometry();if(!geometry)continue;const mesh=new THREE.Mesh(geometry,materials[key]);mesh.name=key;
   mesh.receiveShadow=!/lamp|cable|beacon/i.test(key);mesh.castShadow=/barrier|structure|pylon|wall|metal|tiles/.test(key);mesh.matrixAutoUpdate=false;chunk.add(mesh);meshes.push(mesh);}
  chunk.matrixAutoUpdate=false;group.add(chunk);});
 scene.add(group);
 return {group,materials,lamps,meshes,
  // Hide chunks beyond the view distance (each chunk's bounding spheres).
  cull(camera,range){const p=camera.position;for(const chunk of group.children){let near=false;for(const m of chunk.children){const sph=m.geometry.boundingSphere;if(p.distanceTo(sph.center)-sph.radius<range){near=true;break;}}chunk.visible=near;}}};
}
