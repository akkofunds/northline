// Geometry for the Northline freeway: detailed 180 m road sections, a light
// full-loop LOD ring, landmarks (bridges, tunnel portals) and light points.
// Section and ring meshes carry two groups: 0 = trim-sheet atlas surfaces,
// 1 = ground surfaces (verges, slip roads, court) that share the terrain's
// tiling detail texture so they blend into the landscape.
import {wrapDistance,hasServiceRoad,serviceCenter,serviceRight,roadPoint,LOOP_LENGTH} from './route.js';
import {crossingLayout} from './road-layout.js';
import {BAND,bandV,WHITE_UV,slotUV,FACADE_SLOT,NEON_SLOT} from './atlas-layout.js';
import * as L from './freeway-layout.js';
import {MeshData,toGeometry,frame,PX,PZ,rows,sweep,ribbon,box,face,cap} from './freeway-mesh.js';

export const TINT=Object.freeze({
 none:[255,255,255,0],shoulder:[226,224,220,0],yellow:[240,184,64,0],concrete:[236,233,226,0],barrier:[224,222,216,0],
 pole:[196,202,206,0],head:[92,96,100,0],lens:[255,226,178,255],led:[222,238,255,235],sign:[255,255,255,30],back:[150,156,160,0],
 tile:[255,255,255,40],upper:[150,150,146,22],ceiling:[84,86,90,18],glass:[255,255,255,140],neon:[255,255,255,255],deck:[232,230,224,0],
 asphalt:[98,100,104,0],grass:[124,140,74,0],verge:[116,134,70,0],gravel:[166,158,142,0],ditch:[96,110,62,0],rock:[146,136,124,0],earth:[136,124,96,0],curb:[214,212,206,0]
});
const V=(band)=>q=>bandV(band,q.t);
const flat=(band,t)=>()=>[0,bandV(band,t)];
const whiteUV=()=>[WHITE_UV[0],WHITE_UV[1]];
const groundUV=(q,f)=>[f.s/8,q.x/8];
const uBaseOf=s0=>Math.floor(s0/16)*16;
const atlasUV=(band,uBase)=>(q,f)=>[(f.s-uBase)/band.period,bandV(band,q.t)];
const boxUV=(band,t0=.2,t1=.8)=>(key,w,h,d)=>{const along=key==='+y'||key==='-y'?Math.max(w,d):Math.max(w,d,h);return [0,bandV(band,t0),along/band.period,bandV(band,t1)];};
const interval=(fr,pred)=>{const out=[];let cur=null;for(let i=0;i+1<fr.length;i++){if(pred((fr[i].s+fr[i+1].s)/2,i)){if(!cur){cur=[fr[i]];out.push(cur);}cur.push(fr[i+1]);}else cur=null;}return out;};
const inTunnel=s=>L.tunnelAt(s)!==null;

