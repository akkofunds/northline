import {drawRidge} from './render-budget.js';
import * as T from 'three';
import {GRAND,frame} from './track.js';
import {uphill,inside,BORES,CROSSINGS,RAILWAYS,RESERVOIR,VILLAGES} from './grand-loop.js';
import {assetURL} from './load-screen.js';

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
 const strength=.58+.24*Math.sin(s*.0061)+.16*Math.sin(s*.014);
 const rock=.6*Math.sin(.103*s+.3*d)+.3*Math.sin(.269*s-.13*d)+.1*Math.cos(.68*s+.77*d);
 const wall=.98*smoothstep(Math.sin(s*.0021-2.3),-.3,.36)*(1-smoothstep(d,18,39));
 const lift=(.18+wall+.39*strength)*ledge*(.74+.42*strength)+rock*Math.min(7,ledge*.35);
 const plunge=-ledge*(.34+.55*strength)+rock*Math.min(2,.09*ledge);
 let y=p.y-.29+lerp(plunge,lift,cut)+Math.sin(s*.56+n)*.14;
 // Terrace the chalet foundations so sloping grass doesn't swallow
 // the first floor or hide the front of a balcony.
 if(face>0&&d>10&&d<64)for(const centre of VILLAGES){
  if(s<=centre-64||s>=centre+300)continue;
  const flat=smoothstep(s,centre-64,centre-24)*(1-smoothstep(s,centre+250,centre+300));
  const terrace=p.y+(d-10)*.23;
  y=lerp(y,terrace,flat*smoothstep(d,10,18)*(1-smoothstep(d,40,64)));
  break;
 }
 y=lerp(y,Math.max(y,p.y+12+ledge*.85),tunnel*smoothstep(d,9,17));
 y=lerp(y,p.y-92-1.1*d,crossing);
 return y;
}

