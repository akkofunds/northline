import * as T from 'three';
import {forestView,canopyReflection} from './forest-light.js';
import {weatherUniforms} from './weather.js';
import {wetMirror} from './asphalt.js';
import {canopyProbe} from './trees.js';
import {patch,unpatch} from './material-patch.js';

// Keep the filtered HDR environment for diffuse light and broad highlights.
// Sample a separate nearby view for the sharp, moving layer in the clearcoat.
// It contains scenery only, so the paint can never sample its own render target.
const reflection=`
 #ifdef USE_CLEARCOAT
  vec3 eyeDir=normalize(vViewPosition);
  vec3 reflected=inverseTransformDirection(reflect(-eyeDir,clearcoatNormal),viewMatrix);
  vec3 local=textureCube(roadView,reflected).rgb;
  float grazing=pow(1.-max(0.,dot(eyeDir,clearcoatNormal)),4.);
  float gloss=clearcoat*(1.-smoothstep(.08,.51,clearcoatRoughness));
  // Keep the diffuse pigment visible in shadow. The clearcoat is strongest
  // at grazing angles, and almost absent on matte finishes.
  outgoingLight=outgoingLight*(1.-gloss*(.12+.19*grazing))
   +min(local,vec3(4.))*(.103+.42*grazing)*gloss;
 #endif
 #include <opaque_fragment>
`;

// Use the same six faces for the outside glass. Preserve the transmission
// model at normal incidence and let the tree line come through at an angle.
const glassReflection=`
 vec3 viewRay=normalize(vViewPosition);
 vec3 skyRay=inverseTransformDirection(reflect(-viewRay,normal),viewMatrix);
 float rim=pow(1.-clamp(dot(viewRay,normal),0.,1.),3.);
 vec3 skyline=min(vec3(3.),textureCube(roadView,skyRay).rgb);
 outgoingLight=mix(outgoingLight,skyline,.16+.39*rim);
 diffuseColor.a=mix(diffuseColor.a,1.,.08+.42*rim);
 #include <opaque_fragment>
`;