// ---------------------------------------------------------------- road deck
const W=.07;
const spanCache=new Map();
function mainSpans(dash,closed,simple){
 const key=dash+'|'+closed+'|'+simple;if(spanCache.has(key))return spanCache.get(key);
 const S=[],lane=(x0,x1,left)=>S.push({x0,x1,band:BAND.lane,t0:(x0-left)/L.LANE_WIDTH,t1:(x1-left)/L.LANE_WIDTH,tint:TINT.none}),
  sh=(x0,x1,t0,t1,tint=TINT.shoulder)=>S.push({x0,x1,band:BAND.lane,t0,t1,tint}),pt=(x0,x1,tint=TINT.none)=>S.push({x0,x1,band:BAND.paint,t0:0,t1:1,tint});
 // Three lanes between a left (yellow) and a right (white) solid edge line;
 // lane lines are 3 m dashes. Shoulders run out to the barriers.
 const lanes=(a,b)=>{if(simple){sh(a+W,b-W,.37,.63,TINT.none);return;}for(let k=0;k<L.LANES;k++){const x0=a+k*L.LANE_WIDTH,x1=x0+L.LANE_WIDTH;lane(k===0||dash?x0+W:x0,k===L.LANES-1||dash?x1-W:x1,x0);if(k<L.LANES-1&&dash)pt(x1-W,x1+W);}};
 const [oa,ob]=L.ONCOMING_EDGES,[ra,rb]=L.OUR_EDGES;
 sh(L.ROAD_LEFT,oa-W,.33,.67);pt(oa-W,oa+W);lanes(oa,ob);pt(ob-W,ob+W,TINT.yellow);sh(ob+W,L.MEDIAN_X-.35,.33,.67);
 sh(L.MEDIAN_X+.35,ra-W,.33,.67);pt(ra-W,ra+W,TINT.yellow);lanes(ra,rb);
 if(closed){pt(rb-W,rb+W);sh(rb+W,L.ROAD_RIGHT,.33,.67);}
 // Merge and diverge zones: a dashed edge line and an auxiliary lane out to the slip road.
 else{if(dash&&!simple)pt(rb-W,rb+W);lane(dash&&!simple?rb+W:rb-W,8,rb);}
 spanCache.set(key,S);return S;
}
function quadStrip(m,f0,f1,x0,x1,y,band,t0,t1,tint,uBase){
 const u0=(f0.s-uBase)/band.period,u1=(f1.s-uBase)/band.period,v0=bandV(band,t0),v1=bandV(band,t1);
 const a=m.vertex(PX(f0,x0),y,PZ(f0,x0),0,1,0,u0,v0,tint),b=m.vertex(PX(f0,x1),y,PZ(f0,x1),0,1,0,u0,v1,tint),c=m.vertex(PX(f1,x1),y,PZ(f1,x1),0,1,0,u1,v1,tint),d=m.vertex(PX(f1,x0),y,PZ(f1,x0),0,1,0,u1,v0,tint);m.quad(a,b,c,d);
}
const lit=new Map(),litTint=t=>{if(!lit.has(t))lit.set(t,[t[0],t[1],t[2],26]);return lit.get(t);};
function roadSurface(m,fr,uBase,simple=false){
 for(let i=0;i+1<fr.length;i++){
  const f0=fr[i],f1=fr[i+1],sm=(f0.s+f1.s)/2,dash=!simple&&(((Math.round(f0.s)%L.DASH)+L.DASH)%L.DASH)<L.DASH_PAINT,closed=L.rightRailClosed(sm),tunnel=inTunnel(sm);
  // inside tunnels the deck is lit by the LED lines (self illumination)
  for(const p of mainSpans(dash,closed,simple))quadStrip(m,f0,f1,p.x0,p.x1,0,p.band,p.t0,p.t1,tunnel?litTint(p.tint):p.tint,uBase);
 }
}

// ---------------------------------------------------------------- ground band
function vergeTint(j,q,f,slope){return slope>.75?TINT.rock:slope>.32?TINT.earth:TINT.verge;}
function leftVerge(f){const e=L.bandEdge('left',f.s),r=L.ROAD_LEFT;return [{x:e.x,y:e.y,X:e.X,Z:e.Z},{x:r-5.6,y:-.62},{x:r-3.1,y:-.85,tint:TINT.ditch},{x:r-.6,y:-.05,tint:TINT.gravel},{x:r,y:0,tint:TINT.gravel}];}
function rightVerge(f){const p=L.pavedRight(f.s),e=L.bandEdge('right',f.s);return [{x:p,y:0,tint:TINT.gravel},{x:p+.6,y:-.05,tint:TINT.gravel},{x:p+3.1,y:-.85,tint:TINT.ditch},{x:p+5.6,y:-.62},{x:e.x,y:e.y,X:e.X,Z:e.Z}];}
function serviceProfile(f){const s=f.s,c=serviceCenter(s),closed=L.rightRailClosed(s),left=closed?c-3.2:8,right=L.pavedRight(s);return [{x:left,y:0},{x:Math.max(left,right),y:0}];}
function goreProfile(f){const c=serviceCenter(f.s),a=L.ROAD_RIGHT,b=Math.max(a,c-3.2),m0=Math.min(b,a+.5),m1=Math.max(m0,b-.5);return [{x:a,y:0,tint:TINT.gravel},{x:m0,y:-.04,tint:TINT.gravel},{x:m1,y:-.04},{x:b,y:0,tint:TINT.gravel}];}
function groundBand(g,fr,simple=false){
 for(let i=0;i+1<fr.length;i++){
  const f0=fr[i],f1=fr[i+1],sm=(f0.s+f1.s)/2;
  if(inTunnel(sm))continue;
  const left0=leftVerge(f0),left1=leftVerge(f1),right0=rightVerge(f0),right1=rightVerge(f1);
  if(simple){for(const p of [left0,left1])p.splice(1,1);for(const p of [right0,right1])p.splice(3,1);}
  ribbon(g,f0,f1,left0,left1,{uv:groundUV,tint:vergeTint});
  ribbon(g,f0,f1,right0,right1,{uv:groundUV,tint:vergeTint});
  if(hasServiceRoad(sm)){
   ribbon(g,f0,f1,serviceProfile(f0),serviceProfile(f1),{uv:groundUV,tint:TINT.asphalt});
   if(L.rightRailClosed(sm))ribbon(g,f0,f1,goreProfile(f0),goreProfile(f1),{uv:groundUV,tint:TINT.grass});
  }
 }
}