export async function surface(){
 const loader=new T.TextureLoader();
 const [rock,grass]=await Promise.all(['gneiss','meadow'].map(k=>loader.loadAsync(assetURL('./assets/alpine/'+k+'.webp'))));
 for(const map of [rock,grass]){
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 }
 const material=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.92});
 material.onBeforeCompile=shader=>{
  shader.uniforms.alpineStone={value:rock};
  shader.uniforms.alpineGrass={value:grass};
  shader.vertexShader='varying vec3 vLand,vSlope;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vLand=position;vSlope=normal.y<0.?-normal:normal;
  `);
  shader.fragmentShader='varying vec3 vLand,vSlope;uniform sampler2D alpineStone,alpineGrass;\n'+shader.fragmentShader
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
    vec3 pasture=mix(vec3(.023,.051,.009),vec3(.21,.32,.057),min(1.,turf.g*2.8));
    pasture*=.6+.89*fault;
    float stratum=texture2D(alpineStone,q.xz*.029+q.yy*.024).r;
    gneiss*=.64+stratum*1.5;
    pasture*=.5+stratum*1.67;
    float farSlope=smoothstep(85.,450.,length(vViewPosition));
    float exposure=mix(.56,1.23,gully)*(.54+.56*fault);
    vec3 slope=mix(gneiss*(.29+1.22*exposure),pasture,scree*(1.-high));
    // Cliffs shed snow, ledges retain it. Evoke deep shadow in the cracks.
    float shelf=smoothstep(.39,.87,steep+gully*.41+fault*.24-.35);
    snow*=mix(1.,shelf,farSlope);
    vec3 ice=mix(vec3(.064,.103,.158),vec3(.99,1.12,1.25),mix(min(1.,exposure+.31),exposure,farSlope));
    diffuseColor.rgb=mix(slope,ice,snow);
    diffuseColor.rgb*=mix(1.,.62+gully*.66,farSlope);
   `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    // Rock relief stays coherent across adjacent tiles and scree meshes.
    vec3 facets=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
    normal=normalize(mix(normal,facets,.21*high*farSlope));
   `).replace('#include <fog_fragment>',`
    #ifdef USE_FOG
     // Dense valley air below, clear blue light higher up. Distance in
     // metres keeps the horizon consistent as the chase camera turns.
     float altitude=smoothstep(360.,1650.,vLand.y);
     float depth=length(vViewPosition)*fogDensity;
     float veil=1.-exp(-depth*(.64+depth*.52));
     vec3 haze=fogColor*vec3(.64,.78,.94);
     gl_FragColor.rgb=mix(gl_FragColor.rgb,haze,veil*(.94-.46*altitude));
    #endif
   `);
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

export function slopes(root,material){
 const width=[0,1.2,2.4,3.6,5,7,10,14,19,25,35,48,63,78,91,94];
 const chunks=[],N=Math.ceil(length/4);
 for(let a=0;a<N;a+=115){
  const pos=[],indices=[];
  const end=Math.min(a+115,N);
  for(const n of [-1,1])for(let i=a;i<=end;i++){
   const s=i===N?0:i*length/N,p=point(s);
   for(let j=0;j<width.length;j++){
    const d=(n<0?7.05:8.55)+width[j],v=pos.length/3;
    // Fold the outer skirt down inside the distant massif. It must
    // never reach back across the lane on the inside of a hairpin.
    const rim=12*Math.sin(.028*s+n)+7*Math.sin(.074*s+n);
    const y=bank(s,p,n,d)-smoothstep(d,48+rim,109)*(p.y<92?189:110)-(j===width.length-1?790:0);
    pos.push(p.x+n*d*Math.cos(p.h),y,p.z+n*d*Math.sin(p.h));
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
 const src=await new T.ImageLoader().loadAsync(assetURL('./assets/alpine/valais.png'));
 const canvas=document.createElement('canvas');canvas.width=src.width;canvas.height=src.height;
 const ctx=canvas.getContext('2d');ctx.drawImage(src,0,0);
 const image=ctx.getImageData(0,0,src.width,src.height).data;
 const n=src.width,pitch=28,size=32;
 const x0=24000-pitch*n/2,z0=-pitch*n/2;
 const field=new Float32Array(n*n).fill(1e6),roadDistance=new Float32Array(n*n).fill(Infinity);
 const headroom=new Float32Array(n*n).fill(Infinity);
 const lakeshore=new Uint8Array(n*n);
 // Take the bottom envelope of the valley walls from every road sample.
 // This protects both roads wherever back-to-back bends approach.
 const reach=85;
 for(let s=0;s<length;s+=42){
  const p=point(s),a=Math.round((p.x-x0)/pitch),b=Math.round((p.z-z0)/pitch);
  const dx=Math.cos(p.h)*uphill(s),dz=Math.sin(p.h)*uphill(s);
  const ravine=inside(s,CROSSINGS)>-40;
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
    const bench=p.y<92||s>20100&&s<25700?127:37;
    const e=p.y-bench+(ravine?-86:0)+(d-110)*.18+ramp*ramp*.00032;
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
   if(d<radius)floor[k]=Math.max(floor[k],height-.48*d);
  }
 };
 const {from,to,width,height:lake}=RESERVOIR;
 for(let s=from;s<=to;s+=20){
  const p=point(s),stride=s===from||s===to?20:2*width;
  for(let x=-width;x<=width;x+=stride){
   stamp(p.x+Math.cos(p.h)*x,p.z+Math.sin(p.h)*x,lake+29,235);
  }
 }
 for(const s of RAILWAYS)for(const n of [-1,1]){
  const p=point(s);
  stamp(p.x+Math.cos(p.h)*n*787,p.z+Math.sin(p.h)*n*787,p.y+151,720);
 }
 // Retain the surveyed heights in metres for the atlas. Mark vertices
 // at the reservoir level so hillside trees never take root in water.
 const heights=new Int16Array(n*n);
 const chunks=[];
 for(let j=0;j+size<n;j+=size)for(let i=0;i+size<n;i+=size){
  const pos=[],idx=[],clearance=[];
  for(let b=0;b<=size;b++)for(let a=0;a<=size;a++){
   const k=i+a+(j+b)*n,x=x0+(i+a)*pitch,z=z0+(j+b)*pitch;
   const height=image[k*4]*32+image[k*4+1];
   const relief=12*(hash(i+a,j+b)-.5)+21*fractal(x,z,140)+42*fractal(x,z,410);
   const summit=Math.max(75,(height-1770)*.88);
   const e=field[k];
   // A smooth minimum keeps the eroded ridges visible without a hard
   // rim around the excavated valley.
   const h=Math.max(0,1-Math.abs(summit-e)/435);
   const valley=Math.min(e+13,Math.min(e,summit)-109*h*h+relief+Math.min(0,(height-2870)*.19)*h);
   const fill=floor[k]+relief*.32;
   const y=Math.max(valley,lerp(Math.min(fill,headroom[k]),fill,smoothstep(roadDistance[k],62,134)));
   const v=pos.length/3;
   heights[k]=Math.round(y);
   const shore=lakeshore[k]&&y<lake+4;
   pos.push(x,y,z);clearance.push(shore?0:roadDistance[k]);
   if(a&&b){
    const w=v-size-1;idx.push(w-1,v,w,w-1,v-1,v);
   }
  }
  const mesh=tile(root,material,pos,idx,'Valais');
  mesh.userData.clearance=clearance;mesh.receiveShadow=false;chunks.push(mesh);
 }
 return {chunks,survey:{heights,n,x0,z0,pitch,extent:Math.floor((n-1)/size)*size}};
}

// The very distant peaks use a separate depth range. Their high frequency
// crest stays intact even when the near terrain draw distance is reduced.
export function rangeBackdrop(root,material){
 const count=1440,rows=72,positions=[],index=[];
 function ridge(x,z,size){
  return .5-Math.abs(fractal(x,z,size));
 }
 for(let i=0;i<=count;i++){
  const a=i*Math.PI*2/count;
  for(let j=0;j<=rows;j++){
   const f=j/rows;
   const radius=4270+4410*f;
   const x=radius*Math.sin(a),z=-radius*Math.cos(a);
   const u=x+fractal(x,z,870)*780,v=z+fractal(x,z,990)*720;
   const summit=160+2160*ridge(u,v,2280)+1020*ridge(x,z,780)
      +391*ridge(x,z,243)+169*ridge(x,z,128)+91*ridge(x,z,48)
      +1220*fractal(x,z,3300)+462*Math.sin(5*a+.4);
   const peak=306*ridge(u,v,439)+121*ridge(x,z,101)-132;
   const y=-620+(summit+620+peak)*Math.min(1,(f+.03)*1.39)
     +320*fractal(x,z,1410)+280*fractal(x,z,815);
   const k=positions.length/3;
   positions.push(x,y,z);
   if(i&&j){
    const w=k-rows-1;index.push(w-1,k,w,w-1,k-1,k);
   }
  }
 }
 const mat=material.clone();
 mat.onBeforeCompile=shader=>{
  material.onBeforeCompile(shader);
  shader.fragmentShader=shader.fragmentShader
   .replace('895.+51.','845.+51.')
   .replace('steep+.21*fault','steep+.39*fault')
   .replace('360.,1650.', '60.,2050.')
   .replace('.94-.46*altitude', '.98-.68*altitude');
 };
 const mesh=tile(root,mat,positions,index,'Hautes Alpes');
 mesh.receiveShadow=false;mesh.frustumCulled=false;mesh.renderOrder=50;
 // Each azimuth occupies a contiguous block of indices. Repeat just
 // the index stream so a view across north is still one draw. Compute
 // normals before repeating it to preserve the original vertex weights.
 mesh.layers.disable(1); // outside the 260 m paint probe
 const geometry=mesh.geometry,indices=geometry.index.array;
 const wrapped=new Uint32Array(indices.length*2);
 wrapped.set(indices);wrapped.set(indices,indices.length);
 geometry.setIndex(new T.BufferAttribute(wrapped,1));
 const direction=new T.Vector3(),stride=6*rows;
 return camera=>{
  mesh.position.copy(camera.position);
  direction.set(0,0,-1).applyQuaternion(camera.quaternion);
  drawRidge(geometry,camera,direction,count,stride);
 };
}

// Faceted rock outcrops break up the continuous cut slopes. Bake their
// world positions so the shader's strata line up with the rock underneath.
export function outcrops(root,material,banks){
 const base=new T.IcosahedronGeometry(1,1).getAttribute('position');
 // Reuse one connected topology instead of storing every triangle corner.
 const corners=[],byPoint=new Map(),faces=[];
 for(let i=0;i<base.count;i++){
  const p=[base.getX(i),base.getY(i),base.getZ(i)],k=p.join();
  if(!byPoint.has(k)){byPoint.set(k,corners.length);corners.push(p);}
  faces.push(byPoint.get(k));
 }
 for(let a=0;a<length;a+=440){
  const positions=[],indices=[];
  for(let s=a;s<Math.min(length,a+440);s+=7.5){
   if(inside(s,CROSSINGS)>-120||inside(s,BORES)>0)continue;
   const high=uphill(s);
   if(Math.abs(high)<.3||fractal(s,14,101)<-.08)continue;
   const p=point(s),side=Math.sign(high),c=Math.cos(p.h),u=Math.sin(p.h);
   if(VILLAGES.some(a=>s>=a-24&&s<a+246))continue;
   const h=1.7+hash(34,s*10)*4,d=14+h+hash(23,s*10)*7;
   const y=bank(s,p,side,d)-h*.31;
   const angle=p.h+hash(17,s*10)*.53;
   const co=Math.cos(angle),si=Math.sin(angle);
   const start=positions.length/3,seed=s*10;
   for(let j=0;j<corners.length;j++){
    const [a,b,l]=corners[j],r=h*(.68+.51*hash(j,seed));
    const x=(a*.74+side*b*.27)*r,z=l*r*(.65+hash(115,seed));
    const lip=Math.min(b,.54+.28*hash(448,seed));
    positions.push(p.x+side*d*c+x*co-z*si,y+h*(lip+.25*a+.25*l)*(.7+.52*hash(j+1,seed)),p.z+side*d*u+x*si+z*co);
   }
   for(const j of faces)indices.push(start+j);
  }
  if(positions.length)banks.push(tile(root,material,positions,indices,'Talus'));
 }
}
