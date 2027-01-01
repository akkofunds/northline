import * as T from 'three';
import {weatherUniforms} from './weather.js';

// Bake a seamless density field and its spatial gradient once. A single
// filtered 3D fetch per step supplies both extinction and lighting data.
// The 64³ RGBA8 volume occupies 1 MiB and is shared with nearby drivers.
function turbulence(){
 const n=64,plane=n*n,length=plane*n;
 const density=new Float32Array(length),voxels=new Uint8Array(length*4);
 let seed=9982;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const smooth=x=>x*x*(3-2*x);
 let gain=.43;
 for(let m=4;m<=n;m*=2){
  const grid=Float32Array.from({length:m*m*m},random),scale=m/n;
  const at=(x,y,z)=>grid[(x%m)+m*((y%m)+m*(z%m))];
  for(let z=0;z<n;z++){
   const w=z*scale,k=Math.floor(w),c=smooth(w-k);
   for(let y=0;y<n;y++){
    const v=y*scale,j=Math.floor(v),b=smooth(v-j);
    for(let x=0;x<n;x++){
     const u=x*scale,i=Math.floor(u),a=smooth(u-i);
     const lo=(1-b)*((1-a)*at(i,j,k)+a*at(i+1,j,k))+b*((1-a)*at(i,j+1,k)+a*at(i+1,j+1,k));
     const hi=(1-b)*((1-a)*at(i,j,k+1)+a*at(i+1,j,k+1))+b*((1-a)*at(i,j+1,k+1)+a*at(i+1,j+1,k+1));
     density[x+y*n+z*plane]+=gain*(lo+(hi-lo)*c);
    }
   }
  }
  gain*=.61;
 }
 const h=(x,y,z)=>density[(x&63)+n*(y&63)+plane*(z&63)];
 const grad=d=>Math.max(0,Math.min(255,128+d*500));
 for(let z=0;z<n;z++)for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const i=(x+y*n+z*plane)*4;
  voxels[i]=grad(h(x-1,y,z)-h(x+1,y,z));
  voxels[i+1]=grad(h(x,y-1,z)-h(x,y+1,z));
  voxels[i+2]=grad(h(x,y,z-1)-h(x,y,z+1));
  voxels[i+3]=Math.min(255,h(x,y,z)*255);
 }
 const texture=new T.Data3DTexture(voxels,n,n,n);
 texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping;
 texture.magFilter=texture.minFilter=T.LinearFilter;
 texture.needsUpdate=true;
 return texture;
}

