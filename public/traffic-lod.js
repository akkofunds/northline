import * as THREE from './assets/three.module.js';
import {rallyBodyUV} from './traffic-paint.js';
import {patch} from './material-patch.js';
// Untextured, vertex-coloured copies of a traffic model for mid and far range.
// Each part's colours are baked from its own texture at its own UVs *before*
// vertices are welded, so welding can never smear the atlas across the body
// (the "rusty" look). Parts are welded separately, paint never merges with
// trim, and the fine level keeps hard edges by welding only similar normals.

const LINEAR=new Float32Array(256).map((_,i)=>{const c=i/255;return c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4);});
const pixelCache=new WeakMap();
// Filtered, downsampled pixels of a texture image (browser only; null in Node).
export function texturePixels(texture,size=256){
 const image=texture?.image;if(!image||typeof document==='undefined')return null;
 if(pixelCache.has(image))return pixelCache.get(image);
 let out=null;
 try{
  const w=Math.max(1,Math.min(size,image.width||size)),h=Math.max(1,Math.min(size,image.height||size)),canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(image,0,0,w,h);
  out={w,h,data:ctx.getImageData(0,0,w,h).data};
 }catch{out=null;}
 pixelCache.set(image,out);return out;
}

// Rally livery: the orange/yellow islands of the atlas are body paint (same
// test as the near-range paint shader, on linear colour).
export const rallyPaintTest=(r,g,b)=>r>=.3&&b<.04;
const GLASS=[.014,.02,.026];

// Flatten one part into per-vertex arrays with baked colour and surface flags.
// part: {geometry, material, wheelCenter?, paint:'all'|'mask'|null, glass?, paintTest?}
export function bakePart(part){
 const g=part.geometry,pos=g.attributes.position,uv=g.attributes.uv,n=pos.count,m=part.material||{};
 let nor=g.attributes.normal;if(!nor){const c=g.clone();c.computeVertexNormals();nor=c.attributes.normal;}
 const px=m.map&&uv?texturePixels(m.map):null,base=m.color||new THREE.Color(1,1,1),flipY=!!m.map?.flipY;
 let mat=null;if(px&&m.map){m.map.updateMatrix?.();const e=m.map.matrix?.elements;if(e&&!(e[0]===1&&e[4]===1&&e[6]===0&&e[7]===0&&e[1]===0&&e[3]===0))mat=e;}
 const glow=m.emissive&&!m.emissiveMap?[m.emissive.r*(m.emissiveIntensity??1),m.emissive.g*(m.emissiveIntensity??1),m.emissive.b*(m.emissiveIntensity??1)]:[0,0,0];
 const gloss=part.paint==='all'||part.glass||(m.metalness??0)>=.5||(m.roughness??1)<=.35?1:0;
 const c=part.wheelCenter||{x:0,y:0,z:0},test=part.paintTest||rallyPaintTest,vc=m.vertexColors?g.attributes.color:null;
 const P=new Float32Array(n*3),N=new Float32Array(n*3),C=new Float32Array(n*3),S=new Uint8Array(n*2),t=[1,1,1];
 for(let i=0;i<n;i++){
  P[i*3]=pos.getX(i)+c.x;P[i*3+1]=pos.getY(i)+c.y;P[i*3+2]=pos.getZ(i)+c.z;N[i*3]=nor.getX(i);N[i*3+1]=nor.getY(i);N[i*3+2]=nor.getZ(i);
  t[0]=t[1]=t[2]=1;
  let u,v;
  if(px){u=uv.getX(i);v=uv.getY(i);if(mat){const a=mat[0]*u+mat[3]*v+mat[6],b=mat[1]*u+mat[4]*v+mat[7];u=a;v=b;}u-=Math.floor(u);v-=Math.floor(v);
   const x=Math.min(px.w-1,Math.floor(u*px.w)),y=Math.min(px.h-1,Math.floor((flipY?1-v:v)*px.h)),o=(y*px.w+x)*4;t[0]=LINEAR[px.data[o]];t[1]=LINEAR[px.data[o+1]];t[2]=LINEAR[px.data[o+2]];}
  let paint=part.paint==='all';if(part.paint==='mask'&&px&&(test(t[0],t[1],t[2])||(test===rallyPaintTest&&t[0]<.3&&rallyBodyUV(u,flipY?1-v:v)))){paint=true;t[0]=t[1]=t[2]=1;}
  if(part.glass){C.set(GLASS,i*3);}
  else if(paint){C[i*3]=C[i*3+1]=C[i*3+2]=1;}
  else{const vr=vc?vc.getX(i):1,vg=vc?vc.getY(i):1,vb=vc?vc.getZ(i):1;C[i*3]=Math.min(1,base.r*t[0]*vr+glow[0]);C[i*3+1]=Math.min(1,base.g*t[1]*vg+glow[1]);C[i*3+2]=Math.min(1,base.b*t[2]*vb+glow[2]);}
  S[i*2]=paint?1:0;S[i*2+1]=paint||gloss?1:0;
 }
 const index=g.index?Uint32Array.from(g.index.array):Uint32Array.from({length:n},(_,i)=>i);
 return {P,N,C,S,index};
}

