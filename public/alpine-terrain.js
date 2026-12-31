import {valleyAir} from './mountain.js';
import {groundLight} from './forest-light.js';
import {weatherUniforms} from './weather.js';
import {sunPatches} from './sunlight.js';
import {mountainGrid} from './render-budget.js';
import * as T from 'three';
import {GRAND,frame} from './track.js';
import {uphill,inside,BORES,CROSSINGS,RAILWAYS,RESERVOIR,VILLAGES} from './grand-loop.js';

const {smoothstep,lerp}=T.MathUtils;
const length=GRAND.length;
export const point=s=>frame(GRAND.start+s);

// Use low frequency folds for the whole hillside, then progressively
// finer fractures. Both the rock mesh and the tree roots sample this.
export function bank(s,p,n,d){
 const face=uphill(s)*n;
 const cut=smoothstep(face,-.56,.7);
 const tunnel=smoothstep(inside(s,BORES),-69,12);
 const crossing=smoothstep(inside(s,CROSSINGS),-135,5);
 const ledge=Math.max(0,d-11);
 const strength=.51+.22*Math.sin(s*.0061)+.16*Math.sin(s*.014);
 const rock=.59*Math.sin(.061*s+.17*d)+.29*Math.sin(.136*s-.13*d)+.12*Math.cos(.32*s+.41*d);
 const wall=(1-.48*smoothstep(p.y,535,715))*.98*smoothstep(Math.sin(s*.0021-2.3),-.3,.36)*(1-smoothstep(d,18,39));
 const lift=(.18+wall+.39*strength)*ledge*(.74+.42*strength)+rock*Math.min(7,ledge*.35);
 const plunge=-ledge*(.34+.55*strength)+rock*Math.min(2,.09*ledge);
 let y=p.y-.29+lerp(plunge,lift,cut)+Math.sin(s*.56+n)*.14;
 // Apply the lip before the village terrace. Trees and architecture
 // must see the same fold as the rendered slope.
 const rim=17*Math.sin(.028*s+n)+10*Math.sin(.074*s+n);
 y-=smoothstep(d,35+rim,120)*(p.y<92?139:84);
 // Terrace the chalet foundations so sloping grass doesn't swallow
 // the first floor or hide the front of a balcony.
 if(face>0&&d>10&&d<79)for(const centre of VILLAGES){
  if(s<=centre-64||s>=centre+300)continue;
  const flat=smoothstep(s,centre-64,centre-24)*(1-smoothstep(s,centre+250,centre+300));
  const terrace=p.y+(d-10)*.23;
  y=lerp(y,terrace,flat*smoothstep(d,10,18)*(1-smoothstep(d,52,79)));
  break;
 }
 y=lerp(y,Math.max(y,p.y+12+ledge*.85),tunnel*smoothstep(d,9,17));
 y=lerp(y,p.y-92-1.1*d,crossing);
 return y;
}