let sharedClouds;
// One draw call, no per-frame allocation. Emit along the actual contact
// paths between rendered frames, including when a device misses a frame.
export function tyreSmoke(scene){
 const count=224,g=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(2,2);
 g.index=quad.index;g.setAttribute('position',quad.attributes.position);
 function field(name,n){
  const attribute=new T.InstancedBufferAttribute(new Float32Array(count*n),n);
  attribute.setUsage(T.DynamicDrawUsage);g.setAttribute(name,attribute);return attribute;
 }
 const source=field('source',3),wake=field('wake',3),state=field('puff',4);
 const neighbours=field('entrainment',1);
 const impulse=new Float32Array(count*3);
 // Mix momentum between nearby parcels emitted by both wheels. A short
 // sliding window in emission order bounds work at high wheel speed.
 function mixWake(live,dt,low){
  const xyz=source.array,vel=wake.array,load=neighbours.array;
  impulse.fill(0,0,live*3);load.fill(0,0,live);
  const share=Math.min(.16,dt*2.8),span=low?4:10;
  for(let i=0;i<live;i++){
   const a=i*3;
   for(let j=Math.max(0,i-span);j<i;j++){
    const b=j*3,dx=xyz[a]-xyz[b],dz=xyz[a+2]-xyz[b+2];
    const r2=dx*dx+dz*dz;
    if(r2>16)continue;
    const weight=(1-r2/16)**2;
    load[i]+=weight;load[j]+=weight;
    for(let k=0;k<3;k++){
     const dv=(vel[b+k]-vel[a+k])*weight*share;
     impulse[a+k]+=dv;impulse[b+k]-=dv;
    }
   }
  }
  for(let i=0;i<live;i++){
   const a=i*3,nearness=load[i],f=1/(1+nearness);
   for(let k=0;k<3;k++)vel[a+k]+=impulse[a+k]*f;
   load[i]=Math.min(1,nearness*(low?.24:.17));
  }
  neighbours.needsUpdate=true;
 }
 const mat=new T.ShaderMaterial({
  uniforms:{clouds:{value:sharedClouds??=turbulence()},daylight:{value:1},sun:{value:new T.Vector3(0,1,0)},
   origin:{value:new T.Vector3()},lean:{value:false},wind:weatherUniforms.wind,rainAmount:weatherUniforms.rainAmount,roadExposure:weatherUniforms.roadExposure},
  transparent:true,depthWrite:false,
  vertexShader:`
   attribute vec3 source,wake;
   attribute float entrainment;
   attribute vec4 puff;
   uniform vec3 origin;
   uniform float wind;
   uniform bool lean;
   varying vec4 effect;
   varying float viewFade,selfShadow;
   varying vec3 centreView,ray,sight,extent;
   void main(){
    float age=puff.x,strength=puff.y,seed=puff.z,side=puff.w;
    float spread=1.-exp(-3.45*age),burst=1.-exp(-45.*age);
    float roll=age*5.6+seed*14.;
    selfShadow=entrainment*smoothstep(.016,.18,age);
    vec3 centre=source+wake*(1.-exp(-4.7*age));
    centre.xz+=spread*vec2(sin(roll)*side,cos(roll))*(.44+seed*.63);
    centre.xz+=wind*age*age*vec2(3.7,1.3);
    centre.y+=selfShadow*spread*(.16+.38*strength);
    // A cool low wake curls around rising columns of hot tyre smoke.
    float column=smoothstep(.12,.8,seed);
    float radius=(.32+.62*burst+spread*(1.82+seed*1.12))*(.52+.64*strength);
    float height=radius*mix(.42,1.19,column);
    centre.y+=height*(.45+.25*spread)+age*age*(.55+2.14*column);
    centreView=(viewMatrix*vec4(centre,1.)).xyz;
    float depth=-centreView.z;
    viewFade=smoothstep(2.45,5.65,depth);
    if(viewFade<.002||strength<.001){gl_Position=vec4(2.,2.,2.,1.);return;}
    extent=vec3(radius,height,radius);
    vec3 v=centreView;
    // Project a conservative bound. The fragment shader intersects the
    // eye ray with the actual volume, including in the side mirrors.
    v.xy+=position.xy*vec2(radius,mix(height,radius,abs(viewMatrix[1].z)))*1.31;
    ray=v;
    vec3 car=(viewMatrix*vec4(origin,1.)).xyz;
    sight.xy=(v.xy*(car.z/v.z)-car.xy)/vec2(2.55,1.38);
    sight.z=smoothstep(-.57,.64,v.z-car.z);
    effect=puff;
    gl_Position=projectionMatrix*vec4(v,1.);
   }`,
  fragmentShader:`
   uniform highp sampler3D clouds;
   uniform vec3 sun;
   uniform float daylight,rainAmount,roadExposure;
   uniform bool lean;
   varying vec4 effect;
   varying float viewFade,selfShadow;
   varying vec3 centreView,ray,sight,extent;
   void main(){
    float age=effect.x,strength=effect.y,seed=effect.z,side=effect.w;
    mat3 toWorld=transpose(mat3(viewMatrix));
    vec3 direction=normalize(toWorld*ray/extent);
    vec3 start=toWorld*(ray-centreView)/extent;
    vec3 closest=start-direction*dot(start,direction);
    float chord=1.-dot(closest,closest);
    if(chord<=0.)discard;
    float span=sqrt(chord);
    vec3 drift=vec3(seed*5.09+age*.18*side,seed*3.6-age*.43,seed*8.71);
    float phase=seed*28.+age*4.6;
    float ca=cos(phase),sa=side*sin(phase);
    mat2 roll=mat2(ca,sa,-sa,ca);
    float opacity=0.,scattered=0.;
    float columnLight=smoothstep(.3,.8,seed);
    int steps=lean?3:7;
    float ds=2.*span/float(steps);
    // Front-to-back integration. Gradients face out of the denser
    // folds. Rotate both the field and the light with the rolling wake.
    vec3 key=sun;key.xy=roll*key.xy;
    for(int i=0;i<7;i++){
     if(i>=steps||opacity>.963)break;
     vec3 p=closest+direction*(ds*(float(i)+.5)-span);
     float boundary=1.-dot(p,p);
     vec3 uv=p;
     uv.xy=roll*uv.xy;
     vec4 f=texture(clouds,drift+uv*.56);
     float density=smoothstep(.01,.68,boundary*.95+(f.a-.52)*2.64-.27)*smoothstep(0.,.19,boundary);
     float glow=.36+.38*p.y+.29*dot((f.rgb-.5)*2.,key)+.24*(1.-density)+.17*columnLight;
     // Light attenuates through the packed middle. Sample up-sun to
     // distinguish the bright rim from the shaded, leeward folds.
     glow-=.18*selfShadow*(1.-smoothstep(-.38,.85,p.y));
     if(!lean&&density>.12){
      float veil=texture(clouds,drift+uv*.56+key*.098).a;
      glow+=.16-.32*smoothstep(.24,.71,veil);
     }
     float absorption=1.-exp(-ds*density*(.46+1.58*strength));
     scattered+=(1.-opacity)*absorption*clamp(glow,0.,1.);
     opacity+=(1.-opacity)*absorption;
    }
    if(opacity<.003)discard;
    vec3 colour=mix(vec3(.085,.128,.19),vec3(1.53,1.62,1.73),smoothstep(.13,.83,scattered/opacity));
    colour*=mix(vec3(.11,.15,.23),vec3(1.),daylight);
    colour+=vec3(.32,.034,.011)*(1.-daylight)*(1.-smoothstep(.0,.19,age));
    float life=smoothstep(.0,.012,age)*(1.-smoothstep(.33,1.,age));
    float clarity=1.-.92*sight.z*(1.-smoothstep(.34,1.23,length(sight.xy)));
    float alpha=life*opacity*clarity*viewFade*mix(.46,1.,smoothstep(.006,.12,age));
    gl_FragColor=vec4(colour,alpha*(1.-.65*rainAmount*roadExposure));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;mesh.name='Tyre smoke';mesh.renderOrder=3;mesh.visible=false;scene.add(mesh);
 const feet=[new T.Vector3(),new T.Vector3()],last=feet.map(p=>p.clone()),point=new T.Vector3();
 const wind=new T.Vector3(),right=new T.Vector3(),tail=new T.Vector3();
 let since=0,heat=0,previous=null,continuing=false;
 g.instanceCount=0;
 const update=(car,matrix,dt,low,night,sun)=>{
  if(previous!==car){
   g.instanceCount=0;heat=0;continuing=false;previous=car;
  }
  const lateral=car.v-car.spec.cgToRear*car.r;
  const sliding=Math.hypot(lateral,.6*Math.max(0,car.spinSpeed));
  const work=car.drift*T.MathUtils.smoothstep(sliding,1.5,11);
  heat=T.MathUtils.damp(heat,work,work>heat?13:3.5,dt);
  const emit=matrix&&heat>.04&&sliding>1.2&&Math.hypot(car.u,car.v)>4;
  // Compact in spawn order. The closest, newest smoke remains on top
  // instead of popping in front of the wake as a ring buffer wraps.
  let live=0;
  for(let i=0;i<g.instanceCount;i++){
   const age=state.getX(i)+dt/(1.74+.76*state.getZ(i));
   if(age>=1)continue;
   if(live!==i){
    source.copyAt(live,source,i);wake.copyAt(live,wake,i);state.copyAt(live,state,i);
   }
   state.setX(live++,age);
  }
  if(emit){
   for(let j=0;j<2;j++)feet[j].set((j-.5)*car.spec.track,.052,car.spec.cgToRear).applyMatrix4(matrix);
   if(!continuing||feet[0].distanceToSquared(last[0])>49){
    for(let j=0;j<2;j++)last[j].copy(feet[j]);
    since=0;
   }
   const interval=low?.039:.024;
   right.setFromMatrixColumn(matrix,0);tail.setFromMatrixColumn(matrix,2);
   // The wake follows the road velocity while the spinning tyres throw
   // fresh smoke behind the rear axle, across the path during a slide.
   wind.copy(tail).multiplyScalar(2.9*heat-.073*car.u).addScaledVector(right,.058*lateral);
   since+=dt;
   while(since>=interval){
    since-=interval;
    if(live+2>count)continue;
    for(let j=0;j<2;j++){
     const side=j*2-1,seed=Math.random();
     point.lerpVectors(last[j],feet[j],1-since/dt);
     source.setXYZ(live,point.x,point.y,point.z);
     point.copy(wind).addScaledVector(right,side*(.71+seed*1.82)).multiplyScalar(.73+.52*Math.random());
     wake.setXYZ(live,point.x,point.y,point.z);
     state.setXYZW(live++,since/(1.74+.76*seed),heat,seed,side);
    }
   }
   for(let j=0;j<2;j++)last[j].copy(feet[j]);
  }
  continuing=emit;g.instanceCount=live;mesh.visible=live>0;
  if(!live)return;
  mixWake(live,dt,low);
  source.needsUpdate=wake.needsUpdate=state.needsUpdate=true;
  if(matrix){
   mat.uniforms.origin.value.setFromMatrixPosition(matrix);
   mat.uniforms.origin.value.y+=.74;
  }
  mat.uniforms.lean.value=low;
  mat.uniforms.daylight.value=1-night;
  if(sun)mat.uniforms.sun.value.copy(sun);
 };
 // The initial buffers contain zero opacity. One instance is enough to
 // upload the noise texture and initialize the pipeline behind the loader.
 update.warm=on=>{mesh.visible=on;g.instanceCount=on?1:0;};
 update.dispose=()=>{scene.remove(mesh);g.dispose();mat.dispose();};
 return update;
}

// A bounded strip of rubber on the circuit. Sample the bank at both edges
// of each tyre so the marks stay stuck to the surface through crests.
export function skidMarks(scene){
 const capacity=960,g=new T.BufferGeometry(),points=new T.BufferAttribute(new Float32Array(capacity*12),3);
 const marks=new T.BufferAttribute(new Float32Array(capacity*12),3);
 const indices=[];
 for(let i=0;i<capacity*4;i+=4)indices.push(i,i+1,i+2,i+2,i+1,i+3);
 g.setIndex(indices);g.setAttribute('position',points);g.setAttribute('tread',marks);
 points.setUsage(T.DynamicDrawUsage);marks.setUsage(T.DynamicDrawUsage);
 const mat=new T.ShaderMaterial({
  uniforms:{clock:{value:0},grain:{value:sharedClouds??=turbulence()}},transparent:true,depthWrite:false,
  side:T.DoubleSide,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-1,
  vertexShader:`attribute vec3 tread;varying vec3 v;varying vec2 spot;
   void main(){spot=position.xz;v=tread;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 v;varying vec2 spot;uniform float clock;uniform highp sampler3D grain;
   void main(){
    vec2 grainy=texture(grain,vec3(spot*.57,.5)).rg;
    float ribs=.69+.31*smoothstep(.03,.16,abs(fract(v.x*2.5+grainy.x*.23)-.5));
    float edge=1.-smoothstep(.52,1.,abs(v.x)+.32*(grainy.y-.5));
    float opacity=v.y*edge*ribs*(.54+.83*grainy.x)*(1.-smoothstep(12.,19.,clock-v.z));
    gl_FragColor=vec4(.012,.011,.014,opacity);
    #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=1;scene.add(mesh);
 const old=Array.from({length:4},()=>new T.Vector3()),tip=new T.Vector3(),centre=new T.Vector3(),prev=new T.Vector3();
 let next=0,used=0,last=null,fade=0,drawn=0;
 return (car,matrix,dt,track)=>{
  const time=mat.uniforms.clock.value+=dt;
  mesh.visible=time-drawn<19&&used>0;
  const strength=car.drift*T.MathUtils.smoothstep(Math.hypot(car.v-car.r*car.spec.cgToRear,car.spinSpeed*.42),2,9);
  if(!track||strength<.025||Math.hypot(car.u,car.v)<5){last=null;return;}
  centre.setFromMatrixPosition(matrix);
  const gap=centre.distanceToSquared(prev),link=car===last&&gap<64;
  if(link&&gap<.14)return;
  for(let w=0;w<4;w++){
   // Sweep across the wheel's actual path. At full lock the axle
   // runs nearly parallel to travel and its own width would vanish.
   const edge=w%2?1:-1,x=(w<2?-1:1)*car.spec.track*.5;
   const u=car.u-car.r*x,v=car.v-car.r*car.spec.cgToRear;
   const span=edge*.162/Math.max(1,Math.hypot(u,v));
   tip.set(x+span*u,0,car.spec.cgToRear+span*v).applyMatrix4(matrix);
   tip.y=track.height(tip.x,tip.z)+.019;
   if(link){
    const i=next*4+(w%2)*2;
    points.setXYZ(i,old[w].x,old[w].y,old[w].z);points.setXYZ(i+1,tip.x,tip.y,tip.z);
    marks.setXYZ(i,edge,fade,time);marks.setXYZ(i+1,edge,.61*strength,time);
    if(w%2){next=(next+1)%capacity;used=Math.min(capacity,used+1);}
   }
   old[w].copy(tip);
  }
  fade=.61*strength;last=car;prev.copy(centre);drawn=time;
  g.setDrawRange(0,used*6);points.needsUpdate=marks.needsUpdate=true;
 };
}