// ---------------------------------------------------------------- barriers
const JERSEY=[[-.35,0],[-.35,.08],[-.18,.33],[-.1,.82],[.1,.82],[.18,.33],[.35,.08],[.35,0]];
const JERSEY_LOW=[[-.35,0],[-.14,.82],[.14,.82],[.35,0]];
const WBEAM=[[-.05,.55],[-.05,.86],[.02,.86],[.075,.8],[.075,.74],[.035,.705],[.075,.67],[.075,.61],[.02,.55],[-.05,.55]];
const WBEAM_LOW=[[-.05,.55],[-.05,.86],[.06,.86],[.06,.55]];
function railProfile(xAt,dir,low){const base=low?WBEAM_LOW:WBEAM,p=dir>0?base:base.map(([x,y])=>[-x,y]).reverse();return f=>{const x=xAt(f.s);return p.map(([dx,y])=>({x:x+dx,y}));};}
function medianBarrier(m,fr,uBase,low=false){
 const prof=low?JERSEY_LOW:JERSEY;
 for(const run of interval(fr,s=>!inTunnel(s)))sweep(m,run,()=>prof.map(([x,y])=>({x:L.MEDIAN_X+x,y})),{uv:atlasUV(BAND.concrete,uBase),tint:TINT.barrier});
}
function rail(m,fr,uBase,xAt,dir,pred,low=false,sectionStart=-Infinity,sectionEnd=Infinity){
 const profile=railProfile(xAt,dir,low);
 for(const run of interval(fr,s=>!inTunnel(s)&&pred(s))){
  sweep(m,run,profile,{uv:atlasUV(BAND.steel,uBase),tint:TINT.none});
  const a=run[0],b=run.at(-1),capUV=[.3,bandV(BAND.steel,.5)];
  if(a.s>sectionStart+.01)cap(m,a,profile(a),-1,TINT.none,capUV);
  if(b.s<sectionEnd-.01)cap(m,b,profile(b),1,TINT.none,capUV);
  if(low)continue;
  for(let s=Math.ceil(a.s/4)*4;s<b.s;s+=4){const x=xAt(s)-dir*.12;box(m,s-.06,s+.06,x-.075,x+.075,0,.8,TINT.back,boxUV(BAND.steel),'-x+x-s+s+y');}
 }
}
const serviceRailX=s=>{const r=serviceRight(s);return r+.2*Math.min(1,Math.max(0,(r-9)/3));};
function railsAndBarrier(m,fr,uBase,low=false){
 const s0=fr[0].s,s1=fr.at(-1).s;
 medianBarrier(m,fr,uBase,low);
 rail(m,fr,uBase,()=>L.RAIL_LEFT,1,()=>true,low,s0,s1);
 rail(m,fr,uBase,()=>L.RAIL_RIGHT,-1,s=>L.rightRailClosed(s),low,s0,s1);
 // Slip road: outer rail (kerb along the meet court) and inner rail where it is separated.
 rail(m,fr,uBase,serviceRailX,-1,s=>hasServiceRoad(s)&&serviceRight(s)<61.5,low,s0,s1);
 rail(m,fr,uBase,s=>serviceCenter(s)-3.2,1,s=>hasServiceRoad(s)&&L.rightRailClosed(s),low,s0,s1);
 for(const run of interval(fr,s=>hasServiceRoad(s)&&serviceRight(s)>=61.5))sweep(m,run,f=>{const x=serviceRight(f.s)+.05;return [{x,y:0},{x,y:.16},{x:x+.32,y:.16}];},{uv:atlasUV(BAND.concrete,uBase),tint:TINT.curb});
}

