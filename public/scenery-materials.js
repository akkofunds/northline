import * as THREE from './assets/three.module.js';
import {SECTIONS} from './freeway-layout.js';

// Lambert + per-vertex sRGB tint and glow (self illumination) packed in a
// u8x4 `tint` attribute. `collapse` hides far-ring sections that are being
// drawn by detailed road sections (vertices of those sections collapse to a point).
export function sceneryMaterial(map,{collapse=null,name='scenery'}={}){
 const material=new THREE.MeshLambertMaterial({map});
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nattribute vec4 tint;\nvarying vec4 vTint;\n'+(collapse?'attribute float section;\nuniform float nearLo;\nuniform float nearCount;\n':''))
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvTint=vec4(tint.rgb*tint.rgb*(tint.rgb*.305306+.682171)+.012523*tint.rgb,tint.a*4.);\n'+(collapse?'if(mod(section-nearLo+'+SECTIONS.toFixed(1)+','+SECTIONS.toFixed(1)+')<nearCount)transformed=vec3(0.);\n':''));
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec4 vTint;\n')
   .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb*=vTint.rgb;')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vTint.a;');
  if(collapse)Object.assign(shader.uniforms,collapse);
 };
 material.customProgramCacheKey=()=>name+(collapse?'-far':'');
 return material;
}

function rng(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
// Tileable grey detail texture for terrain and verges (values around 0.8).
export function createDetailTexture(anisotropy=4){
 const size=256,canvas=document.createElement('canvas');canvas.width=canvas.height=size;const ctx=canvas.getContext('2d'),img=ctx.createImageData(size,size),r=rng(91);
 const octave=(cells,seed)=>{const q=rng(seed),g=new Float32Array(cells*cells);for(let i=0;i<g.length;i++)g[i]=q();return (x,y)=>{const fx=x/size*cells,fy=y/size*cells,ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy,sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty),a=g[(iy%cells)*cells+ix%cells],b=g[(iy%cells)*cells+(ix+1)%cells],c=g[((iy+1)%cells)*cells+ix%cells],d=g[((iy+1)%cells)*cells+(ix+1)%cells];return a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy;};};
 const o1=octave(4,1),o2=octave(16,2),o3=octave(64,3);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const n=.34*o1(x,y)+.33*o2(x,y)+.2*o3(x,y)+.13*r(),v=Math.round(255*(.62+.36*n));const i=(y*size+x)*4;img.data[i]=img.data[i+1]=img.data[i+2]=v;img.data[i+3]=255;}
 ctx.putImageData(img,0,0);const t=new THREE.CanvasTexture(canvas);Object.assign(t,{wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping,anisotropy,colorSpace:THREE.NoColorSpace});return t;
}

// Cheap lake: animated ripple normals, fresnel sky reflection and sun glint.
export function waterMaterial(){
 return new THREE.ShaderMaterial({
  fog:true,
  uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{time:{value:0},sunDir:{value:new THREE.Vector3(0,.2,-1)},sunColor:{value:new THREE.Color('#ffc98f')},deep:{value:new THREE.Color('#0d2a33')},skyLow:{value:new THREE.Color('#c9a8a0')},skyHigh:{value:new THREE.Color('#4b6491')},light:{value:1}}]),
  vertexShader:`uniform float time;varying vec3 vWorld;varying vec2 vLocal;
#include <fog_pars_vertex>
void main(){vec4 wp=modelMatrix*vec4(position,1.);vWorld=wp.xyz;vLocal=position.xz;vec4 mvPosition=viewMatrix*wp;gl_Position=projectionMatrix*mvPosition;
#include <fog_vertex>
}`,
  fragmentShader:`uniform float time;uniform vec3 sunDir;uniform vec3 sunColor;uniform vec3 deep;uniform vec3 skyLow;uniform vec3 skyHigh;uniform float light;varying vec3 vWorld;varying vec2 vLocal;
#include <common>
#include <fog_pars_fragment>
void main(){
 vec3 toEye=cameraPosition-vWorld;float dist=length(toEye);vec3 V=toEye/dist;
 vec2 p=vLocal*.05;
 vec2 g=vec2(cos(p.x*1.3+p.y*.4+time*.9),cos(p.y*1.1+p.x*.3-time*.7))*.5+vec2(cos(p.x*3.1-p.y*2.3+time*1.7),cos(p.y*2.7+p.x*1.9-time*1.3))*.25+vec2(cos(p.x*7.3+p.y*5.1-time*2.3),cos(p.y*6.7-p.x*4.9+time*2.1))*.12;
 g*=.09/(1.+dist*.0035);
 vec3 N=normalize(vec3(g.x,1.,g.y));
 float ndv=max(dot(N,V),0.),fres=.02+.98*pow(1.-ndv,5.);
 vec3 R=reflect(-V,N);R.y=abs(R.y);
 vec3 sky=mix(skyLow,skyHigh,smoothstep(0.,.42,R.y));
 float sunAmt=max(dot(R,sunDir),0.);
 sky+=sunColor*(pow(sunAmt,14.)*.5+pow(sunAmt,700.)*9.);
 vec3 col=mix(deep*light,sky*light,fres);
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 #include <fog_fragment>
}`
 });
}

// Additive lamp halos drawn as points; distant lamps keep a minimum size so
// the light chain stays visible across the lake.
export function haloMaterial(){
 return new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  uniforms:{scale:{value:600},minSize:{value:2.2},intensity:{value:1},density:{value:.00025},color:{value:new THREE.Color('#ffc98a')}},
  vertexShader:`attribute float size;uniform float scale;uniform float minSize;uniform float intensity;uniform float density;varying float vFade;
void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float d=max(-mv.z,1.);float px=size*scale/d;gl_PointSize=max(minSize,px);float f=density*d;vFade=intensity*exp(-f*f)*min(1.,px/minSize*.6+.4);gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`uniform vec3 color;varying float vFade;void main(){vec2 c=gl_PointCoord*2.-1.;float r=dot(c,c);if(r>1.)discard;float a=exp(-r*4.5)+.6*exp(-r*28.);gl_FragColor=vec4(color*a*vFade,1.);}`
 });
}