export async function surface(){
 const {assetURL}=await import('./load-screen.js');
 const loader=new T.TextureLoader();
 const [rock,grass,herbs]=await Promise.all(['gneiss','meadow','grass'].map(k=>loader.loadAsync(assetURL('./assets/alpine/'+k+'.webp'))));
 for(const map of [rock,grass,herbs]){
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 }
 const material=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.92});
 material.userData.stone=rock;
 material.onBeforeCompile=shader=>{
  sunPatches(shader);groundLight(shader);
  shader.uniforms.cloudCover=weatherUniforms.cloudCover;
  shader.uniforms.snowAmount=weatherUniforms.snowAmount;
  shader.uniforms.weatherTime=weatherUniforms.weatherTime;
  shader.uniforms.mistDensity=weatherUniforms.mistDensity;
  shader.uniforms.alpineStone={value:rock};
  shader.uniforms.schist={value:material.userData.schist||rock};
  shader.uniforms.herbs={value:herbs};
  shader.uniforms.alpineGrass={value:grass};
  shader.vertexShader='varying vec3 vLand,vSlope;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vLand=position;vSlope=normal.y<0.?-normal:normal;
  `);
  shader.fragmentShader='uniform float weatherTime,mistDensity,snowAmount,cloudCover;\n'+'varying vec3 vLand,vSlope;uniform sampler2D alpineStone,alpineGrass,herbs,schist;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`
    // World-space rock projections keep the grain on near vertical faces.
    vec3 axis=abs(normalize(vSlope));axis*=axis;axis*=axis;
    axis/=max(.001,axis.x+axis.y+axis.z);
    vec3 q=vLand*vec3(.055,.084,.055);
    vec3 outcrop=texture2D(alpineStone,q.zy).rgb*axis.x
                +texture2D(alpineStone,q.xy).rgb*axis.z
                +texture2D(alpineStone,q.xz).rgb*axis.y;
    vec3 turf=texture2D(alpineGrass,vLand.xz*.056).rgb;
    vec3 cracks=texture2D(alpineStone,q.xy*.086+q.zx*.063).rgb;
    float fault=clamp(cracks.r*1.35+outcrop.r*.92,0.,1.);
    float steep=abs(normalize(vSlope).y);
    float scree=smoothstep(.48,.87,steep+.39*(fault-.55));
    float high=smoothstep(435.,882.,vLand.y+220.*fault);
    float snowline=895.+51.*sin(vLand.x*.0017)+38.*cos(vLand.z*.0021);
    // A larger projection preserves the grain of steep ridges at a distance.
    vec2 folded=vec2(vLand.x*.67+vLand.z*.82,vLand.y*.73+vLand.z*.21);
    vec3 fissures=texture2D(alpineStone,folded*.00163+cracks.rb*.051).rgb;
    float gully=clamp(1.36*fissures.r+.42*cracks.g,0.,1.);
    snowline+=137.*(1.-gully);
    float snow=smoothstep(snowline-164.,snowline+26.,vLand.y+200.*fault-240.*(1.-steep));
    snow*=smoothstep(.48,.95,steep+.21*fault);
    vec3 gneiss=vec3(.44,.46,.48)*(.044+.79*outcrop.r)*(.41+1.14*cracks.r);
    vec3 grass=texture2D(herbs,vLand.xz*.32).rgb;
    vec3 field=texture2D(alpineGrass,vLand.xz*.0067+cracks.bg*.03).rgb;
    float meadowMix=clamp((field.g-.081)*4.7+.53*turf.r,.0,1.);
    vec3 pasture=mix(vec3(.045,.091,.021),vec3(.272,.323,.088),meadowMix);
    pasture*=clamp(.23+2.74*turf.g+1.91*grass.g,.28,1.68);
    pasture*=mix(vec3(.72,1.02,.85),vec3(1.32,1.14,.93),smoothstep(.04,.29,grass.r));
    pasture*=.6+.89*fault;
    float dryGrass=dot(pasture,vec3(.25,.64,.11));
    pasture=mix(pasture,dryGrass*vec3(.86,.706,.49),.76*cloudCover);
    // Sample the bank across its dominant plane, in metres. A top-down
    // projection alone smears grass into long streaks on near-vertical cuts.
    vec3 dirtUV=vLand*vec3(.48,.52,.48);
    vec3 litter=texture2D(herbs,dirtUV.zy).rgb*axis.x+
                texture2D(herbs,dirtUV.xy).rgb*axis.z+
                texture2D(herbs,dirtUV.xz).rgb*axis.y;
    float stratum=texture2D(alpineStone,q.xz*.029+q.yy*.024).r;
    gneiss*=.64+stratum*1.5;
    pasture*=.5+stratum*1.67;
    float farSlope=smoothstep(85.,450.,length(vViewPosition));
    float exposure=mix(.56,1.23,gully)*(.54+.56*fault);
    // Pale quartz bands and damp seams cut across the road cut.
    // Work in metres so neighbouring terrain tiles have no visible joint.
    float seam=texture2D(alpineStone,folded*vec2(.17,.34)+.13*outcrop.rg).g;
    float ledge=smoothstep(.074,.32,seam*.51+outcrop.g*.69);
    gneiss*=mix(vec3(.42,.43,.44),vec3(1.32,1.21,1.08),ledge);
    float lichen=(1.-high)*smoothstep(.48,.72,steep)*smoothstep(.10,.24,field.g+.34*seam);
    gneiss=mix(gneiss,vec3(.049,.069,.033)*(.36+ledge),.65*lichen);
    // Match the exposed soil to the local outcrops. Break the turf
    // with dry needles, bare stone and patches of moss below the firs.
    vec3 bed=vLand*.149;
    vec3 shale=texture2D(schist,bed.zy).rgb*axis.x+
               texture2D(schist,bed.xz).rgb*axis.y+
               texture2D(schist,bed.xy).rgb*axis.z;
    float roots=texture2D(woodShade,(woodPos-woodCentre)/192.+.5).r;
    roots*=1.-smoothstep(58.,83.,length(woodPos-cameraPosition.xz));
    float canopy=smoothstep(.18,.43,litter.g+.19*grass.r+.14*turf.r);
    float pockets=smoothstep(.27,.60,steep*.46+.53*field.g+.27*ledge+.22*canopy);
    float loam=smoothstep(.175,.405,shale.r+.55*turf.g+.113*canopy+.119*seam);
    vec3 humus=mix(vec3(.033,.019,.009),vec3(.135,.173,.05),loam);
    humus*=clamp(3.44*litter.g+1.71*shale.g,.29,1.47);
    pasture=mix(pasture,humus,.72*pockets);
    float soil=clamp(scree+.43*(canopy-.53)*pockets,0.,1.)*(1.-high);
    vec3 slope=mix(gneiss*(.29+1.22*exposure),pasture,soil);
    slope*=.56+.57*canopy+1.17*shale.g;
    float duff=smoothstep(.51,.92,roots+.16*(1.-loam));
    slope=mix(slope,shale*vec3(.69,.61,.37)*(.43+2.39*litter.g),duff);
    slope*=1.-.54*smoothstep(.69,1.,roots);
    float grit=dot(litter,vec3(.28,.59,.13))*.081+.039*seam+.26*shale.g;
    vec2 relief=vec2(dFdx(grit),dFdy(grit));
    // Cliffs shed snow, ledges retain it. Evoke deep shadow in the cracks.
    float shelf=smoothstep(.39,.87,steep+gully*.41+fault*.24-.35);
    snow*=mix(1.,shelf,farSlope);
    vec3 ice=mix(vec3(.064,.103,.158),vec3(.99,1.12,1.25),mix(min(1.,exposure+.31),exposure,farSlope));
    snow=max(snow,snowAmount*shelf*smoothstep(.19,.66,gully*.7+fault*.5));
    diffuseColor.rgb=mix(slope,ice,snow);
    diffuseColor.rgb*=mix(1.,.62+gully*.66,farSlope);
   `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    // Rock relief stays coherent across adjacent tiles and scree meshes.
    vec3 facets=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
    normal=normalize(mix(normal,facets,.13*high*farSlope));
    vec2 shear=vec2(dFdx(ledge),dFdy(ledge));
    vec3 tx=dFdx(-vViewPosition),tz=dFdy(-vViewPosition);
    vec3 t1=cross(tz,normal),t2=cross(normal,tx);
    float det=dot(tx,t1);
    vec3 bump=(relief.x*t1+relief.y*t2)*sign(det)/max(1.e-6,abs(det));
    normal=normalize(normal-(clamp(bump,vec3(-.47),vec3(.47))+.23*vec3(shear,0.))*(1.-farSlope));
   `).replace('#include <fog_fragment>',valleyAir);
 };
 return material;
}