// ---------------------------------------------------------------- lamps
function lamp(m,s,halos){
 const x=L.MEDIAN_X,steel=boxUV(BAND.steel,.4,.6);
 box(m,s-.12,s+.12,x-.12,x+.12,.82,11.55,TINT.pole,steel,'-x+x-s+s+y');
 for(const side of [-1,1]){
  const hx=x+side*L.LAMP_ARM;box(m,s-.06,s+.06,Math.min(x,hx),Math.max(x,hx),11.2,11.32,TINT.pole,steel,'-x+x-s+s+y-y');
  box(m,s-.2,s+.2,hx-.5,hx+.5,11.02,11.24,TINT.head,steel,'-x+x-s+s+y');
  box(m,s-.17,s+.17,hx-.44,hx+.44,10.99,11.02,TINT.lens,()=>whiteUV().concat(whiteUV()),'-y');
  halos.push({s,x:hx,y:10.9,size:1});
 }
}
function mast(m,s,x,halos){
 const steel=boxUV(BAND.steel,.4,.6);box(m,s-.2,s+.2,x-.2,x+.2,0,15.8,TINT.pole,steel,'-x+x-s+s+y');box(m,s-1.4,s+1.4,x-.9,x+.9,15.8,16.1,TINT.head,steel,'-x+x-s+s+y');
 for(const [ds,dx] of [[-1,-.5],[1,-.5],[0,.6]]){box(m,s+ds-.3,s+ds+.3,x+dx-.3,x+dx+.3,15.76,15.8,TINT.lens,()=>whiteUV().concat(whiteUV()),'-y');halos.push({s:s+ds,x:x+dx,y:15.6,size:1.5});}
}

// ---------------------------------------------------------------- gantries
const signUV=slot=>()=>{const [u0,v0]=slotUV(slot,0,0),[u1,v1]=slotUV(slot,1,1);return [u0,v0,u1,v1];};
export function gantry(m,g,low=false){
 const s=g.s,xr=hasServiceRoad(s)?serviceRight(s)+1.4:L.RAIL_RIGHT+1.7,xl=L.MEDIAN_X,steel=boxUV(BAND.steel,.3,.7),grey=boxUV(BAND.concrete,.4,.6);
 for(const x of [xl,xr])box(m,s-.3,s+.3,x-.3,x+.3,0,7.8,TINT.pole,steel,'-x+x-s+s+y');
 box(m,s-.35,s+.35,xl-.3,xr+.3,7.12,7.8,TINT.pole,steel,'-x+x-s+s+y-y');
 if(!low){box(m,s-.18,s+.18,xl,xr,5.05,5.22,TINT.pole,steel,'-s+s+y-y');for(let x=xl+3;x<xr-1;x+=3.2)box(m,s-.06,s+.06,x-.05,x+.05,5.22,7.12,TINT.pole,steel,'-x+x-s+s');}
 for(const sign of g.signs){
  const cx=sign.service?serviceCenter(s):sign.x,w=sign.w,h=w/4,top=7.62,x0=cx-w/2,x1=cx+w/2;
  box(m,s-.52,s-.4,x0,x1,top-h,top,TINT.sign,signUV(sign.slot),'-s');
  box(m,s-.52,s-.4,x0,x1,top-h,top,TINT.back,grey,low?'+s':'-x+x+s+y-y');
 }
}
function meetSign(m){const g=L.MEET_SIGN,s=g.s,h=g.w/4,grey=boxUV(BAND.concrete,.4,.6),steel=boxUV(BAND.steel,.3,.7);for(const dx of [-g.w/2+.8,g.w/2-.8])box(m,s-.12,s+.12,g.x+dx-.12,g.x+dx+.12,0,4.8,TINT.pole,steel,'-x+x-s+s');box(m,s-.32,s-.2,g.x-g.w/2,g.x+g.w/2,4.6,4.6+h,TINT.sign,signUV(g.slot),'-s');box(m,s-.32,s-.2,g.x-g.w/2,g.x+g.w/2,4.6,4.6+h,TINT.back,grey,'-x+x+s+y-y');}

