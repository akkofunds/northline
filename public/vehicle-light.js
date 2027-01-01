import * as T from 'three';
import {weatherUniforms} from './weather.js';
import {uploadInstances} from './render-budget.js';

// Accumulate light arriving at the player's car, including traffic behind
// the chase camera. Work in the source car's frame to reject cars in the
// next lane that are facing away, on another deck or past the player.
export function trafficSpill(){
 const sum=new T.Vector3(),direction=new T.Vector3(),beam={value:new T.Vector3()};
 return {
  beam,
  add(pose,source){
   const m=source.elements,p=pose.elements;
   const x=m[12]-p[12],y=m[13]-p[13],z=m[14]-p[14];
   const along=x*m[8]+y*m[9]+z*m[10];
   if(along<2||along>46)return;
   const side=Math.abs(x*m[0]+y*m[1]+z*m[2]);
   const height=Math.abs(x*m[4]+y*m[5]+z*m[6]);
   const spread=1-T.MathUtils.smoothstep(side,.83+.065*along,1.72+.29*along);
   const cutoff=1-T.MathUtils.smoothstep(height,.52,1.52+.03*along);
   const range=(1-T.MathUtils.smoothstep(along,7,46))*T.MathUtils.smoothstep(along,2,5);
   sum.addScaledVector(direction.set(x,y,z).normalize(),range*cutoff*spread);
  },
  finish(dt,level){
   sum.clampLength(0,1.25).multiplyScalar(level);
   if(level>0)beam.value.lerp(sum,1-Math.exp(-dt*17));
   else beam.value.setScalar(0);
   sum.setScalar(0);
  }
 };
}

// Mirror each lamp across its own patch of road. Project the line from
// that virtual light to the viewer onto the deck, then broaden it along
// the viewing direction for the rough aggregate. No screen-space copy.
export function wetLamps(scene,capacity){
 const g=new T.InstancedBufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3));
 g.setIndex([0,1,2,0,2,3]);
 const buffers=[];
 for(const [name,size] of [['source',3],['upHeight',4],['face',3],['tint',3]]){
  const a=new T.InstancedBufferAttribute(new Float32Array(capacity*size),size);
  g.setAttribute(name,a.setUsage(T.DynamicDrawUsage));
  buffers.push(a);
 }
 const [source,upHeight,face,tint]=buffers;
 g.instanceCount=0;
 const mat=new T.ShaderMaterial({
  uniforms:{waterFilm:weatherUniforms.waterFilm,grains:{value:null},fogDensity:{value:0},directOutput:weatherUniforms.directOutput},
  depthWrite:false,transparent:true,blending:T.AdditiveBlending,
  polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-5,
  vertexShader:`
   attribute vec3 source,face,tint;
   attribute vec4 upHeight;
   uniform float fogDensity;
   varying vec3 energy;
   varying vec2 trace,road;
   varying float along;
   void main(){
    vec3 up=normalize(upHeight.xyz);
    vec3 delta=cameraPosition-source;
    float eye=dot(delta,up);
    vec3 planar=delta-up*eye;
    float range=length(planar);
    vec3 ray=planar/max(.001,range);
    float front=smoothstep(.09,.76,dot(ray,face));
    float hit=range*upHeight.w/max(.2,upHeight.w+eye);
    float span=min(13.,min(range*.88,hit*1.76+1.1));
    float reach=position.y*span;
    float spread=.42+.073*reach;
    vec3 point=source+ray*reach+cross(ray,up)*spread*position.x+up*.026;
    float haze=range*fogDensity;
    float falloff=1.-smoothstep(18.,64.,range);
    energy=tint*front*exp(-haze*haze)*falloff*smoothstep(.04,.44,eye);
    trace=vec2(position.x,(reach-hit)/max(.65,hit));
    road=point.xz;along=position.y;
    if(front*falloff<=0.||eye<=0.)point=source;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
   }`,
  fragmentShader:`
   uniform sampler2D grains;
   uniform float waterFilm,directOutput;
   varying vec3 energy;
   varying vec2 trace,road;
   varying float along;
   void main(){
    float grit=texture2D(grains,road*.64).g;
    float islands=texture2D(grains,road*.137).r;
    float x=trace.x+(grit-.37)*.42;
    float weight=exp(-trace.y*trace.y*4.7);
    float strip=1.27*exp(-42.*x*x)+.27*exp(-7.9*x*x);
    float breakup=clamp(.64+7.8*(grit-.37)+3.6*(islands-.36),.06,2.1);
    float shine=strip*weight*breakup*waterFilm*(1.-smoothstep(.71,1.,abs(trace.x)));
    shine*=smoothstep(0.,.09,along)*(1.-smoothstep(.83,1.,along));
    vec3 rgb=energy*shine*.24;
    gl_FragColor=vec4(mix(rgb,sqrt(max(vec3(0.),rgb))*.82,directOutput),1.);
   }`
 });
 const mesh=new T.Mesh(g,mat);
 mesh.userData.playerEffect=true;mesh.name='Lamp reflections on wet pavement';
 mesh.frustumCulled=false;mesh.renderOrder=6;mesh.visible=false;
 scene.add(mesh);
 return {
  mesh,
  reset(){g.instanceCount=0;},
  add(e,x,y,z,d,r,green,b){
   const i=g.instanceCount;
   if(i>=capacity)return;
   source.setXYZ(i,e[0]*x+e[8]*z+e[12],e[1]*x+e[9]*z+e[13],e[2]*x+e[10]*z+e[14]);
   upHeight.setXYZW(i,e[4],e[5],e[6],Math.max(.2,y));
   face.setXYZ(i,e[8]*d,e[9]*d,e[10]*d);
   tint.setXYZ(i,r,green,b);
   g.instanceCount++;
  },
  finish(texture,fog){
   mesh.visible=!!texture&&g.instanceCount>0&&weatherUniforms.waterFilm.value>.015;
   if(!mesh.visible)return;
   mat.uniforms.grains.value=texture;
   mat.uniforms.fogDensity.value=fog;
   for(const a of buffers)uploadInstances(a,g.instanceCount);
  }
 };
}