function tile(root,material,positions,indices,name){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
 const mesh=new T.Mesh(g,material);mesh.name=name;
 mesh.receiveShadow=true;mesh.layers.enable(1);root.add(mesh);
 return mesh;
}

const width=[0,1.2,2.4,3.6,5,7,10,14,19,25,35,48,63,78,91,94];
const N=Math.ceil(length/4);
const shoulder=n=>n<0?7.05:8.55;

// Keep a compact grid of the rendered strip. Sample the same A-D diagonal
// and the same float precision as the mesh, including at the loop seam.
// The continuous bank function can differ by metres on a steep, curved cut.
let surfaceGrid;
function stripGrid(){
 if(surfaceGrid)return surfaceGrid;
 const stride=width.length;
 const data=new Float32Array(2*N*stride*3);
 for(let i=0;i<N;i++){
  const s=i*length/N,p=point(s),rx=Math.cos(p.h),rz=Math.sin(p.h);
  for(let n=-1;n<=1;n+=2){
   let k=3*stride*(i+(n>0?N:0));
   for(const w of width){
    const d=shoulder(n)+w;
    data[k++]=p.x+n*d*rx;
    data[k++]=bank(s,p,n,d)-(w===94?790:0);
    data[k++]=p.z+n*d*rz;
   }
  }
 }
 return surfaceGrid=data;
}
export function groundAt(s,p,n,d,along=0){
 const data=stripGrid(),stride=width.length;
 const rx=Math.cos(p.h),rz=Math.sin(p.h);
 const x=p.x+n*d*rx-along*rz,z=p.z+n*d*rz+along*rx;
 const row=Math.floor((s-along)*N/length);
 let j=0;
 while(j<stride-3&&shoulder(n)+width[j+1]<d)j++;
 let best=-Infinity,height=p.y;
 // The direction of a tangent offset and a triangle's edge need
 // not agree on bends. Check the neighbouring cells at boundaries.
 for(let pass=0;pass<3;pass++){
  const r=(row+(pass===1?1:pass===2?-1:0)+N)%N;
  const start=(r+(n>0?N:0))*stride*3;
  const next=((r+1)%N+(n>0?N:0))*stride*3;
  for(let k=Math.max(0,j-1);k<=Math.min(stride-3,j+1);k++){
   const a=start+3*k,b=next+3*k+3;
   const ax=data[a],az=data[a+2],dx=data[b]-ax,dz=data[b+2]-az;
   for(let t=0;t<2;t++){
    const c=t?b-3:a+3;
    const cx=data[c]-ax,cz=data[c+2]-az,det=dx*cz-dz*cx;
    if(Math.abs(det)<.000001)continue;
    const u=((x-ax)*cz-(z-az)*cx)/det,v=(dx*(z-az)-dz*(x-ax))/det;
    const score=Math.min(u,v,1-u-v);
    if(score>best){
     height=data[a+1]*(1-u-v)+u*data[b+1]+v*data[c+1];best=score;
     if(score>=-1e-6)return height;
    }
   }
  }
 }
 return height;
}

