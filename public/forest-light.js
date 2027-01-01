import {forestImprint} from './forest-imprint.js';
import * as T from './assets/three.module.js';

// A small, world-aligned patch follows the driver. Red stores ambient
// occlusion below crowns. Green extends the cast shadows beyond the
// directional atlas and supplies filtered shadows on integrated GPUs.
const size=256,span=192,texels=size/span,cell=96;
const pixels=new Uint8Array(size*size*2);
const texture=new T.DataTexture(pixels,size,size,T.RGFormat);
texture.magFilter=texture.minFilter=T.LinearFilter;
const centre=new T.Vector2(),sun=new T.Vector2();
const uniforms={woodShade:{value:texture},woodCentre:{value:centre},fullShade:{value:0}};
const key=(i,j)=>i*65536+j;
const clusters=new Map();

let imprint;
export const forestView={canopyMap:{value:null},canopyOrigin:{value:new T.Vector3()},hasCanopy:{value:false}};

// The angular map spans 360 degrees horizontally and 90 vertically.
// Approximate local parallax at the typical distance of a roadside tree.
export const canopyReflection=`
 uniform sampler2D canopyMap;
 uniform vec3 canopyOrigin;
 uniform bool hasCanopy;
 float nearbyTrees(vec3 ray,vec3 site){
  vec3 dir=normalize(ray*22.+(site-canopyOrigin)-vec3(0.,1.1,0.));
  vec2 uvTree=vec2(.5+atan(dir.z,dir.x)*.159155,43./128.+asin(clamp(dir.y,-1.,1.))*.63662);
  return texture2D(canopyMap,uvTree).a*smoothstep(-.29,-.09,dir.y);
 }
`;

export function startWoodland(atlas){
 imprint?.dispose();
 imprint=atlas?.image?forestImprint(atlas.image):null;
 uniforms.woodShade.value=texture;
 forestView.canopyMap.value=imprint?.skyline??null;
 forestView.hasCanopy.value=false;
 clusters.clear();centre.set(Infinity,Infinity);
 return (x,z,h,y=0,broad=false)=>{
  const k=key(Math.floor(x/cell),Math.floor(z/cell));
  let batch=clusters.get(k);
  if(!batch)clusters.set(k,batch=[]);
  const variant=(broad?2:0)+(Math.sin(x*17+z*23)>0?1:0);
  batch.push(x,z,h,y,variant);
 };
}

function stain(x,z,radius,channel,power){
 const r=radius*texels;
 const x0=Math.max(0,Math.ceil(x-r)),x1=Math.min(size-1,Math.floor(x+r));
 const z0=Math.max(0,Math.ceil(z-r)),z1=Math.min(size-1,Math.floor(z+r));
 const inv=1/(r*r);
 for(let j=z0;j<=z1;j++){
  const a=1-(j-z)*(j-z)*inv;
  let p=2*(j*size+x0)+channel;
  for(let i=x0;i<=x1;i++,p+=2){
   const w=a-(i-x)*(i-x)*inv;
   if(w>0)pixels[p]+=(255-pixels[p])*power*w*w*(3-2*w);
  }
 }
}

function reflectTrees(at){
 if(!imprint?.beginPanorama(at))return;
 for(let i=Math.floor((at.x-65)/cell);i<=Math.floor((at.x+65)/cell);i++){
  for(let j=Math.floor((at.z-65)/cell);j<=Math.floor((at.z+65)/cell);j++){
   const batch=clusters.get(key(i,j));
   if(!batch)continue;
   for(let n=0;n<batch.length;n+=5){
    const dx=batch[n]-at.x,dz=batch[n+1]-at.z;
    if(dx*dx+dz*dz<65*65)imprint.reflect(dx,dz,batch[n+3]-at.y-1.1,batch[n+2],batch[n+4]);
   }
  }
 }
 forestView.canopyOrigin.value.copy(at);
 forestView.hasCanopy.value=true;
 imprint.skyline.needsUpdate=true;
}

export function updateWoodLight(at,direction,lean,panorama=lean){
 if(panorama)reflectTrees(at);
 const detailed=lean&&imprint;
 const shade=detailed?imprint.shade:texture;
 uniforms.fullShade.value=lean?1:0;
 const x=Math.round(at.x/24)*24,z=Math.round(at.z/24)*24;
 const scale=-.68/Math.max(.42,direction.y);
 const sx=direction.x*scale,sz=direction.z*scale;
 if(uniforms.woodShade.value===shade&&centre.x===x&&centre.y===z&&Math.abs(sx-sun.x)+Math.abs(sz-sun.y)<.012)return;
 centre.set(x,z);sun.set(sx,sz);
 uniforms.woodShade.value=shade;
 if(detailed)imprint.clear(sx,sz);else pixels.fill(0);
 for(let i=Math.floor((x-184)/cell);i<=Math.floor((x+184)/cell);i++){
  for(let j=Math.floor((z-184)/cell);j<=Math.floor((z+184)/cell);j++){
   const batch=clusters.get(key(i,j));
   if(!batch)continue;
   for(let n=0;n<batch.length;n+=5){
    const u=batch[n]-x,v=batch[n+1]-z,h=batch[n+2];
    if(Math.abs(u)>96+2.3*h||Math.abs(v)>96+2.3*h)continue;
    if(detailed){imprint.cast(u,v,h,batch[n+4]);continue;}
    const a=u*texels+127.5,b=v*texels+127.5;
    // Wider, lighter canopy shade gives way to a compact contact
    // shadow directly below the trunk, even in diffuse overcast light.
    stain(a,b,h*.43,0,.36);
    stain(a,b,Math.min(2.7,Math.max(1.35,h*.143)),0,.995);
    const dx=sx*h*texels,dz=sz*h*texels;
    stain(a+dx,b+dz,h*.38,1,.95);
    stain(a+dx*.65,b+dz*.65,h*.26,1,.67);
   }
  }
 }
 shade.needsUpdate=true;
}

// Evaluate shade at the actual fragment on long road quads. Soft filtering
// keeps the verge, grass blades and road in register as the camera moves.
export function groundLight(shader){
 Object.assign(shader.uniforms,uniforms);
 shader.vertexShader='varying vec2 woodPos;\n'+shader.vertexShader.replace('#include <project_vertex>',`
  #include <project_vertex>
  vec4 treeSurface=vec4(transformed,1.);
  #ifdef USE_INSTANCING
   treeSurface=instanceMatrix*treeSurface;
  #endif
  woodPos=(modelMatrix*treeSurface).xz;
 `);
 shader.fragmentShader='varying vec2 woodPos;uniform vec2 woodCentre;uniform sampler2D woodShade;uniform float fullShade;\n'+shader.fragmentShader
 .replace('#include <lights_fragment_end>',`
  #include <lights_fragment_end>
  {
  vec2 groundUV=woodPos-woodCentre;
  float woodRange=1.-smoothstep(58.,83.,length(woodPos-cameraPosition.xz));
  vec2 forestFilter=texture2D(woodShade,groundUV/192.+.5).rg*woodRange;
  float contact=forestFilter.r;
  float filterSun=forestFilter.g*mix(smoothstep(28.,55.,length(woodPos-cameraPosition.xz)),1.,fullShade);
  reflectedLight.indirectDiffuse*=1.-contact*vec3(.62,.51,.39);
  reflectedLight.directDiffuse*=1.-vec3(.7,.63,.53)*filterSun-.18*contact;
  reflectedLight.directSpecular*=1.-.78*filterSun;
  }
 `);
}
