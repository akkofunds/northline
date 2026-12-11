import * as THREE from 'three';
import {SAMPLES as T,DISTRICTS,PARKING,TUNNEL} from './track.js';
import {WATER_LEVEL,GROUND_Y,cuttingHoles} from './world.js';
import {nightUniforms,noise} from './night-materials.js';
import {Skyscrapers,fitTower} from './skyscrapers.js';

// Northline itself: land and water (a harbour and the sea to the south, the
// bay inlet the bridge crosses, the river beside Riverside), a street grid
// with sodium-lit streets and moving traffic lights, and thousands of
// buildings whose windows light up at night. Everything is generated from
// the route with a fixed seed, so every player sees the same city.

const N=T.count;
export {GROUND_Y};
const GRID=Object.freeze({x:118,z:96,street:14,avenue:24,every:4});
export const REGION=Object.freeze({x0:-6400,x1:6400,z0:-3200,z1:3200});
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
const hash=(a,b)=>{let h=Math.imul(a|0,374761393)^Math.imul(b|0,668265263)^0x5bd1e995;h=Math.imul(h^(h>>>13),1274126177);return ((h^(h>>>16))>>>0)/4294967296;};
const smooth=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t);};

// Nearest point of carriageway A (every 10 m): distance along A and the
// lateral offset (south, A's right, positive).
const A_PTS=[];for(let i=0;i<N;i+=5)if(T.part[i]===0)A_PTS.push(i);
function nearA(x,z){
 let best=Infinity,bi=0;for(let j=0;j<A_PTS.length;j++){const i=A_PTS[j],dx=x-T.x[i],dz=z-T.z[i],d=dx*dx+dz*dz;if(d<best){best=d;bi=i;}}
 const h=T.h[bi],rx=Math.cos(h),rz=Math.sin(h),fx=Math.sin(h),fz=-Math.cos(h),dx=x-T.x[bi],dz=z-T.z[bi];
 return {u:T.u[bi]+dx*fx+dz*fz,lat:dx*rx+dz*rz,dist:Math.sqrt(best)};
}
// Every loop sample (8 m apart) in a hash grid, for clearance tests.
const ROAD_CELL=48,roadGrid=new Map();
for(let i=0;i<N;i+=4){const k=Math.floor(T.x[i]/ROAD_CELL)+','+Math.floor(T.z[i]/ROAD_CELL);if(!roadGrid.has(k))roadGrid.set(k,[]);roadGrid.get(k).push(i);}
export function roadClearance(x,z,radius=80){
 const r=Math.ceil(radius/ROAD_CELL),cx=Math.floor(x/ROAD_CELL),cz=Math.floor(z/ROAD_CELL);let best=Infinity;
 for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++){const list=roadGrid.get((cx+a)+','+(cz+b));if(list)for(const i of list){const d=Math.hypot(x-T.x[i],z-T.z[i]);if(d<best)best=d;}}
 return best;
}
const wobble=(x,z)=>Math.sin(x*.0047+z*.0013)*38+Math.sin(x*.0119-z*.0071+1.7)*17+Math.sin(z*.0093+x*.0021+.4)*24;
// The bay inlet runs across the bridge, square to the road.
const BAY_C=[523,148],BAY_D=(()=>{const d=[902-144,373+77],l=Math.hypot(...d);return [d[0]/l,d[1]/l];})();
// The canal: 116 m wide, straight from the river (190 m south of A at
// u 3290) down to the sea.
const CANAL=(()=>{let b=A_PTS[0];for(const i of A_PTS)if(Math.abs(T.u[i]-3290)<Math.abs(T.u[b]-3290))b=i;
 const dx=Math.cos(T.h[b]),dz=Math.sin(T.h[b]);return {x:T.x[b]+dx*190,z:T.z[b]+dz*190,dx,dz};})();
// Signed water field: positive over water. The coastline (its zero level) is
// continuous everywhere, so the land cut along it has no steps or slivers.
export function waterField(x,z){
 const w=wobble(x,z);
 const coast=x<-2700?90:x<-2350?90+860*smooth(-2700,-2350,x):950+200*smooth(950,1150,x)+400*smooth(2400,3000,x);
 let f=z-coast-w;
 f=Math.max(f,-4700-x+w*.6);
 const along=(x-BAY_C[0])*BAY_D[0]+(z-BAY_C[1])*BAY_D[1];
 f=Math.max(f,375-Math.abs(along)+w*.5-Math.max(0,-2300-z));
 // Canal: `down` along it from the river, `east` across it (toward the bay).
 const cx=x-CANAL.x,cz=z-CANAL.z,down=cx*CANAL.dx+cz*CANAL.dz,east=cx*CANAL.dz-cz*CANAL.dx;
 f=Math.max(f,Math.min(58-Math.abs(east),down));
 // River: 140-240 m south of A, from the canal's west bank to the bay.
 if(x>-1700&&x<500&&z>-900&&z<1000){const a=nearA(x,z);
  f=Math.max(f,Math.min(Math.min(a.lat-140,240-a.lat)+w*.15,east+58,5000-a.u));}
 return f;
}
export const isWater=(x,z)=>waterField(x,z)>0;
export function districtAt(x,z){const a=nearA(x,z);const u=Math.max(0,a.u);return {...(DISTRICTS.find(d=>u>=d.from&&u<d.to)||DISTRICTS[0]),u,lat:a.lat,dist:a.dist};}

