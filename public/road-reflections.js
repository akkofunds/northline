import * as T from 'three';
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
   +min(local,vec3(4.))*(.075+.33*grazing)*gloss;
 #endif
 #include <opaque_fragment>
`;

export class RoadReflections{
 constructor(){
  this.view={value:null};
  this.patch=shader=>{
   shader.uniforms.roadView=this.view;
   shader.fragmentShader='uniform samplerCube roadView;\n'+shader.fragmentShader
    .replace('#include <opaque_fragment>',reflection);
  };
 }
 bind(ride){
  if(this.ride===ride)return;
  if(this.ride)for(const m of this.ride.paints)unpatch(m,'road-reflection');
  this.ride=ride;
  if(ride)for(const m of ride.paints)patch(m,'road-reflection',this.patch);
 }
 configure(root,quality,ride){
  const size=root&&quality.reflections>=256?quality.reflections/4:0;
  if(size!==(this.target?.width||0)){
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
  renderer.shadowMap.autoUpdate=false;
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
   renderer.setRenderTarget(previous);
   renderer.shadowMap.autoUpdate=shadows;
  }
 }
}