// ---------------------------------------------------------------- tunnels
const scaleTint=(t,k,glow=t[3])=>[Math.round(t[0]*k),Math.round(t[1]*k),Math.round(t[2]*k),glow];
function tunnelInterior(m,fr,uBase,low=false){
 const B=L.BORE,c=B.ceiling,w=B.walk,P=list=>list.map(([x,y])=>({x,y}));
 const tileUV=(q,f)=>[(f.s-uBase)/BAND.tile.period,bandV(BAND.tile,(2.8-q.y)/2.5)];
 for(let i=0;i+1<fr.length;i++){
  const f0=fr[i],f1=fr[i+1],sm=(f0.s+f1.s)/2;if(!inTunnel(sm))continue;
  const depth=L.tunnelDepth(sm),k=.5+.5*Math.exp(-depth/30);
  const wall=(list,band,tint,uv=atlasUV(band,uBase))=>{const prof=P(list);ribbon(m,f0,f1,prof,prof,{uv,tint});};
  const tile=scaleTint(TINT.tile,k),upper=scaleTint(TINT.upper,k),ceil=scaleTint(TINT.ceiling,k),walk=scaleTint(TINT.concrete,k*.9,6);
  const mo=B.ours[0],mi=B.oncoming[1],ro=B.ours[1],lo=B.oncoming[0];
  wall([[B.walkRight,0],[B.walkRight,w],[ro,w]],BAND.concrete,walk);
  wall([[lo,w],[B.walkLeft,w],[B.walkLeft,0]],BAND.concrete,walk);
  wall([[ro,w],[ro,2.8]],BAND.tile,tile,tileUV);wall([[ro,2.8],[ro,c]],BAND.concrete,upper);
  wall([[lo,2.8],[lo,w]],BAND.tile,tile,tileUV);wall([[lo,c],[lo,2.8]],BAND.concrete,upper);
  wall([[mo,c],[mo,2.8]],BAND.concrete,upper);wall([[mo,2.8],[mo,0]],BAND.tile,tile,tileUV);
  wall([[mi,0],[mi,2.8]],BAND.tile,tile,tileUV);wall([[mi,2.8],[mi,c]],BAND.concrete,upper);
  wall([[ro,c],[mo,c]],BAND.concrete,ceil);wall([[mi,c],[lo,c]],BAND.concrete,ceil);
  // LED lines: continuous near the portals, then every other 3 m
  if(depth<45||i%2===0)for(const x of low?[0,2*L.MEDIAN_X]:[-2,2,2*L.MEDIAN_X-2,2*L.MEDIAN_X+2])wall([[x+.15,c-.03],[x-.15,c-.03]],BAND.paint,TINT.led);
 }
}