// ---------- Land: marching squares over the water field ----------
// Fine cells over the city (REGION), coarse ones beyond it to the north and
// east out past the draw distance (OUTER), and past those plain sheets of
// land and sea: the coast is natural all round and the land never stops at a
// straight edge. The sea is drawn only where there is no land. Cells over a
// cutting go to `patch`, ground that leaves the cutting open (see holes).
const OUTER=Object.freeze({x0:-6400,x1:14400,z0:-11200,z1:3200,cell:200});
export function buildLand(holes){
 const land=[],patch=[],sea=[],wall=[];
 const fan=(out,poly,y)=>{for(let k=1;k+1<poly.length;k++)out.push(poly[0][0],y,poly[0][1],poly[k+1][0],y,poly[k+1][1],poly[k][0],y,poly[k][1]);};
 const near=(x0,z0,x1,z1)=>holes.some(h=>h.box[0]<x1&&h.box[2]>x0&&h.box[1]<z1&&h.box[3]>z0);
 const march=(x0,z0,cell,nx,nz,skip)=>{
  const F=new Float32Array((nx+1)*(nz+1));for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++)F[j*(nx+1)+i]=waterField(x0+i*cell,z0+j*cell);
  const P=(i,j)=>[x0+i*cell,z0+j*cell],V=(i,j)=>F[j*(nx+1)+i];
  const edge=(a,b,fa,fb)=>{const t=fa/(fa-fb);return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];};
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
   const c=[P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)];if(skip?.(c[0],c[2]))continue;
   const f=[V(i,j),V(i+1,j),V(i+1,j+1),V(i,j+1)];
   // Walk the cell outline: land corners, water corners and the crossings.
   const dry=[],wet=[],cuts=[];
   for(let k=0;k<4;k++){const a=c[k],b=c[(k+1)%4],fa=f[k],fb=f[(k+1)%4];(fa<=0?dry:wet).push(a);if((fa<=0)!==(fb<=0)){const e=edge(a,b,fa,fb);dry.push(e);wet.push(e);cuts.push(e);}}
   fan(near(c[0][0],c[0][1],c[2][0],c[2][1])?patch:land,dry,GROUND_Y);fan(sea,wet,WATER_LEVEL);
   if(cuts.length===2)wall.push(cuts);else if(cuts.length===4){wall.push([cuts[0],cuts[1]],[cuts[2],cuts[3]]);}
  }
 };
 const fine=50;march(REGION.x0,REGION.z0,fine,(REGION.x1-REGION.x0)/fine,(REGION.z1-REGION.z0)/fine);
 const C=OUTER.cell;march(OUTER.x0,OUTER.z0,C,(OUTER.x1-OUTER.x0)/C,(OUTER.z1-OUTER.z0)/C,(a,b)=>a[0]>=REGION.x0&&b[0]<=REGION.x1&&a[1]>=REGION.z0&&b[1]<=REGION.z1);
 // A skirt just under the seam between fine and coarse cells, so a pixel
 // crack along it shows ground, never the sky.
 const skirt=(x0,z0,x1,z1)=>fan(land,[[x0,z0],[x1,z0],[x1,z1],[x0,z1]],GROUND_Y-.06);
 for(let x=REGION.x0;x<REGION.x1;x+=C)if(waterField(x+C/2,REGION.z0)<0)skirt(x,REGION.z0-3,x+C,REGION.z0+3);
 for(let z=REGION.z0;z<REGION.z1;z+=C)if(waterField(REGION.x1,z+C/2)<0)skirt(REGION.x1-3,z,REGION.x1+3,z+C);
 // Beyond OUTER: land to the north and east, sea to the south and west.
 const sheet=(out,y,x0,z0,x1,z1)=>fan(out,[[x0,z0],[x1,z0],[x1,z1],[x0,z1]],y),FAR=40000,coastE=1800;
 sheet(land,GROUND_Y,OUTER.x0,-FAR,FAR,OUTER.z0);sheet(land,GROUND_Y,OUTER.x1,OUTER.z0,FAR,coastE);
 sheet(sea,WATER_LEVEL,OUTER.x1,coastE,FAR,FAR);sheet(sea,WATER_LEVEL,OUTER.x0,OUTER.z1,OUTER.x1,FAR);sheet(sea,WATER_LEVEL,-FAR,-FAR,OUTER.x0,FAR);
 const flat=pos=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  const normals=new Float32Array(pos.length);for(let k=1;k<normals.length;k+=3)normals[k]=1;g.setAttribute('normal',new THREE.BufferAttribute(normals,3));g.computeBoundingSphere();return g;};
 // Quay walls down to the water along the coastline.
 const wp=[],wn=[];for(const [a,b] of wall){const mx=(a[0]+b[0])/2,mz=(a[1]+b[1])/2,dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1;let nx2=dz/l,nz2=-dx/l;if(waterField(mx+nx2*4,mz+nz2*4)<0){nx2=-nx2;nz2=-nz2;}
  const y0=GROUND_Y,y1=WATER_LEVEL-1.2,quad=[[a[0],y0,a[1]],[b[0],y0,b[1]],[a[0],y1,a[1]],[b[0],y1,b[1]]];
  // Wind so the face points at the water.
  const tri=nx2*(-dz)+nz2*(dx)>0?[0,2,1,1,2,3]:[0,1,2,1,3,2];for(const t of tri){wp.push(...quad[t]);wn.push(nx2,0,nz2);}}
 const quay=new THREE.BufferGeometry();quay.setAttribute('position',new THREE.Float32BufferAttribute(wp,3));quay.setAttribute('normal',new THREE.Float32BufferAttribute(wn,3));quay.computeBoundingSphere();
 return {land:flat(land),patch:patch.length?flat(patch):null,sea:flat(sea),quay};
}
// The cuttings either side of the airport tunnel, where the road runs below
// the ground: each a list of cross-sections between the retaining walls, and
// its bounding box. The ground over them is drawn with these holes in it.
export function groundHoles(){
 return cuttingHoles().map(list=>{const box=[Infinity,Infinity,-Infinity,-Infinity];
  for(const [lx,lz,rx,rz] of list){box[0]=Math.min(box[0],lx,rx);box[1]=Math.min(box[1],lz,rz);box[2]=Math.max(box[2],lx,rx);box[3]=Math.max(box[3],lz,rz);}
  return {list,box:[box[0]-2,box[1]-2,box[2]+2,box[3]+2]};});
}
// Whether a ground point is open over a cutting (the same test the shader makes).
export function inGroundHole(holes,x,z){
 const e=(ax,az,bx,bz)=>(bx-ax)*(z-az)-(bz-az)*(x-ax);
 for(const {list,box} of holes){if(x<box[0]||x>box[2]||z<box[1]||z>box[3])continue;
  for(let k=0;k+1<list.length;k++){const [l0x,l0z,r0x,r0z]=list[k],[l1x,l1z,r1x,r1z]=list[k+1];
   const a=e(l0x,l0z,r0x,r0z),b=e(r0x,r0z,r1x,r1z),c=e(r1x,r1z,l1x,l1z),d=e(l1x,l1z,l0x,l0z);
   if((a>=0&&b>=0&&c>=0&&d>=0)||(a<=0&&b<=0&&c<=0&&d<=0))return true;}}
 return false;
}