export function slopes(root,material){
 const chunks=[],data=stripGrid();
 for(let a=0;a<N;a+=115){
  const pos=[],indices=[];
  const end=Math.min(a+115,N);
  for(const n of [-1,1])for(let i=a;i<=end;i++){
   let src=(i%N+(n>0?N:0))*width.length*3;
   for(let j=0;j<width.length;j++){
    const v=pos.length/3;
    pos.push(data[src],data[src+1],data[src+2]);src+=3;
    if(j&&i>a){
     const k=v-width.length;
     if(n<0)indices.push(k-1,k,v,v,v-1,k-1);
     else indices.push(k-1,v,k,k-1,v-1,v);
    }
   }
  }
  let last=-1;
  for(let i=a;i<=end;i++){
   const s=i*length/N,depth=inside(s,BORES);
   if(depth<0){last=-1;continue;}
   const p=point(s),v=pos.length/3,t=smoothstep(depth,0,129);
   for(let j=0;j<=12;j++){
    const d=(j-6)*3.7;
    const y=p.y+7+t*(26+9*Math.cos(s*.065)+2.4*Math.sin(s*.37+d)-.023*d*d);
    pos.push(p.x+Math.cos(p.h)*d,y,p.z+Math.sin(p.h)*d);
    if(last>=0&&j)indices.push(last+j-1,last+j,v+j,v+j,v+j-1,last+j-1);
   }
   last=v;
  }
  chunks.push(tile(root,material,pos,indices,'Rock cut'));
 }
 return chunks;
}

// Terrarium elevation from the Valais Alps, cropped to four by four
// zoom-12 tiles. The lossless RG image stores metres as 32 * red + green.
// Preserve the surveyed ridgelines, but carve fictional valleys for play.
function hash(x,y){
 let a=Math.imul(x,1274126177)^Math.imul(y,922231);
 a=Math.imul(a^(a>>>16),0x45d9f3b);
 return ((a^(a>>>16))>>>0)/4294967296;
}
function fractal(x,z,w){
 const u=x/w,v=z/w,a=Math.floor(u),b=Math.floor(v);
 const i=smoothstep(u-a,0,1),j=smoothstep(v-b,0,1);
 return lerp(lerp(hash(a,b),hash(a+1,b),i),lerp(hash(a,b+1),hash(a+1,b+1),i),j)-.5;
}