// ---------------------------------------------------------------- meet court
function meetCourt(m,s0,s1,halos){
 const paint=(sa,sb,x0,x1)=>{if(sb<=s0||sa>=s1)return;const f0=frame(sa),f1=frame(sb);quadStrip(m,f0,f1,x0,x1,.025,BAND.paint,0,1,TINT.none,uBaseOf(s0));};
 for(const xc of [38,48]){paint(9297.5,9347.5,xc-1.76,xc-1.64);paint(9297.5,9347.5,xc+1.64,xc+1.76);for(let k=0;k<=10;k++){const s=9297.5+k*5;paint(s-.06,s+.06,xc-1.7,xc+1.7);}}
 // Lounge: glass front facing the court, canopy with neon lettering.
 const lo=L.LOUNGE,inside=(a,b)=>a<s1&&b>s0;
 if(inside(lo.s0,lo.s1)){
  const grey=boxUV(BAND.concrete,.25,.75),steel=boxUV(BAND.steel,.3,.7);
  box(m,lo.s0-2,lo.s1+2,lo.x0-2.6,lo.x1+1,-.6,.28,TINT.concrete,grey,'-x+x-s+s+y');
  box(m,lo.s0,lo.s1,lo.x0+.4,lo.x1,.28,4.6,scaleTint(TINT.concrete,.78),grey,'+x-s+s');
  box(m,lo.s0,lo.s1,lo.x0+.3,lo.x0+.4,.28,4.4,TINT.glass,()=>{const [u0,v0]=slotUV(FACADE_SLOT,0,0),[u1,v1]=slotUV(FACADE_SLOT,1,1);return [u0,v0,u1,v1];},'-x');
  box(m,lo.s0-3,lo.s1+3,lo.x0-3.2,lo.x1+1.2,4.6,5.15,scaleTint(TINT.concrete,.55),grey,'-x+x-s+s+y-y');
  box(m,lo.s0+4,lo.s1-4,lo.x0-3.26,lo.x0-3.2,4.62,5.13,TINT.neon,()=>{const [u0,v0]=slotUV(NEON_SLOT,0,0),[u1,v1]=slotUV(NEON_SLOT,1,1);return [u0,v0,u1,v1];},'-x');
  for(const s of [lo.s0-2,lo.s0+12,lo.s1-12,lo.s1+2])box(m,s-.14,s+.14,lo.x0-2.84,lo.x0-2.56,.28,4.6,TINT.pole,steel,'-x+x-s+s');
  for(const s of [lo.s0+6,lo.s0+18,lo.s0+30]){box(m,s-1.4,s+1.4,lo.x0-1.6,lo.x0-.8,.28,.72,TINT.head,grey,'-x+x-s+s+y');}
  for(let s=lo.s0+1;s<lo.s1;s+=5)halos.push({s,x:lo.x0-1.6,y:4.4,size:.45,warm:1});
 }
 for(const p of L.MEET_MASTS)if(p.s>=s0&&p.s<s1)mast(m,p.s,p.x,halos);
 if(L.MEET_SIGN.s>=s0&&L.MEET_SIGN.s<s1)meetSign(m);
}

// ---------------------------------------------------------------- sections
const lampList=new Map();
function lampsIn(s0,s1){const key='all';if(!lampList.has(key))lampList.set(key,L.lampStations());return lampList.get(key).filter(s=>s>=s0&&s<s1);}
export function resetLayoutCache(){lampList.clear();}

// Generator: yields between parts so the caller can spread work over frames.
export function* sectionBuilder(index){
 const s0=index*L.SECTION,s1=s0+L.SECTION,uBase=uBaseOf(s0),fr=rows(s0,s1,L.ROW),atlas=new MeshData(12288),ground=new MeshData(2048),halos=[];
 roadSurface(atlas,fr,uBase);yield;
 groundBand(ground,fr);yield;
 railsAndBarrier(atlas,fr,uBase);yield;
 for(const s of lampsIn(s0,s1))lamp(atlas,s,halos);
 for(const g of L.GANTRIES)if(g.s>=s0&&g.s<s1)gantry(atlas,g);
 tunnelInterior(atlas,fr,uBase);
 if(index===L.SECTIONS-1||index===0)meetCourt(atlas,s0,s1,halos);
 yield;
 return {index,geometry:toGeometry([atlas,ground]),halos,triangles:atlas.triangles+ground.triangles};
}
export function buildSection(index){const it=sectionBuilder(index);let r;do r=it.next();while(!r.done);return r.value;}

// Whole loop at low detail; every vertex knows its section so the renderer
// can collapse the sections that are currently replaced by detailed ones.
export function buildFarRing(){
 const atlas=new MeshData(65536,true),ground=new MeshData(32768,true);
 for(let index=0;index<L.SECTIONS;index++){
  atlas.sectionValue=ground.sectionValue=index;
  const s0=index*L.SECTION,s1=s0+L.SECTION,uBase=uBaseOf(s0),fr=rows(s0,s1,L.FAR_ROW);
  roadSurface(atlas,fr,uBase,true);groundBand(ground,fr,true);railsAndBarrier(atlas,fr,uBase,true);tunnelInterior(atlas,fr,uBase,true);
  for(const g of L.GANTRIES)if(g.s>=s0&&g.s<s1)gantry(atlas,g,true);
 }
 return toGeometry([atlas,ground]);
}