// Millimetre-scale beads stay in panel space as the body turns. Fade the
// meniscus before it falls below a pixel, so distant droplets don't shimmer.
function exteriorFinish(shader,beam){
 shader.uniforms.approachLight=beam;
 shader.uniforms.beadWet=weatherUniforms.waterFilm;
 shader.uniforms.beadSky=weatherUniforms.weatherHorizon;
 shader.vertexShader='varying vec3 beadPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  beadPoint=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
 `);
 shader.fragmentShader='varying vec3 beadPoint;uniform float beadWet;uniform vec3 beadSky,approachLight;\n'+shader.fragmentShader
 .replace('#include <opaque_fragment>',`
  float beamPower=length(approachLight);
  if(beamPower>.001&&gl_FrontFacing){
   vec3 incoming=mat3(viewMatrix)*approachLight/beamPower;
   float incidence=max(0.,dot(incoming,normal));
   vec3 bounce=reflect(-normalize(vViewPosition),normal);
   float reflection=clamp(dot(incoming,bounce),0.,1.);
   float streak=pow(reflection,112.)+.23*pow(reflection,13.);
   vec3 lacquer=diffuseColor.rgb*.135+vec3(.018+.31*streak*(1.-roughnessFactor));
   outgoingLight+=lacquer*vec3(.96,.995,1.06)*incidence*beamPower;
  }
  if(beadWet>.02&&gl_FrontFacing){
   vec3 axis=abs(cross(dFdx(beadPoint),dFdy(beadPoint)));
   vec2 st=72.*(axis.z>max(axis.x,axis.y)?beadPoint.xy:axis.x>axis.y?beadPoint.yz:beadPoint.xz);
   vec3 seed=fract(floor(st).xyx*vec3(.1031,.103,.0973));
   seed+=dot(seed,seed.yzx+33.33);
   vec3 rnd=fract((seed.xxy+seed.yzz)*seed.zyx);
   vec2 p=fract(st)-.5-.53*(rnd.xy-.5);
   float width=max(.015,72.*max(length(dFdx(beadPoint)),length(dFdy(beadPoint))));
   float radius=.075+.145*rnd.z;
   float drop=(1.-smoothstep(radius-.53*width,radius+.53*width,length(p)))
     *(1.-smoothstep(.19,.57,width))*smoothstep(.14,.6,beadWet);
   float glint=exp(-82.*dot(p+vec2(.05,.08),p+vec2(.05,.08)));
   outgoingLight=outgoingLight*(1.-.53*drop)+drop*glint*(beadSky*.63+vec3(.052));
  }
  #include <opaque_fragment>
 `);
}

// Lightweight parallax-corrected horizon for presets without a cube
// camera. The panorama is anchored to the last sampled stand of trees.
function horizonLayer(glass,sky,beam){
 return shader=>{
  Object.assign(shader.uniforms,forestView,sky,{finishSky:weatherUniforms.weatherHorizon,finishCloud:weatherUniforms.cloudCover});
  shader.fragmentShader=canopyReflection+`
   uniform sampler2D finishDome,finishClouds;
   uniform vec3 finishParams,finishSun;
   uniform float finishStorm,finishTime;
   uniform vec3 finishSky;
   uniform float finishCloud;
  `+shader.fragmentShader.replace('#include <opaque_fragment>',`
   if(gl_FrontFacing&&hasCanopy){
    vec3 gaze=normalize(vViewPosition);
    vec3 ray=inverseTransformDirection(reflect(-gaze,normal),viewMatrix);
    vec3 site=cameraPosition-vViewPosition*mat3(viewMatrix);
    float canopy=nearbyTrees(ray,site);
    vec3 skyTint=finishSky*mix(vec3(1.),vec3(.52,.76,1.05),smoothstep(.06,.55,ray.y)*(1.-finishCloud));
    // Reuse the active sky photographs and the sun's azimuth. Clamp the
    // solar disk so it doesn't double up the directional specular lobe.
    if(ray.y>.01){
     float elevation=asin(min(ray.y,1.))*.63662;
     float azimuth=atan(ray.x,-ray.z)*.159155+.5;
     float fade=smoothstep(.01,.16,ray.y);
     if(finishParams.x>.001&&finishCloud<.99){
      float sun=clamp(asin(clamp(finishSun.y,0.,1.))*.63662,.025,.97);
      float v=elevation<sun?elevation*finishParams.y/sun:mix(finishParams.y,1.,(elevation-sun)/(1.-sun));
      vec3 enc=textureLod(finishDome,vec2(azimuth+finishParams.z,v),1.).rgb;
      vec3 light=(exp2(7.*enc)-1.)*.125*(finishParams.y<.25?vec3(1.28,.65,.41):vec3(1.32,1.61,1.84));
      skyTint=mix(skyTint,min(vec3(2.4),light),fade*finishParams.x*(1.-finishCloud));
     }
     if(finishStorm>.5&&finishCloud>.01){
      vec3 enc=textureLod(finishClouds,vec2(azimuth+.238+.00032*finishTime,elevation),1.).rgb;
      vec3 photo=(exp2(7.*enc)-1.)*.125;
      float cloud=dot(photo,vec3(.21,.72,.07));
      skyTint*=mix(1.,.55+1.4*cloud/(1.+cloud),fade*finishCloud);
     }
    }
    skyTint+=vec3(.014,.018,.026)*(1.-smoothstep(.01,.07,finishSky.g));
    vec3 sheen=skyTint*mix(.08,1.,smoothstep(-.07,.09,ray.y))*(1.-.9*canopy);
    float f=pow(1.-clamp(dot(gaze,normal),0.,1.),4.);
    ${glass?`
     outgoingLight=mix(outgoingLight,sheen,.18+.43*f);
     diffuseColor.a=mix(diffuseColor.a,1.,.14+.4*f);
    `:`
     float gloss=1.-smoothstep(.21,.54,roughnessFactor);
     outgoingLight=outgoingLight*(1.-gloss*(.12+.17*f+.27*canopy))+sheen*(.067+.37*f)*gloss;
    `}
   }
   #include <opaque_fragment>
  `);
  exteriorFinish(shader,beam);
 };
}

export class RoadReflections{
 constructor(sky,beam={value:new T.Vector3()}){
  this.view={value:null};
  this.glass=new Set();
  this.paintHorizon=horizonLayer(false,sky,beam);this.glassHorizon=horizonLayer(true,sky,beam);
  const layer=code=>shader=>{
   shader.uniforms.roadView=this.view;
   shader.fragmentShader='uniform samplerCube roadView;\n'+shader.fragmentShader
    .replace('#include <opaque_fragment>',code);
   exteriorFinish(shader,beam);
  };
  this.patch=layer(reflection);this.glaze=layer(glassReflection);
 }
 bind(ride,horizon=false){
  if(this.ride===ride&&this.horizon===horizon)return;
  if(this.ride)for(const m of this.ride.paints)unpatch(m,this.paintKey);
  for(const m of this.glass)unpatch(m,this.glassKey);
  this.glass.clear();
  this.ride=ride;this.horizon=horizon;
  this.paintKey=horizon?'paint-horizon':'road-reflection';
  this.glassKey=horizon?'glass-horizon':'window-reflection';
  if(!ride)return;
  for(const m of ride.paints)patch(m,this.paintKey,horizon?this.paintHorizon:this.patch);
  for(const g of ride.cabin?.glazing||[])for(const m of [].concat(g.outside)){
   if(m.isMeshStandardMaterial&&/^(Window|Windows_alpha|glasswindshiled|glass)$/.test(m.name))this.glass.add(m);
  }
  for(const m of this.glass)patch(m,this.glassKey,horizon?this.glassHorizon:this.glaze);
 }
 configure(root,quality,ride){
  const size=root&&quality.reflections>=256?quality.reflections/2:0;
  if(size!==(this.target?.width||0)){
   wetMirror.wetScenery.value=null;wetMirror.hasWetView.value=false;
   this.target?.dispose();
   this.target=this.camera=this.view.value=null;
   this.dirty=false;
   if(size){
    this.target=new T.WebGLCubeRenderTarget(size,{type:T.HalfFloatType,generateMipmaps:false});
    this.view.value=this.target.texture;
    this.camera=new T.CubeCamera(.35,260,this.target);
    // Layer 1 already includes the sky, tower proxies and lights. Isolate
    // the road from the tower probe and leave close-up shrub meshes out.
    root.traverse(o=>{if(o.isMesh&&o.name!=='Kaze bush'&&!o.userData.closeDetail)o.layers.enable(2);});
    for(const face of this.camera.children){face.layers.set(1);face.layers.enable(2);}
    this.face=0;
    this.dirty=true;
   }
  }
  this.bind(root?ride:null,!!root&&!size);
 }
 render(renderer,scene,centre,ride){
  const camera=this.camera;
  if(!camera){if(this.horizon)this.bind(ride,true);return;}
  this.bind(ride);
  if(camera.coordinateSystem!==renderer.coordinateSystem){
   camera.coordinateSystem=renderer.coordinateSystem;camera.updateCoordinateSystem();
  }
  const previous=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
  // Fill all faces behind the loader. Then spread the work over six frames,
  // keeping a common origin until the entire cube has been refreshed.
  const count=this.dirty||camera.position.distanceToSquared(centre)>6400?6:1;
  if(count===6)this.face=0;
  renderer.shadowMap.autoUpdate=false;canopyProbe.value=true;
  wetMirror.wetScenery.value=null;wetMirror.hasWetView.value=false;
  try{
   if(!this.face){
    camera.position.copy(centre);camera.position.y+=1.08;camera.updateMatrixWorld(true);
   }
   for(let i=0;i<count;i++){
    renderer.setRenderTarget(this.target,this.face);
    renderer.render(scene,camera.children[this.face]);
    this.face=(this.face+1)%6;
   }
   this.dirty=false;
  }finally{
   canopyProbe.value=false;renderer.setRenderTarget(previous);
   wetMirror.wetScenery.value=this.view.value;wetMirror.hasWetView.value=true;
   renderer.shadowMap.autoUpdate=shadows;
  }
 }
}
