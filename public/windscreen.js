import * as T from './assets/three.module.js';
import {patch} from './material-patch.js';
import {weatherUniforms} from './weather.js';

// Anchor beads to the actual glass. The first population gathers then
// trickles down the pane, the second is much finer wind-driven spray.
const rainLens=`
uniform float weatherTime,rainAmount,roadExposure,cabinSpeed;
uniform bool wetLens;
vec3 hashGlass(vec2 grid){
 vec3 seed=fract(vec3(grid.xyx)*vec3(.1031,.1030,.0973));
 seed+=dot(seed,seed.yzx+33.33);
 return fract((seed.xxy+seed.yzz)*seed.zyx);
}
vec2 beads(vec2 pane,float density,float clock,float power,float air){
 vec2 st=pane*density;
 vec3 k=hashGlass(floor(st));
 float age=fract(clock*(.14+.21*k.z)+k.x);
 vec2 offset=fract(st)-.5-(k.xy-.5)*.55;
 float flow=smoothstep(.34,.97,age);
 offset.y+=flow*(.14-air*.24);
 offset.x+=.019*sin(7.*flow+k.z*6.);
 float radius=.034+.076*k.y*k.y;
 offset.y*=1.-(.18+.16*air)*flow;
 offset.x+=offset.y*(k.x-.5)*.27;
 vec2 n=offset/radius;
 float d=dot(n,n);
 float aa=min(.8,fwidth(d)*.34);
 float body=1.-smoothstep(.15,1.12+aa,d);
 float life=smoothstep(.01,.09,age)*(1.-smoothstep(.63,.997,age));
 float alpha=body*life*smoothstep(k.z-.06,k.z+.12,power);
 float highlight=exp(-10.*dot(n-vec2(-.25,.39),n-vec2(-.25,.39)));
 return vec2(alpha,highlight*alpha);
}`;

const weather=`
 float grazingPane=pow(1.-clamp(dot(normal,normalize(vViewPosition)),.0,1.),3.);
 float tint=diffuseColor.a*(.54+.54*grazingPane);
 float rain=rainAmount*roadExposure;
 vec2 lens=vec2(0.);
 if(rain>.002){
  vec3 n=mat3(cabinInverse)*inverseTransformDirection(normal,viewMatrix);
  bool sideGlass=abs(n.x)>.66;
  vec2 pane=sideGlass?vCarLocal.zy:vec2(vCarLocal.x,vCarLocal.y+.67*vCarLocal.z);
  float airflow=smoothstep(1.,43.,abs(cabinSpeed));
  float cleared=1.;
  if(!sideGlass&&vCarLocal.z<-.2){
   // Water builds first outside the swept band by the A-pillars.
   float arc=length(vec2(vCarLocal.x+.045,vCarLocal.y-.54));
   cleared=.26+.74*smoothstep(.56,.73,arc);
  }
  float scale=sideGlass?1.62:1.;
  lens=beads(pane,18.*scale,weatherTime,rain*cleared,airflow);
  lens+=beads(pane+vec2(.71,.08),48.*scale,weatherTime*1.67,rain*cleared*.73,airflow)*(1.-lens.x);
 }
 float glint=lens.y*(.35-.24*lamps);
 if(wetLens){
  // Preserve the scene behind the glass. Reserve the sub-unity alpha
  // range for the lens thickness. Bloom sources use values above one.
  outgoingLight=outgoingLight*tint+glint*.63;
  diffuseColor.a=lens.x*.82;
 }else{
  // Forward-only presets draw in one pass without a framebuffer copy.
  outgoingLight=mix(outgoingLight,vec3(.035,.058,.081)+glint,.78*lens.x);
  diffuseColor.a=tint+.38*lens.x;
 }
 #include <opaque_fragment>
`;

const cabinSpeed={value:0},wetLens={value:false};
export function glassAirflow(speed,ride,post){
 cabinSpeed.value=speed;
 wetLens.value=post&&weatherUniforms.rainAmount.value>.005;
 if(!ride.glass||ride.glassWet===wetLens.value)return;
 ride.glassWet=wetLens.value;
 for(const m of ride.glass)m.blending=ride.glassWet?T.CustomBlending:T.NormalBlending;
}
export function windscreen(ride){
 ride.glass=new Set();
 for(const item of ride.cabin.glazing)for(const m of [].concat(item.inside)){
  if(!m.isMeshPhysicalMaterial||!m.name.endsWith('interior glazing'))continue;
  ride.glass.add(m);
  m.blendSrc=m.blendDst=T.OneFactor;
  m.blendSrcAlpha=T.ZeroFactor;m.blendDstAlpha=T.OneMinusSrcAlphaFactor;
  patch(m,'rain-on-glass',shader=>{
   const {weatherTime,rainAmount,roadExposure}=weatherUniforms;
   Object.assign(shader.uniforms,{weatherTime,rainAmount,roadExposure,cabinSpeed,wetLens});
   shader.fragmentShader=rainLens+shader.fragmentShader.replace('#include <opaque_fragment>',weather);
  });
 }
}

// Resolve the thickness gradient against the already drawn street. Mirrors,
// roof, instruments and pillars occlude the window and retain their sharpness.
export const refraction={
 uniforms:{tDiffuse:{value:null}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;
 varying vec2 vUv;
 void main(){
  vec4 raw=texture2D(tDiffuse,vUv);
  if(raw.a<.996){
   vec2 dx=vec2(1.,0.)/vec2(textureSize(tDiffuse,0));
   vec2 dy=vec2(0.,1.)/vec2(textureSize(tDiffuse,0));
   vec2 gradient=vec2(texture2D(tDiffuse,vUv+dx).a-texture2D(tDiffuse,vUv-dx).a,
                      texture2D(tDiffuse,vUv+dy).a-texture2D(tDiffuse,vUv-dy).a);
   vec2 uv=vUv-gradient*vec2(.021,.04);
   vec3 bent=texture2D(tDiffuse,uv).rgb;
   float edge=clamp(length(gradient),0.,1.);
   raw.rgb=mix(raw.rgb,bent*(.91-.37*edge),smoothstep(.002,.62,1.-raw.a));
   raw.rgb+=vec3(.095,.119,.14)*max(.0,-gradient.y);
   raw.a=1.;
  }
  gl_FragColor=raw;
 }`
};
export function lensActive(){return wetLens.value;}
