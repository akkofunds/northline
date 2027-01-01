import * as T from 'three';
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

export class RoadReflections{
 constructor(){
  this.view={value:null};
  this.glass=new Set();
  const layer=code=>shader=>{
   shader.uniforms.roadView=this.view;
   shader.fragmentShader='uniform samplerCube roadView;\n'+shader.fragmentShader
    .replace('#include <opaque_fragment>',code);
  };
  this.patch=layer(reflection);this.glaze=layer(glassReflection);
 }
 bind(ride){
  if(this.ride===ride)return;
  if(this.ride)for(const m of this.ride.paints)unpatch(m,'road-reflection');
  for(const m of this.glass)unpatch(m,'window-reflection');
  this.glass.clear();
  this.ride=ride;
  if(!ride)return;
  for(const m of ride.paints)patch(m,'road-reflection',this.patch);
  for(const g of ride.cabin?.glazing||[])for(const m of [].concat(g.outside)){
   if(m.isMeshStandardMaterial&&/^(Window|Windows_alpha|glasswindshiled|glass)$/.test(m.name))this.glass.add(m);
  }
  for(const m of this.glass)patch(m,'window-reflection',this.glaze);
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
  this.bind(size?ride:null);
 }
 render(renderer,scene,centre,ride){
  const camera=this.camera;
  if(!camera)return;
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
