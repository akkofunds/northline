import * as T from 'three';

// A small, tileable turbulence field shared by both tyres. The red and
// green channels advect the denser folds independently as the wake rolls.
function turbulence(){
 const n=128,data=new Uint8Array(n*n*4),field=new Float32Array(data.length);
 let seed=415;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const grid=Float32Array.from({length:n*n},random);
 const fade=t=>t*t*(3-2*t);
 for(let channel=0;channel<4;channel++){
  let gain=.51;
  for(let cells=4;cells<=64;cells*=2){
   const offset=Math.floor(random()*n*n);
   const at=(x,y)=>grid[(offset+(x%cells)+n*(y%cells))%grid.length];
   for(let i=0;i<n;i++){
    const y=i*cells/n,iy=Math.floor(y),v=fade(y-iy);
    for(let j=0;j<n;j++){
     const x=j*cells/n,ix=Math.floor(x),u=fade(x-ix);
     const a=(1-u)*at(ix,iy)+u*at(ix+1,iy),b=(1-u)*at(ix,iy+1)+u*at(ix+1,iy+1);
     field[(i*n+j)*4+channel]+=gain*((1-v)*a+v*b);
    }
   }
   gain*=.52;
  }
 }
 for(let i=0;i<data.length;i++)data[i]=Math.min(255,field[i]*255);
 const texture=new T.DataTexture(data,n,n);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
 texture.generateMipmaps=texture.needsUpdate=true;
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
 for(let i=0;i<count;i++)state.setX(i,2);
 const mat=new T.ShaderMaterial({
  uniforms:{clouds:{value:sharedClouds??=turbulence()},daylight:{value:1}},
  transparent:true,depthWrite:false,
  vertexShader:`
   attribute vec3 source,wake;
   attribute vec4 puff;
   varying vec2 uvSmoke;
   varying vec4 effect;
   varying float viewFade;
   void main(){
    float age=puff.x;
    if(age>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    float strength=puff.y,seed=puff.z,side=puff.w;
    // Alternating low sheets of rubber dust and rising lobes roll out of
    // each contact patch. The initial velocity decays in world space.
    float sheet=1.-step(.32,seed);
    float growth=1.-exp(-2.65*age);
    vec3 centre=source+wake*(1.-exp(-age*4.));
    float swirl=seed*19.+age*5.;
    centre.xz+=growth*vec2(sin(swirl),cos(swirl))*(.27+seed*.76);
    float radius=(.27+growth*(3.3+seed*1.64)+.46*(1.-exp(-38.*age)))*(.66+.46*strength);
    float height=radius*mix(.53+seed*.35,.255,sheet);
    centre.y+=height*.75+age*age*(.35+seed*2.9);
    vec4 view=viewMatrix*vec4(centre,1.);
    // Thin the plume near the chase camera so the road remains readable.
    viewFade=smoothstep(2.4,6.5,-view.z);
    if(viewFade<=.005){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec2 p=position.xy;
    vec3 flow=mat3(viewMatrix)*wake;
    p.x+=p.y*(.24*side+.24*sin(swirl));
    view.xy+=p*vec2(radius*(1.12+.07*abs(flow.x)+.54*sheet),height);
    uvSmoke=position.xy;effect=puff;
    gl_Position=projectionMatrix*view;
   }`,
  fragmentShader:`
   uniform sampler2D clouds;
   uniform float daylight;
   varying vec2 uvSmoke;
   varying vec4 effect;
   varying float viewFade;
   void main(){
    float age=effect.x,strength=effect.y,seed=effect.z,side=effect.w;
    vec2 p=uvSmoke,offset=vec2(seed*5.,seed*15.7);
    // Warp broad lobes before sampling the smaller eddies. Shear pulls
    // the upper edge outwards, leaving strands along the ground.
    vec2 drift=vec2(side*age*.16,-age*.27);
    vec4 curl=texture2D(clouds,p*.37+offset+drift);
    vec2 q=p+(curl.rg-.5)*.86;
    vec2 f=q*.76+(curl.ba-.5)*.28+offset.yx+drift.yx;
    vec4 folds=texture2D(clouds,f);
    vec4 detail=texture2D(clouds,q*vec2(1.7,2.4)+folds.gb*.35+offset+drift);
    float n=.50*curl.b+.32*folds.a+.18*detail.g;
    float limit=max(abs(p.x),abs(p.y));
    float edge=(1.-smoothstep(.66,.997,limit))*smoothstep(-.98,-.63,p.y);
    float cloud=smoothstep(.11,.52,n-.34*dot(q,q)+.22*(detail.b-.45));
    float density=edge*cloud;
    if(density<.008)discard;
    float life=smoothstep(0.,.008,age)*(1.-smoothstep(.29,.99,age));
    // Keep the contact patch visible through the near-side wheel spray.
    float opacity=density*life*(.13+.52*strength)*viewFade*mix(.42,1.,smoothstep(.03,.24,age));
    // Warm sunlit rims above a cooler, shaded core. Uncorrelated noise
    // in the fourth channel cuts wisps across the denser rolling layer.
    float relief=texture2D(clouds,f+vec2(-.027,.055)).a-folds.a;
    float light=clamp(.42+.40*p.y+1.2*(n-.43)+1.05*relief+.36*(detail.r-.5),0.,1.);
    vec3 colour=mix(vec3(.10,.135,.19),vec3(1.,.98,.92),light);
    colour*=mix(vec3(.16,.215,.32),vec3(1.),daylight);
    colour.r+=.22*(1.-daylight)*(1.-smoothstep(0.,.19,age));
    gl_FragColor=vec4(colour,opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=3;mesh.visible=false;scene.add(mesh);
 const feet=[new T.Vector3(),new T.Vector3()],last=feet.map(p=>p.clone()),point=new T.Vector3();
 const wind=new T.Vector3(),right=new T.Vector3();
 let index=0,since=0,heat=0,previous=null,continuing=false;
 const update=(car,matrix,dt,low,night)=>{
  const size=low?136:count;
  if(previous!==car||g.instanceCount!==size){
   for(let i=0;i<count;i++)state.setX(i,2);
   mesh.visible=false;index=0;heat=0;continuing=false;previous=car;g.instanceCount=size;
  }
  const lateral=car.v-car.spec.cgToRear*car.r;
  const sliding=Math.hypot(lateral,.6*Math.max(0,car.spinSpeed));
  const work=car.drift*T.MathUtils.smoothstep(sliding,1.5,9.5);
  heat=T.MathUtils.damp(heat,work,work>heat?8:3.5,dt);
  const emit=heat>.04&&sliding>1.2&&Math.hypot(car.u,car.v)>4;
  if(!emit&&!mesh.visible){continuing=false;return;}
  let live=false;
  for(let i=0;i<size;i++){
   const age=state.getX(i);
   if(age>=1)continue;
   state.setX(i,age+dt/(1.78+.86*state.getZ(i)));live=true;
  }
  if(emit){
   for(let j=0;j<2;j++)feet[j].set((j-.5)*car.spec.track,.085,car.spec.cgToRear).applyMatrix4(matrix);
   if(!continuing||feet[0].distanceToSquared(last[0])>36){
    for(let j=0;j<2;j++)last[j].copy(feet[j]);
    since=0;
   }
   const interval=low ? .039 : .024;
   right.setFromMatrixColumn(matrix,0);
   wind.setFromMatrixColumn(matrix,2).multiplyScalar(-.105*car.u).addScaledVector(right,.072*lateral);
   since+=dt;
   while(since>=interval){
    since-=interval;
    for(let j=0;j<2;j++){
     const side=j*2-1,seed=Math.random();
     point.lerpVectors(last[j],feet[j],1-since/dt);
     source.setXYZ(index,point.x,point.y,point.z);
     point.copy(wind).addScaledVector(right,side*(.56+seed*1.72)).multiplyScalar(.74+.44*Math.random());
     wake.setXYZ(index,point.x,point.y,point.z);
     state.setXYZW(index,since/(1.78+.86*seed),heat,seed,side);
     index=(index+1)%size;live=true;
    }
    source.needsUpdate=wake.needsUpdate=true;
   }
   for(let j=0;j<2;j++)last[j].copy(feet[j]);
  }
  continuing=emit;mesh.visible=live;state.needsUpdate=true;
  mat.uniforms.daylight.value=1-night;
 };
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
  uniforms:{clock:{value:0}},transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,
  vertexShader:`attribute vec3 tread;varying vec3 v;
   void main(){v=tread;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec3 v;uniform float clock;
   void main(){
    float ribs=.7+.3*smoothstep(.04,.1,abs(fract(v.x*2.5)-.5));
    float opacity=v.y*(1.-smoothstep(.6,1.,abs(v.x)))*ribs*(1.-smoothstep(12.,19.,clock-v.z));
    gl_FragColor=vec4(.035,.034,.042,opacity);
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
  const gap=centre.distanceToSquared(prev),link=car===last&&gap<16;
  if(link&&gap<.14)return;
  for(let w=0;w<4;w++){
   const edge=w%2?1:-1;
   tip.set((w<2?-1:1)*car.spec.track*.5+edge*.168,0,car.spec.cgToRear).applyMatrix4(matrix);
   tip.y=track.height(tip.x,tip.z)+.019;
   if(link){
    const i=next*4+(w%2)*2;
    points.setXYZ(i,old[w].x,old[w].y,old[w].z);points.setXYZ(i+1,tip.x,tip.y,tip.z);
    marks.setXYZ(i,edge,fade,time);marks.setXYZ(i+1,edge,.46*strength,time);
    if(w%2){next=(next+1)%capacity;used=Math.min(capacity,used+1);}
   }
   old[w].copy(tip);
  }
  fade=.46*strength;last=car;prev.copy(centre);drawn=time;
  g.setDrawRange(0,used*6);points.needsUpdate=marks.needsUpdate=true;
 };
}