// ---------------------------------------------------------------- landmarks
function portal(m,t,end){
 const s=end?t.end:t.start,dir=end?1:-1,right=L.bandRight(s),grey=boxUV(BAND.concrete,.15,.85),tint=TINT.concrete,top=L.PORTAL_TOP,B=L.BORE;
 const faceKey=end?'+s':'-s',sa=end?s-1.2:s,sb=end?s:s+1.2;
 const slab=(x0,x1,y0,y1)=>box(m,sa,sb,x0,x1,y0,y1,tint,grey,faceKey);
 slab(L.BAND_LEFT-3,B.oncoming[0],-1.2,top);slab(B.ours[1],right+3,-1.2,top);slab(B.oncoming[0],B.ours[1],B.ceiling,top);slab(B.oncoming[1],B.ours[0],0,B.ceiling);
 // cornice and frames give the face some depth
 const ca=end?s:s-.7,cb=end?s+.7:s;
 box(m,ca,cb,L.BAND_LEFT-3.4,right+3.4,top,top+.55,scaleTint(tint,.86),grey,'-x+x-s+s+y-y');
 for(const [x0,x1] of [B.oncoming,B.ours])box(m,ca,cb,x0-.5,x1+.5,B.ceiling,B.ceiling+.8,scaleTint(tint,.92),grey,'-x+x-s+s-y');
 box(m,ca,cb,B.oncoming[1]-.1,B.ours[0],0,B.ceiling,scaleTint(tint,.92),grey,'-x+x-s+s'); // flush with the median wall: nothing enters the driving corridor
 box(m,sa,sb,L.BAND_LEFT-3,right+3,-1.2,top,scaleTint(tint,.8),grey,'+y');
}
function facet(m,pts,want,tint,uv){
 const n=cross(sub(pts[1],pts[0]),sub(pts[3],pts[0])),flip=n[0]*want[0]+n[1]*want[1]+n[2]*want[2]<0,order=flip?[0,3,2,1]:[0,1,2,3],dir=flip?n.map(v=>-v):n;
 const ids=order.map(i=>m.vertex(pts[i][0],pts[i][1],pts[i][2],dir[0],dir[1],dir[2],uv[i][0],uv[i][1],tint));m.quad(...ids);
}
function bridge(m,g,sb,halos){
 const lay=crossingLayout(sb),left=lay.left,right=lay.right,top=lay.deckTop,grey=boxUV(BAND.concrete,.2,.8),steel=boxUV(BAND.steel,.4,.6);
 const P=(s,x,y)=>{const f=frame(s);return [PX(f,x),y,PZ(f,x)];};
 // Road across the freeway (and down the approaches): two lanes, yellow centre line.
 const roadway=(x0,x1,y0,y1)=>{for(const [sA,sB,band,t0,t1,tint] of [[sb-4,sb-.07,BAND.lane,0,.98,TINT.none],[sb-.07,sb+.07,BAND.paint,0,1,TINT.yellow],[sb+.07,sb+4,BAND.lane,.02,1,TINT.none]]){
  const U=x=>(x-left)/band.period,va=bandV(band,t0),vb=bandV(band,t1);facet(m,[P(sA,x0,y0),P(sA,x1,y1),P(sB,x1,y1),P(sB,x0,y0)],[0,1,0],tint,[[U(x0),va],[U(x1),va],[U(x1),vb],[U(x0),vb]]);}};
 box(m,sb-8,sb+8,left,right,lay.deckBottom,top,TINT.deck,grey,'-s+s-y');
 roadway(left,right,top,top);
 for(const side of [-1,1]){
  const a=sb+side*4,b=sb+side*6.4;box(m,Math.min(a,b),Math.max(a,b),left,right,top,top+.2,TINT.concrete,grey,side<0?'+s+y':'-s+y');
  const pa=sb+side*6.4,pb=sb+side*7.9;box(m,Math.min(pa,pb),Math.max(pa,pb),left-.1,right+.1,top,top+1.15,TINT.barrier,grey,'-s+s+y-x+x');
 }
 for(const x of lay.supports){box(m,sb-7.2,sb+7.2,x-1.1,x+1.1,lay.deckBottom-.7,lay.deckBottom,scaleTint(TINT.concrete,.85),grey,'-x+x-s+s-y');for(const ds of [-4.2,4.2])box(m,sb+ds-.6,sb+ds+.6,x-.6,x+.6,-1.5,lay.deckBottom-.7,scaleTint(TINT.concrete,.9),grey,'-x+x-s+s');}
 for(const [edge,dir] of [[left,-1],[right,1]]){
  box(m,sb-8.6,sb+8.6,dir<0?edge-1.2:edge,dir<0?edge:edge+1.2,-2,top,scaleTint(TINT.concrete,.85),grey,'-x+x-s+s+y');
  // Earth approach: sloped road, side slopes buried below the terrain.
  const len=120,steps=12,ground=x=>L.groundHeight(sb,x),toe=ground(edge+dir*len)+.1;
  for(let i=0;i<steps;i++){
   const xa=edge+dir*len*i/steps,xb=edge+dir*len*(i+1)/steps,ya=top+(toe-top)*i/steps,yb=top+(toe-top)*(i+1)/steps;
   roadway(xa,xb,ya,yb);
   for(const side of [-1,1]){
    const fa=sb+side*4,ha=Math.max(0,ya-ground(xa))+1.5,hb=Math.max(0,yb-ground(xb))+1.5,oa=sb+side*(4.6+ha*1.6),ob=sb+side*(4.6+hb*1.6);
    const pts=[P(fa,xa,ya),P(fa,xb,yb),P(ob,xb,yb-hb),P(oa,xa,ya-ha)],out=sub(P(sb+side*10,(xa+xb)/2,0),P(sb,(xa+xb)/2,0)),want=[out[0],8,out[2]];
    facet(g,pts,want,TINT.grass,[[sb/8,xa/8],[sb/8,xb/8],[(sb+6)/8,xb/8],[(sb+6)/8,xa/8]]);
   }
  }
 }
 const lampAt=x=>{box(m,sb+7.05,sb+7.35,x-.12,x+.12,top+1.1,top+7,TINT.pole,steel,'-x+x-s+s');box(m,sb+5.6,sb+7.3,x-.35,x+.35,top+6.9,top+7.1,TINT.head,steel,'-x+x-s+s+y');box(m,sb+5.7,sb+7.2,x-.3,x+.3,top+6.88,top+6.9,TINT.lens,()=>whiteUV().concat(whiteUV()),'-y');halos.push({s:sb+6.4,x,y:top+6.7,size:1});};
 lampAt(left+18);lampAt(right-18);
}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function buildLandmarks(){
 const out=[];
 for(const t of L.TUNNELS)for(const end of [false,true]){const m=new MeshData(1024);portal(m,t,end);out.push({name:'portal-'+t.start+(end?'-out':'-in'),s:end?t.end:t.start,geometry:toGeometry([m]),halos:[]});}
 for(const sb of L.BRIDGES){const m=new MeshData(4096),g=new MeshData(1024),halos=[];bridge(m,g,sb,halos);out.push({name:'bridge-'+sb,s:sb,geometry:toGeometry([m,g]),halos});}
 return out;
}

// Light points (lamp heads, masts) for the whole loop, used by the halo sprites.
export function lightPoints(){
 const halos=[];const sink=new MeshData(64);
 for(const s of L.lampStations())for(const side of [-1,1])halos.push({s,x:L.MEDIAN_X+side*L.LAMP_ARM,y:10.9,size:1});
 meetCourt(sink,L.SECTIONS*L.SECTION-L.SECTION,L.SECTIONS*L.SECTION,halos);meetCourt(sink,0,L.SECTION,halos);
 for(const sb of L.BRIDGES){const lay=crossingLayout(sb);for(const x of [lay.left+18,lay.right-18])halos.push({s:sb+6.4,x,y:lay.deckTop+6.7,size:1});}
 return halos.map(h=>{const p=roadPoint(wrapDistance(h.s),h.x);return {...h,X:p.x,Y:h.y,Z:p.z};});
}
export {LOOP_LENGTH};