export async function massif(root,material){
 const {assetURL}=await import('./load-screen.js');
 const src=await new T.ImageLoader().loadAsync(assetURL('./assets/alpine/valais.png'));
 const canvas=document.createElement('canvas');canvas.width=src.width;canvas.height=src.height;
 const ctx=canvas.getContext('2d');ctx.drawImage(src,0,0);
 const image=ctx.getImageData(0,0,src.width,src.height).data;
 const n=src.width,pitch=28,size=32;
 const x0=24000-pitch*n/2,z0=-pitch*n/2;
 const field=new Float32Array(n*n).fill(1e6),roadDistance=new Float32Array(n*n).fill(Infinity);
 const headroom=new Float32Array(n*n).fill(Infinity);
 const apron=new Float32Array(n*n).fill(-1000);
 const lakeshore=new Uint8Array(n*n);
 // Take the bottom envelope of the valley walls from every road sample.
 // This protects both roads wherever back-to-back bends approach.
 const reach=108;
 for(let s=0;s<length;s+=42){
  const p=point(s),a=Math.round((p.x-x0)/pitch),b=Math.round((p.z-z0)/pitch);
  const dx=Math.cos(p.h)*uphill(s),dz=Math.sin(p.h)*uphill(s);
  const ravine=inside(s,CROSSINGS)>-40,falloff=.59+.15*Math.sin(.009*s);
  for(let j=b-reach;j<=b+reach;j++){
   const z=z0+j*pitch-p.z;
   for(let i=a-reach;i<=a+reach;i++){
    const x=x0+i*pitch-p.x,d=Math.sqrt(x*x+z*z);
    if(d>reach*pitch)continue;
    const k=i+n*j,rise=(x*dx+z*dz)/Math.max(1,d);
    const clear=145+(1-rise)*105;
    const ramp=Math.max(0,d-clear);
    if(s>RESERVOIR.from-42&&s<RESERVOIR.to+42&&d<RESERVOIR.width+52)lakeshore[k]=1;
    roadDistance[k]=Math.min(roadDistance[k],d);
    if(d<135)headroom[k]=Math.min(headroom[k],p.y-14);
    // Raise a tapered spur under each shelf road. A high road above a
    // deep surveyed valley otherwise exposes the back of its rock skirt.
    if(!ravine&&d<1420&&p.y>90){
     const shoulder=smoothstep(d,80,395);
     const lip=p.y-11-92*(1-smoothstep(p.y,90,166))-d*lerp(.21+.13*Math.cos(.021*s),falloff,shoulder);
     if(lip>apron[k])apron[k]=lip;
    }
    const bench=p.y<92||s>20100&&s<25700?127:37;
    const e=p.y-bench+(ravine?-86:0)+(d-110)*.18+ramp*ramp*.00039*(1+Math.max(0,d-1940)*.00058);
    if(e<field[k])field[k]=e;
   }
  }
 }
 // Seal the reservoir shoreline and bury both ends of the railway
 // in the slopes. Keep the new ground outside the driven corridor.
 const floor=new Float32Array(n*n).fill(-900);
 const stamp=(x,z,height,radius)=>{
  const ix=Math.round((x-x0)/pitch),iz=Math.round((z-z0)/pitch),count=Math.ceil(radius/pitch);
  for(let j=iz-count;j<=iz+count;j++)for(let i=ix-count;i<=ix+count;i++){
   const d=Math.hypot(x-x0-i*pitch,z-z0-j*pitch);
   const k=i+n*j;
   if(d<radius)floor[k]=Math.max(floor[k],height-.55*d-.00054*d*d);
  }
 };
 const {from,to,width,height:lake}=RESERVOIR;
 for(let s=from;s<=to;s+=20){
  const p=point(s),stride=s===from||s===to?20:2*width;
  for(let x=-width;x<=width;x+=stride){
   stamp(p.x+Math.cos(p.h)*x,p.z+Math.sin(p.h)*x,lake+35,975);
  }
 }
 for(const s of RAILWAYS)for(const n of [-1,1]){
  const p=point(s);
  stamp(p.x+Math.cos(p.h)*n*787,p.z+Math.sin(p.h)*n*787,p.y+151,994);
 }
 // Retain the surveyed heights in metres for the atlas. Mark vertices
 // at the reservoir level so hillside trees never take root in water.
 const heights=new Int16Array(n*n);
 const chunks=[],remote=new Map(),grids=[1,2,4].map(step=>mountainGrid(size,step));
 for(let j=0;j+size<n;j+=size)for(let i=0;i+size<n;i+=size){
  const pos=[],clearance=[];
  let closest=Infinity;
  for(let b=0;b<=size;b++)for(let a=0;a<=size;a++){
   const k=i+a+(j+b)*n,x=x0+(i+a)*pitch,z=z0+(j+b)*pitch;
   const height=image[k*4]*32+image[k*4+1];
   const small=fractal(x,z,91),fold=fractal(x,z,573);
   const coarse=fractal(x+149*fold,z+84*small,1460);
   const rising=smoothstep(roadDistance[k],380,2300);
   const relief=5*(hash(i+a,j+b)-.5)+21*fractal(x,z,140)+48*fold;
   // Keep the surveyed spurs and hanging valleys. Carry the skyline on
   // fixed, glacially cut folds at the map perimeter, beyond the road.
   const rim=smoothstep(Math.max(Math.abs(x-24000),Math.abs(z)),8250,12900);
   const spur=1-2*Math.abs(coarse);
   const flank=spur*spur*(.61+.65*fold+.25*small);
   // Cut branching gullies into the broad ridges above the valley.
   const rill=1-2*Math.abs(fractal(x+93*small,z+58*fold,214));
   const ledge=1-2*Math.abs(fractal(x+162*fold,z+42*small,438));
   const ridge=213*fold+57*small+192*(ledge*ledge-.42)+94*(rill*rill-.44);
   const summit=Math.max(108,(height-1820)*1.095)+rising*(ridge+rim*(138+732*flank));
   const e=field[k];
   // A smooth minimum keeps the eroded ridges visible without a hard
   // rim around the excavated valley.
   const h=Math.max(0,1-Math.abs(summit-e)/435);
   // Erode spurs into the otherwise regular road envelope. The cut
   // only lowers distant terrain, keeping the shelf and roadbed intact.
   const cut=rising*Math.min(1,Math.max(0,(summit-e+330)/480));
   const gullies=cut*Math.max(0,22+114*ledge*ledge+47*rill*rill+64*small);
   const valley=Math.min(e+13,Math.min(e,summit)-109*h*h+relief+Math.min(0,(height-2870)*.19)*h)-gullies;
   const fill=Math.max(floor[k]+relief*.32,Math.min(apron[k]+relief*.46,e+smoothstep(roadDistance[k],25,93)*161));
   const toe=Math.min(headroom[k],fill);
   const y=Math.max(valley,lerp(toe,fill,smoothstep(roadDistance[k],62,134)));
   heights[k]=Math.round(y);
   closest=Math.min(closest,roadDistance[k]);
   const shore=lakeshore[k]&&y<lake+4;
   pos.push(x,y,z);clearance.push(shore?0:roadDistance[k]);
  }
  if(closest<1450){
   const mesh=tile(root,material,pos,grids[0],'Valais');
   mesh.userData.clearance=clearance;mesh.receiveShadow=false;chunks.push(mesh);
  }else{
   // Outer land never comes within reach of a tree or a car. Batch four
   // tiles per side and retain every boundary vertex, even at low detail.
   const key=(i>>7)+16*(j>>7);
   if(!remote.has(key))remote.set(key,{verts:[],indices:[]});
   const {verts,indices}=remote.get(key),offset=verts.length/3;
   verts.push(...pos);
   for(const v of grids[closest<3600?1:2])indices.push(v+offset);
  }
 }
 const all=chunks.slice();
 for(const {verts,indices} of remote.values()){
  const mesh=tile(root,material,verts,indices,'Valais');
  mesh.layers.disable(1);mesh.userData.closeDetail=true;mesh.receiveShadow=false;
  all.push(mesh);
 }
 // Derivatives are taken on the original, continuous survey so adjoining
 // chunks share their lighting as well as their positions.
 const extent=Math.floor((n-1)/size)*size;
 for(const {geometry} of all){
  const {position,normal}=geometry.attributes;
  for(let i=0;i<position.count;i++){
   const x=(position.getX(i)-x0)/pitch,z=(position.getZ(i)-z0)/pitch,k=x+n*z;
   if(x>0&&z>0&&x<extent&&z<extent)normal.setXYZ(i,heights[k-1]-heights[k+1],pitch*2,heights[k-n]-heights[k+n]);
  }
  geometry.normalizeNormals();
 }
 const lod=grids.map(indices=>new T.Uint16BufferAttribute(indices,1));
 function terrainRange(camera,lean){
  const near=lean?1200:1780,far=lean?2800:4620;
  for(const {geometry:g} of chunks){
   const b=g.boundingSphere,d=camera.position.distanceToSquared(b.center);
   const index=lod[d<(near+b.radius)**2?0:d<(far+b.radius)**2?1:2];
   if(g.index!==index)g.setIndex(index);
  }
 }
 return {chunks,terrainRange,survey:{heights,n,x0,z0,pitch,extent}};
}