// Streets: avenues every few blocks; sodium and LED street lamps every 32 m
// (lit from dusk to dawn); headlights and tail lights crawling along the
// lanes after dark; blocks of paving, car parks and parks.
const GROUND_PARS=`
uniform float time;uniform sampler2D noiseMap;uniform float detail;uniform float lamps;varying vec3 vCity;
float cityHash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}`;
const GROUND_FRAGMENT=`{
 vec2 p=vCity.xz;vec2 cellSize=vec2(${GRID.x.toFixed(1)},${GRID.z.toFixed(1)});
 vec2 id=floor(p/cellSize+.5);vec2 q=p-id*cellSize;// offset from the nearest street crossing
 vec2 width=vec2(mod(id.x,${GRID.every}.)==0.?${GRID.avenue}.:${GRID.street}.,mod(id.y,${GRID.every}.)==0.?${GRID.avenue}.:${GRID.street}.);
 vec2 fw=fwidth(p);float far=smoothstep(.6,2.5,max(fw.x,fw.y));
 // Distance from each street's centre line (x: north-south streets, z: east-west).
 vec2 d=abs(q);
 float onX=1.-smoothstep(width.x*.5-fw.x,width.x*.5+fw.x,d.x),onZ=1.-smoothstep(width.y*.5-fw.y,width.y*.5+fw.y,d.y);
 float street=max(onX,onZ),walk=max(1.-smoothstep(width.x*.5+3.,width.x*.5+3.+fw.x,d.x),1.-smoothstep(width.y*.5+3.,width.y*.5+3.+fw.y,d.y))*(1.-street);
 vec2 block=floor(p/cellSize);float lot=cityHash(block*1.31+7.);
 vec4 n=texture2D(noiseMap,p*.021),n2=texture2D(noiseMap,p*.0031);
 vec3 lotColor=lot<.12?vec3(.035,.05,.03):lot<.3?vec3(.09,.09,.088):vec3(.12,.115,.105);
 vec3 base=mix(lotColor,vec3(.16,.155,.15),walk);base=mix(base,vec3(.055,.056,.06),street);
 base*=.75+.4*n.r+.2*(n2.g-.5);
 diffuseColor.rgb=mix(base,vec3(.085,.085,.085),far*.7);
 roughnessFactor=mix(.9,.75,street);
 // Street lamps: along both kerbs of every street, staggered.
 vec3 glow=vec3(0.);
 float sodium=step(.45,cityHash(id*3.7+1.));vec3 lampTone=mix(vec3(1.,.86,.66),vec3(1.,.55,.2),sodium);
 for(int axis=0;axis<2;axis++){
  float across=axis==0?q.x:q.y,along=axis==0?p.y:p.x,w=axis==0?width.x:width.y;
  for(int side=0;side<2;side++){float kerb=(side==0?-1.:1.)*(w*.5+1.2);float a=along+float(side)*16.;
   float k=a-floor(a/32.+.5)*32.;float dd=k*k+(across-kerb)*(across-kerb);
   glow+=lampTone*exp(-dd/170.)*.9;}
 }
 glow*=1.-far*.6;
 vec3 cars=vec3(0.);
 // Traffic on the streets: white heads one way, red tails the other.
 if(street>.5&&far<.9){
  float lane=onX>onZ?q.x:q.y,along=onX>onZ?p.y:p.x;float dirn=lane<0.?1.:-1.;float laneId=floor(abs(lane)/3.5);
  float speed=11.+5.*cityHash(id+laneId);float t=along*dirn+time*speed+cityHash(id*.7+laneId)*80.;
  float slot=fract(t/38.);float car=step(cityHash(vec2(floor(t/38.),id.x+id.y+laneId)),.55);
  float dot1=(1.-smoothstep(.0,.03,abs(slot-.5)))*(1.-smoothstep(.6,1.5,abs(abs(lane)-1.8-laneId*3.5)))*car;
  cars+=(lane<0.?vec3(1.,.93,.8)*3.:vec3(1.,.08,.04)*2.2)*dot1*(1.-far);
 }
 // Lamp pools light the ground (scaled by its albedo); car lights glow.
 totalEmissiveRadiance+=(glow*diffuseColor.rgb*5.+cars)*lamps;
}`;
// holes: the cuttings (groundHoles); the ground over them leaves the road
// open between the retaining walls. Only the few cells over the cuttings use
// it, so the rest of the ground keeps its early depth test (no discard).
function groundMaterial(holes=null){
 const m=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.9,metalness:0});
 // Cross-sections of every cutting in one list, with a zero-area pair
 // between cuttings (so no quad joins one to the next).
 const flat=[];if(holes)holes.forEach((h,n)=>{if(n){const a=flat[flat.length-1],b=h.list[0];flat.push([a[0],a[1],a[0],a[1]],[b[0],b[1],b[0],b[1]]);}flat.push(...h.list);});
 const box=holes?[Math.min(...holes.map(h=>h.box[0])),Math.min(...holes.map(h=>h.box[1])),Math.max(...holes.map(h=>h.box[2])),Math.max(...holes.map(h=>h.box[3]))]:null;
 m.onBeforeCompile=shader=>{shader.uniforms.time=nightUniforms.time;shader.uniforms.noiseMap=nightUniforms.noiseMap;shader.uniforms.detail={value:1};shader.uniforms.lamps=nightUniforms.lamps;
  shader.vertexShader='varying vec3 vCity;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vCity=(modelMatrix*vec4(transformed,1.)).xyz;');
  let pars=GROUND_PARS,cut='';
  if(flat.length>1){
   shader.uniforms.holeEdges={value:flat.map(v=>new THREE.Vector4(...v))};shader.uniforms.holeBox={value:new THREE.Vector4(...box)};
   pars+=`\n#define HOLE_EDGES ${flat.length}\nuniform vec4 holeEdges[HOLE_EDGES];uniform vec4 holeBox;
float holeSide(vec2 a,vec2 b,vec2 p){vec2 e=b-a,q=p-a;return e.x*q.y-e.y*q.x;}`;
   cut=`\n if(vCity.x>holeBox.x&&vCity.x<holeBox.z&&vCity.z>holeBox.y&&vCity.z<holeBox.w){
  for(int k=0;k<HOLE_EDGES-1;k++){vec4 a=holeEdges[k],b=holeEdges[k+1];vec2 p=vCity.xz;
   float s0=holeSide(a.xy,a.zw,p),s1=holeSide(a.zw,b.zw,p),s2=holeSide(b.zw,b.xy,p),s3=holeSide(b.xy,a.xy,p);
   if((s0>=0.&&s1>=0.&&s2>=0.&&s3>=0.)||(s0<=0.&&s1<=0.&&s2<=0.&&s3<=0.))discard;}
 }`;
  }
  shader.fragmentShader=pars+'\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>'+cut).replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+GROUND_FRAGMENT);};
 m.customProgramCacheKey=()=>'city-ground-v3'+(flat.length>1?'-holes'+flat.length:'');return m;
}
function waterMaterial(){
 const m=new THREE.MeshStandardMaterial({color:new THREE.Color(.006,.012,.018),roughness:.06,metalness:.05,envMapIntensity:1.4});
 m.onBeforeCompile=shader=>{shader.uniforms.time=nightUniforms.time;shader.uniforms.noiseMap=nightUniforms.noiseMap;
  shader.vertexShader='varying vec3 vSea;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vSea=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='uniform float time;uniform sampler2D noiseMap;varying vec3 vSea;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
  {vec2 p=vSea.xz;vec4 a=texture2D(noiseMap,p*.011+vec2(time*.004,time*.002)),b=texture2D(noiseMap,p*.037-vec2(time*.006,-time*.003)),c=texture2D(noiseMap,p*.13+vec2(time*.01,time*.013));
   vec2 slope=(a.rg-.5)*.18+(b.ba-.5)*.12+(c.rg-.5)*.06;float far=smoothstep(200.,1600.,length(vSea-cameraPosition));slope*=1.-far*.7;
   normal=normalize((viewMatrix*vec4(normalize(vec3(slope.x,1.,slope.y)),0.)).xyz);}`);};
 m.customProgramCacheKey=()=>'city-water-v1';return m;
}

// ---------- Buildings ----------
// Styles: 0 office grid, 1 glass tower, 2 apartments, 3 brick low-rise,
// 4 warehouse / industrial, 5 tower with a lit crown.
// Lit windows on Balanced and up use interior mapping: each window looks
// into a room of its own (back wall, side walls, ceiling and floor found by
// casting the view ray into a box behind the glass), so the rooms shift with
// the view like real ones while the building stays a plain box. Low keeps
// the flat windows.
// Per-face and per-building values are flat (interpolated, they drift a hair
// per pixel and the window hashes turn that into speckle).
const BUILDING_VERTEX=`attribute vec3 aSize;attribute vec4 aStyle;varying vec3 vLocal;flat varying vec3 vFace;flat varying vec3 vSize;flat varying vec4 vStyle;varying vec3 vBuildingWorld;varying vec3 vView;`;
const BUILDING_PARS=`varying vec3 vLocal;flat varying vec3 vFace;flat varying vec3 vSize;flat varying vec4 vStyle;varying vec3 vBuildingWorld;varying vec3 vView;uniform float time;uniform sampler2D noiseMap;uniform float windowGlow;uniform float quality;
uniform float officeLights;uniform float homeLights;uniform float lamps;uniform vec3 skyAmbient;
float bh(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}`;
const BUILDING_FRAGMENT=`
 float style=vStyle.x,seed=vStyle.y,litRatio=vStyle.z,tint=vStyle.w;
 // Windows lit by the hour in Chicago: offices by day, homes in the evening.
 litRatio=clamp(litRatio*(style>1.5&&style<3.5?homeLights*1.25:officeLights*1.9),0.,.95);
 vec3 fn=normalize(vFace);bool roof=fn.y>.5;
 float u=abs(fn.x)>.5?vLocal.z*sign(fn.x):-vLocal.x*sign(fn.z);float v=vLocal.y;float faceId=abs(fn.x)>.5?(fn.x>0.?0.:1.):(fn.z>0.?2.:3.);
 vec3 wall;float floorH,bayW,winW,winH,winB;
 if(style<.5){wall=vec3(.32,.31,.29);floorH=3.9;bayW=2.4;winW=.62;winH=.55;winB=.22;}
 else if(style<1.5){wall=vec3(.06,.075,.09);floorH=4.1;bayW=1.6;winW=.9;winH=.82;winB=.1;}
 else if(style<2.5){wall=vec3(.42,.38,.33);floorH=3.1;bayW=3.2;winW=.48;winH=.5;winB=.25;}
 else if(style<3.5){wall=vec3(.3,.15,.11);floorH=3.4;bayW=2.8;winW=.42;winH=.52;winB=.26;}
 else if(style<4.5){wall=vec3(.28,.28,.27);floorH=6.;bayW=7.;winW=.3;winH=.18;winB=.7;}
 else{wall=vec3(.09,.1,.12);floorH=3.8;bayW=1.8;winW=.85;winH=.74;winB=.13;}
 wall*=.75+.5*tint;
 // Every building its own storey height and window rhythm.
 floorH*=.92+.16*fract(seed*7.31);bayW*=.86+.28*fract(seed*3.17);
 vec4 nz=texture2D(noiseMap,vec2(u*.07+seed*13.,v*.05));
 // Derivatives before any branching.
 vec2 fw=fwidth(vec2(u/bayW,v/floorH));float far=smoothstep(.25,.7,max(fw.x,fw.y));
 diffuseColor.rgb=wall*(.85+.3*nz.r);roughnessFactor=.86;metalnessFactor=0.;
 vec3 glow=vec3(0.);
 if(roof){
  diffuseColor.rgb=vec3(.07,.07,.075)*(.8+.4*nz.g);
  // Aviation lights on the corners of tall towers, slowly blinking.
  if(vSize.y>70.){vec2 c=abs(vLocal.xz)-vSize.xz*.5+1.2;float corner=step(c.x,1.)*step(c.y,1.)*step(-.6,c.x)*step(-.6,c.y);
   glow+=vec3(1.,.05,.03)*corner*(.5+.5*step(.5,fract(time*.55+seed)))*6.*lamps;}
 }else{
  float fl=floor(v/floorH),col=floor(u/bayW+seed*37.);vec2 f=vec2(fract(u/bayW+seed*37.),fract(v/floorH));
  float inWin=step(.5-winW*.5,f.x)*step(f.x,.5+winW*.5)*step(winB,f.y)*step(f.y,winB+winH);
  float ground=step(fl,0.)*step(.25,seed)*step(style,3.5);
  if(ground>.5){inWin=step(.08,f.x)*step(f.x,.92)*step(.1,f.y)*step(f.y,.82);}
  float top=vSize.y-v;
  float litFloor=bh(vec3(seed*91.,fl,faceId))<.15?0.:1.;
  float on=step(bh(vec3(col,fl,seed*53.+faceId)),litRatio)*litFloor;if(ground>.5)on=step(.3,seed);
  float tone=bh(vec3(col*1.7,fl*2.3,seed));
  vec3 lightColor=tone<.55?vec3(1.,.74,.45):tone<.8?vec3(1.,.9,.76):tone<.97?vec3(.78,.88,1.):vec3(.55,.7,1.);
  // By day a lit room only looks a little lighter than a dark one, and grey.
  lightColor=mix(vec3(dot(lightColor,vec3(.3333))*.8),lightColor,lamps);
  float strength=(.55+.9*bh(vec3(fl,col,seed*7.)))*(ground>.5?2.2:1.);
  // A softer glow towards the ceiling and some drawn blinds.
  float blinds=step(.6,bh(vec3(col,fl,9.))),slat=step(.5,fract(f.y*9.));
  float inner=.75+.35*f.y-.25*blinds*slat;
  if(quality>.5&&far<.9&&inWin>.5&&ground<.5){
   // The view ray in the room's frame: x along the face, y up, z inwards.
   vec3 T=abs(fn.x)>.5?vec3(0.,0.,sign(fn.x)):vec3(-sign(fn.z),0.,0.);
   vec3 rd=normalize(vView),d=vec3(dot(rd,T),rd.y,max(.002,-dot(rd,fn)));
   float rs=bh(vec3(col*3.1,fl*1.7,seed*11.+faceId));
   vec3 room=vec3(bayW,floorH,clamp(bayW*(1.2+rs),2.8,7.5)),p=vec3(f.x*bayW,f.y*floorH,0.);
   d.x=d.x>=0.?max(d.x,1e-4):min(d.x,-1e-4);d.y=d.y>=0.?max(d.y,1e-4):min(d.y,-1e-4);
   // The nearest wall the ray meets (chosen by comparison, never by equality).
   vec3 tv=(step(0.,d)*room-p)/d;float t,wallId;
   if(tv.z<=tv.x&&tv.z<=tv.y){t=tv.z;wallId=2.;}else if(tv.y<=tv.x){t=tv.y;wallId=1.;}else{t=tv.x;wallId=0.;}
   vec3 q=clamp((p+d*t)/room,0.,1.);
   float shade;
   if(wallId>1.5){
    // Back wall: lighter towards the lamp, with a dark sofa, desk or shelf across part of it.
    shade=.58+.3*q.y;float fx=bh(vec3(col,fl,seed*5.)),fw=.16+.14*rs,fh=.26+.3*step(.75,rs);
    shade*=1.-.6*step(q.y,fh)*step(abs(q.x-fx),fw);
   }else if(wallId>.5){
    if(d.y>0.){
     // Ceiling: office light strips, or one warm lamp in the middle of a home.
     vec2 c=q.xz-vec2(.5,.45);shade=style<1.5||style>4.5?.45+.85*step(fract(q.x*2.+.25),.24):.5+1.1*exp(-dot(c,c)*10.);
    }else shade=.24+.16*q.z;
   }else shade=.36+.26*q.y+.12*q.z;
   // Blinds hang at the glass and cover part of the room; curtains frame some windows.
   float wx=(f.x-.5)/winW+.5,curtain=step(.7,rs)*(step(wx,.17)+step(.83,wx));
   shade=mix(shade,.68,blinds*slat);shade=mix(shade,.8,min(1.,curtain));
   inner=mix(shade*1.15,inner,smoothstep(.45,.9,far));
  }
  vec3 lit=lightColor*strength*inner*windowGlow;
  float glassMix=inWin*(1.-far)+far*winW*winH*.85;
  // Office and tower curtain walls: coated glass, a tinted mirror by day.
  // Homes and older blocks: clear glass (dark, reflecting at an angle).
  float coated=(style>.5&&style<1.5)||style>4.5?1.:0.,through=mix(1.,.6,coated);
  vec3 pane=coated>.5?mix(vec3(.3,.36,.4),vec3(.4,.41,.42),tint):vec3(.012,.016,.02);
  diffuseColor.rgb=mix(diffuseColor.rgb,pane,glassMix);
  roughnessFactor=mix(roughnessFactor,.05,glassMix);metalnessFactor=mix(0.,coated*.92,glassMix);
  glow+=(lit*on*inWin*(1.-far)+lit*far*litRatio*winW*winH*.8)*through;
  // Daylight inside the rooms shows through the glass.
  glow+=skyAmbient*inner*.05*glassMix*through;
  // Lit crowns on the newest towers.
  if(style>4.5&&vSize.y>60.&&top<7.){glow+=mix(vec3(.75,.9,1.),vec3(1.,.82,.55),step(.5,tint))*(1.-smoothstep(5.,7.,top))*1.3*lamps;}
 }
 totalEmissiveRadiance+=glow;`;
function buildingMaterial(){
 const m=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.85,metalness:0,envMapIntensity:1});
 m.onBeforeCompile=shader=>{for(const k of ['time','noiseMap','windowGlow','quality','officeLights','homeLights','lamps','skyAmbient'])shader.uniforms[k]=nightUniforms[k];
  shader.vertexShader=BUILDING_VERTEX+'\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed*=aSize;vLocal=transformed-vec3(0.,0.,0.);vFace=normal;vSize=aSize;vStyle=aStyle;vView=transformed-(inverse(modelMatrix*instanceMatrix)*vec4(cameraPosition,1.)).xyz;')
   .replace('#include <project_vertex>','#include <project_vertex>\n vBuildingWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=BUILDING_PARS+'\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+BUILDING_FRAGMENT)
   // The sun's glint off the glass, capped (bloom would white out the view).
   .replace('#include <opaque_fragment>','outgoingLight=min(outgoingLight,vec3(12.));\n#include <opaque_fragment>');
 };
 m.customProgramCacheKey=()=>'city-buildings-v5';return m;
}

// Building recipes per district: share of each style, height range (m) and
// the chance that a lot stays open (car parks, plazas, yards).
const RECIPES={
 harbor:{styles:[[4,.55],[2,.25],[3,.2]],h:[8,28],tall:.06,tallH:[40,75],open:.3,foot:[30,80]},
 downtown:{styles:[[1,.38],[0,.3],[5,.2],[2,.12]],h:[25,90],tall:.35,tallH:[100,260],open:.12,foot:[26,58]},
 riverside:{styles:[[2,.55],[3,.2],[0,.15],[5,.1]],h:[14,48],tall:.12,tallH:[60,120],open:.2,foot:[22,48]},
 bay:{styles:[[2,.4],[0,.3],[1,.2],[5,.1]],h:[15,55],tall:.12,tallH:[70,140],open:.25,foot:[24,52]},
 industrial:{styles:[[4,.75],[3,.15],[0,.1]],h:[8,24],tall:.03,tallH:[30,50],open:.35,foot:[40,95]},
 airport:{styles:[[4,.7],[0,.3]],h:[10,22],tall:0,tallH:[20,30],open:.5,foot:[50,110]},
 east:{styles:[[2,.45],[0,.3],[1,.15],[5,.1]],h:[16,60],tall:.15,tallH:[70,150],open:.18,foot:[24,52]}
};
function pick(list,r){let a=0;for(const [v,w] of list){a+=w;if(r<=a)return v;}return list[list.length-1][0];}
// The car park beside A and the airport runway stay clear.
function reserved(x,z,d){
 if(d.style==='airport'&&d.u>7750&&d.u<9150&&d.lat>120&&d.lat<640)return true;
 if(d.u>PARKING.from-140&&d.u<PARKING.to+140&&d.lat>-30&&d.lat<90)return true;
 return false;
}
export function generateBuildings(seed=20771){
 const rnd=rng(seed),list=[];
 const i0=Math.ceil(REGION.x0/GRID.x),i1=Math.floor(REGION.x1/GRID.x),j0=Math.ceil(REGION.z0/GRID.z),j1=Math.floor(REGION.z1/GRID.z);
 for(let i=i0;i<i1;i++)for(let j=j0;j<j1;j++){
  // Block between street centre lines i..i+1, j..j+1.
  const wx=(i%GRID.every===0?GRID.avenue:GRID.street)/2,wx2=((i+1)%GRID.every===0?GRID.avenue:GRID.street)/2;
  const wz=(j%GRID.every===0?GRID.avenue:GRID.street)/2,wz2=((j+1)%GRID.every===0?GRID.avenue:GRID.street)/2;
  const bx0=i*GRID.x+wx+3,bx1=(i+1)*GRID.x-wx2-3,bz0=j*GRID.z+wz+3,bz1=(j+1)*GRID.z-wz2-3;
  const cx=(bx0+bx1)/2,cz=(bz0+bz1)/2;
  if(waterField(cx,cz)>-25||waterField(bx0,bz0)>-5||waterField(bx1,bz1)>-5||waterField(bx0,bz1)>-5||waterField(bx1,bz0)>-5)continue;
  const d=districtAt(cx,cz),recipe=RECIPES[d.style]||RECIPES.east,far=smooth(900,3200,Math.abs(d.lat));
  if(rnd()<far*.35)continue;
  // Split the block into lots.
  const nx=1+Math.floor(rnd()*(bx1-bx0>90?3:2)),nz=1+Math.floor(rnd()*2);
  for(let a=0;a<nx;a++)for(let b=0;b<nz;b++){
   const lx0=bx0+(bx1-bx0)*a/nx,lx1=bx0+(bx1-bx0)*(a+1)/nx,lz0=bz0+(bz1-bz0)*b/nz,lz1=bz0+(bz1-bz0)*(b+1)/nz;
   if(rnd()<recipe.open)continue;
   const set=1+rnd()*4;let w=lx1-lx0-set*2,dd=lz1-lz0-set*2;if(w<10||dd<10)continue;
   let x=(lx0+lx1)/2,z=(lz0+lz1)/2;if(reserved(x,z,d))continue;
   const tall=rnd()<recipe.tall*(1-far*.8);
   let h=tall?recipe.tallH[0]+(recipe.tallH[1]-recipe.tallH[0])*Math.pow(rnd(),1.6):recipe.h[0]+(recipe.h[1]-recipe.h[0])*Math.pow(rnd(),1.4);
   if(d.style==='downtown'){const core=Math.exp(-Math.pow((d.u-2350)/900,2))*Math.exp(-Math.pow(d.lat/900,2));h*=1+core*.9;}
   h*=1-far*.55;
   // Keep clear of the expressway: shrink the footprint, else drop the lot.
   let clear=roadClearance(x,z,110);const need=()=>Math.hypot(w,dd)/2+15;
   if(clear<need()){w*=.62;dd*=.62;}if(clear<need())continue;
   const style=pick(recipe.styles,rnd());
   const lit=style===4?.12+rnd()*.15:.22+rnd()*.45;
   const lot={x,z,w,h:Math.max(6,h),d:dd,rot:0,style,seed:rnd(),lit,tint:rnd()};
   // Tall offices and glass towers become modelled skyscrapers (the box
   // keeps the tower's exact size, for distant views).
   if((style===0||style===1||style===5)&&h>=60&&Math.min(w,dd)>=18){const t=fitTower(lot);Object.assign(lot,{tower:t,w:t.w,d:t.d,h:t.h,rot:t.rot,style:style===0?1:style});}
   list.push(lot);
   // Podium under tall towers.
   if(h>90&&rnd()<.6&&w>24&&dd>24)list.push({x,z,w:Math.min(lx1-lx0-2,w*1.35),h:10+rnd()*8,d:Math.min(lz1-lz0-2,dd*1.35),rot:0,style:0,seed:rnd(),lit:.5,tint:rnd()});
  }
 }
 return list;
}
function buildingMesh(list,material){
 if(!list.length)list=[{x:0,z:-1e5,w:1,h:1,d:1,rot:0,style:0,seed:0,lit:0,tint:0}];
 const geometry=new THREE.BoxGeometry(1,1,1);geometry.translate(0,.5,0);geometry.deleteAttribute('uv');
 const mesh=new THREE.InstancedMesh(geometry,material,list.length),size=new Float32Array(list.length*3),style=new Float32Array(list.length*4),m=new THREE.Matrix4();
 list.forEach((b,k)=>{m.makeRotationY(b.rot);m.setPosition(b.x,GROUND_Y,b.z);mesh.setMatrixAt(k,m);size.set([b.w,b.h,b.d],k*3);style.set([b.style,b.seed,b.lit,b.tint],k*4);});
 geometry.setAttribute('aSize',new THREE.InstancedBufferAttribute(size,3));geometry.setAttribute('aStyle',new THREE.InstancedBufferAttribute(style,4));
 mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.castShadow=false;return mesh;
}

// Airport beside the tunnel: runway with edge and centre lights.
const RUNWAY_LIGHTS=[new THREE.Color(1.6,1.45,1.1),new THREE.Color(.3,.5,2.2)];
function runway(){
 const g=new THREE.Group(),lights=[],mat=new THREE.MeshBasicMaterial({color:RUNWAY_LIGHTS[0].clone()}),blue=new THREE.MeshBasicMaterial({color:RUNWAY_LIGHTS[1].clone()});g.userData.lights=[mat,blue];
 // Along A, 380 m to its south, from the industrial end to the east loop.
 const pts=[];for(let i=0;i<N;i+=10)if(T.part[i]===0&&T.u[i]>7620&&T.u[i]<9100)pts.push(i);
 const a=pts[0],b=pts[pts.length-1],p0=[T.x[a]+Math.cos(T.h[a])*380,T.z[a]+Math.sin(T.h[a])*380],p1=[T.x[b]+Math.cos(T.h[b])*380,T.z[b]+Math.sin(T.h[b])*380];
 const dx=p1[0]-p0[0],dz=p1[1]-p0[1],len=Math.hypot(dx,dz),ang=Math.atan2(dx,dz);
 const strip=new THREE.Mesh(new THREE.PlaneGeometry(52,len),new THREE.MeshStandardMaterial({color:'#1b1c1e',roughness:.85}));strip.rotation.set(-Math.PI/2,0,ang);strip.position.set((p0[0]+p1[0])/2,GROUND_Y+.06,(p0[1]+p1[1])/2);strip.receiveShadow=true;g.add(strip);
 const dot=new THREE.BoxGeometry(.7,.35,.7);const edge=new THREE.InstancedMesh(dot,mat,Math.ceil(len/30)*2+Math.ceil(len/15)),taxi=new THREE.InstancedMesh(dot,blue,Math.ceil(len/40)*2);let e=0,t=0;const m=new THREE.Matrix4(),ux=dx/len,uz=dz/len,rx=uz,rz=-ux;
 for(let s=0;s<len;s+=30)for(const side of [-1,1]){m.makeTranslation(p0[0]+ux*s+rx*side*26,GROUND_Y+.2,p0[1]+uz*s+rz*side*26);edge.setMatrixAt(e++,m);}
 for(let s=0;s<len;s+=15){m.makeTranslation(p0[0]+ux*s,GROUND_Y+.1,p0[1]+uz*s);edge.setMatrixAt(e++,m);}
 for(let s=0;s<len;s+=40)for(const side of [-1,1]){m.makeTranslation(p0[0]+ux*s+rx*side*70,GROUND_Y+.2,p0[1]+uz*s+rz*side*70);taxi.setMatrixAt(t++,m);}
 edge.count=e;taxi.count=t;g.add(edge,taxi);void lights;return g;
}

export function buildCity(scene,{seed=20771}={}){
 nightUniforms.noiseMap.value=noise();
 const group=new THREE.Group();group.name='city';
 const holes=groundHoles(),{land,patch,sea:seaGeometry,quay}=buildLand(holes);
 const ground=new THREE.Mesh(land,groundMaterial());ground.receiveShadow=true;ground.name='ground';
 const quayMesh=new THREE.Mesh(quay,new THREE.MeshStandardMaterial({color:'#4a4843',roughness:.9}));quayMesh.name='quay';
 const sea=new THREE.Mesh(seaGeometry,waterMaterial());sea.name='water';sea.receiveShadow=true;
 const airfield=runway();
 group.add(ground,quayMesh,sea,airfield);
 // The ground over the cuttings, open between the retaining walls.
 let cuttings=null;if(patch){cuttings=new THREE.Mesh(patch,groundMaterial(holes));cuttings.receiveShadow=true;cuttings.name='ground-cuttings';group.add(cuttings);}
 const all=generateBuildings(seed);
 // Two sets so lighter presets can drop the outer city; the towers apart.
 const near=[],outer=[],towers=[];
 for(const b of all){const a=nearA(b.x,b.z),isOuter=!(Math.abs(a.lat)<1300&&a.u>-300&&a.u<T.U+300);
  if(b.tower)towers.push({...b.tower,x:b.x,z:b.z,y:GROUND_Y,seed:b.seed,lit:b.lit,tint:b.tint,crown:b.style===5,outer:isOuter,box:b});else (isOuter?outer:near).push(b);}
 const material=buildingMaterial();
 const nearMesh=buildingMesh(near,material),outerMesh=buildingMesh(outer,material);nearMesh.name='buildings';outerMesh.name='buildings-outer';
 group.add(nearMesh,outerMesh);scene.add(group);
 // Layer 1: what the towers' reflection probe sees.
 for(const o of [ground,cuttings,quayMesh,sea,nearMesh,outerMesh])o?.layers.enable(1);
 const skyline=new Skyscrapers(group,towers,list=>{const m=buildingMesh(list.map(t=>t.box),material);m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);return m;});
 const ready=skyline.load().catch(e=>{console.error('Skyscrapers could not load; towers stay as boxes.',e);});
 return {group,skyline,ready,buildings:all.length,towers:towers.length,nearCount:near.length,outerCount:outer.length,
  quality(q){outerMesh.visible=q.outerCity!==false;skyline.quality(q);},
  update(time,camera,lamps=1){nightUniforms.time.value=time;if(camera)skyline.update(camera);
   for(const [i,m] of airfield.userData.lights.entries())m.color.copy(RUNWAY_LIGHTS[i]).multiplyScalar(.08+.92*lamps);}};
}