// Weld one baked part on a grid (cell in metres). Paint never welds to trim
// and glossy surfaces never weld to matte ones, so colour edges stay crisp.
export function weld(src,cell){
 const n=src.P.length/3,map=new Map(),remap=new Int32Array(n),P=[],C=[],S=[],K=[];
 for(let i=0;i<n;i++){
  const x=src.P[i*3],y=src.P[i*3+1],z=src.P[i*3+2];
  const key=(((Math.round(x/cell)+2048)*4096+(Math.round(y/cell)+2048))*4096+(Math.round(z/cell)+2048))*4+src.S[i*2]*2+src.S[i*2+1];
  let id=map.get(key);
  if(id===undefined){id=K.length;map.set(key,id);P.push(0,0,0);C.push(0,0,0);S.push(src.S[i*2],src.S[i*2+1]);K.push(0);}
  P[id*3]+=x;P[id*3+1]+=y;P[id*3+2]+=z;C[id*3]+=src.C[i*3];C[id*3+1]+=src.C[i*3+1];C[id*3+2]+=src.C[i*3+2];K[id]++;remap[i]=id;
 }
 for(let id=0;id<K.length;id++)for(let j=0;j<3;j++){P[id*3+j]/=K[id];C[id*3+j]/=K[id];}
 const index=[];for(let i=0;i<src.index.length;i+=3){const a=remap[src.index[i]],b=remap[src.index[i+1]],c=remap[src.index[i+2]];if(a!==b&&b!==c&&a!==c)index.push(a,b,c);}
 return {P,C,S,index};
}

// Normals with hard edges: each face corner averages only the neighbouring
// faces within the crease angle. Opposite faces of a welded thin shell never
// average together, so nothing turns black.
export function creasedNormals(P,index,creaseDegrees=44){
 const faces=index.length/3,V=P.length/3,F=new Float32Array(faces*3),U=new Float32Array(faces*3),limit=Math.cos(creaseDegrees*Math.PI/180);
 for(let f=0;f<faces;f++){const a=index[f*3]*3,b=index[f*3+1]*3,c=index[f*3+2]*3,ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2];
  const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,l=Math.hypot(x,y,z)||1;F[f*3]=x;F[f*3+1]=y;F[f*3+2]=z;U[f*3]=x/l;U[f*3+1]=y/l;U[f*3+2]=z/l;}
 const start=new Int32Array(V+1);for(const v of index)start[v+1]++;for(let v=0;v<V;v++)start[v+1]+=start[v];
 const fill=start.slice(0,V),list=new Int32Array(index.length);for(let i=0;i<index.length;i++)list[fill[index[i]]++]=i/3|0;
 const N=new Float32Array(index.length*3);
 for(let i=0;i<index.length;i++){const f=i/3|0,v=index[i];let x=0,y=0,z=0;
  for(let k=start[v];k<start[v+1];k++){const g=list[k];if(U[g*3]*U[f*3]+U[g*3+1]*U[f*3+1]+U[g*3+2]*U[f*3+2]>=limit){x+=F[g*3];y+=F[g*3+1];z+=F[g*3+2];}}
  const l=Math.hypot(x,y,z);if(l>0){N[i*3]=x/l;N[i*3+1]=y/l;N[i*3+2]=z/l;}else{N[i*3]=U[f*3];N[i*3+1]=U[f*3+1];N[i*3+2]=U[f*3+2];}}
 return N; // one normal per face corner
}

// Bake, weld and merge parts into one indexed geometry: position, normal,
// color and surface (x = takes the instance paint colour, y = glossy).
export function bakedGeometry(parts,cell){
 const P=[],N=[],C=[],S=[],index=[];
 for(const part of parts){
  const w=weld(part.baked||(part.baked=bakePart(part)),cell*(part.cellScale||1)),corner=creasedNormals(w.P,w.index),seen=new Map();
  for(let i=0;i<w.index.length;i++){const v=w.index[i],nx=corner[i*3],ny=corner[i*3+1],nz=corner[i*3+2];
   // Corners that share a welded vertex and a normal share one output vertex.
   const key=v*4096+(Math.round(nx*7)+8)*256+(Math.round(ny*7)+8)*16+(Math.round(nz*7)+8);let id=seen.get(key);
   if(id===undefined){id=P.length/3;seen.set(key,id);P.push(w.P[v*3],w.P[v*3+1],w.P[v*3+2]);N.push(nx,ny,nz);C.push(w.C[v*3],w.C[v*3+1],w.C[v*3+2]);S.push(w.S[v*2],w.S[v*2+1]);}
   index.push(id);}
 }
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('color',new THREE.Float32BufferAttribute(C,3));g.setAttribute('surface',new THREE.Float32BufferAttribute(S,2));g.setIndex(index);
 g.computeBoundingSphere();return g;
}

// One material for every baked level: vertex colours, the instance colour only
// on paint, glossy paint and glass, matte trim and tyres. Sky reflections are
// kept almost grey: the welded panels are flat, so the orange sunset sun would
// otherwise light whole panels copper on dark cars, which reads as rust.
export function bakedMaterial(){
 const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.28});
 patch(m,'traffic-baked-v2',s=>{
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 surface;\nvarying vec2 vSurface;').replace('#include <color_vertex>',`#include <color_vertex>
 vSurface=surface;
 #ifdef USE_INSTANCING_COLOR
 vColor.rgb=color.rgb*mix(vec3(1.0),instanceColor.rgb,surface.x);
 #endif`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vSurface;').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(.86,roughnessFactor,vSurface.y);').replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor*=vSurface.y;').replace('#include <lights_fragment_maps>',`#include <lights_fragment_maps>
 #if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
 radiance=mix(vec3(dot(radiance,vec3(.2126,.7152,.0722))),radiance,.2);
 #endif`);
 });
 m.name='traffic-baked';return m;
}
export const triangles=g=>(g.index?g.index.count:g.attributes.position.count)/3;
