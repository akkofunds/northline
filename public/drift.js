import * as T from 'three';

// A small, tileable turbulence field shared by both tyres. The red and
// green channels advect the denser folds independently as the wake rolls.
function turbulence(){
 const n=192,data=new Uint8Array(n*n*4),field=new Float32Array(data.length);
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
 const mat=new T.ShaderMaterial({
  uniforms:{clouds:{value:sharedClouds??=turbulence()},daylight:{value:1},sun:{value:new T.Vector3(0,1,0)},origin:{value:new T.Vector3()}},
  transparent:true,depthWrite:false,
  vertexShader:`
   attribute vec3 source,wake;
   attribute vec4 puff;
   uniform vec3 sun,origin;
   varying vec2 uvSmoke,lightUV;
   varying vec4 effect;
   varying float viewFade;
   varying vec3 sight;
   void main(){
    float age=puff.x,strength=puff.y,seed=puff.z,side=puff.w;
    float sheet=1.-step(.27,seed);
    float spread=1.-exp(-4.1*age),burst=1.-exp(-39.*age);
    vec3 centre=source+wake*(1.-exp(-5.*age));
    float swirl=seed*27.+age*4.5;
    centre.xz+=vec2(sin(swirl),cos(swirl))*spread*(.6+seed*.7);
    // A quick, low puff at the contact patch feeds a taller rolling wake.
    float radius=(.30+.97*burst+spread*(2.38+1.32*seed))*(.55+.60*strength);
    float height=radius*mix(.54+seed*.44,.32,sheet);
    centre.y+=height*(.54+.38*spread)+age*age*(.4+seed*2.1);
    vec4 view=viewMatrix*vec4(centre,1.);
    float depth=-view.z;
    // Feather the screen-facing end of the wake. Keep a clear sight
    // line past the chase car while the wake stays solid for followers.
    viewFade=smoothstep(2.35,5.3,depth)*mix(.52,1.,smoothstep(4.6,7.8,depth));
    if(viewFade<.002){gl_Position=vec4(2.,2.,2.,1.);return;}
    vec2 p=position.xy;
    p.x+=p.y*(.18*side+.22*sin(swirl));
    float flow=(mat3(viewMatrix)*wake).x;
    view.xy+=p*vec2(radius*(1.+.095*abs(flow)+.35*sheet),height);
    lightUV=(mat3(viewMatrix)*sun).xy*vec2(.065,.045)+vec2(0.,.034);
    vec3 car=(viewMatrix*vec4(origin,1.)).xyz;
    sight.xy=(view.xy*(car.z/view.z)-car.xy)/vec2(2.65,1.35);
    sight.z=smoothstep(-.68,.5,view.z-car.z);
    uvSmoke=position.xy;effect=puff;
    gl_Position=projectionMatrix*view;
   }`,
  fragmentShader:`
   uniform sampler2D clouds;
   uniform float daylight;
   varying vec2 uvSmoke,lightUV;
   varying vec4 effect;
   varying float viewFade;
   varying vec3 sight;
   void main(){
    float age=effect.x,strength=effect.y,seed=effect.z,side=effect.w;
    vec2 p=uvSmoke,offset=vec2(seed*5.,seed*15.7);
    float edge=1.-smoothstep(.71,1.,max(abs(p.x),abs(p.y)));
    if(edge<.004)discard;
    // Different scales of advected turbulence curl the contour, break it
    // into billows, then peel off fine streaks from the edges.
    vec2 drift=vec2(side*age*.27,-age*.43);
    vec4 flow=texture2D(clouds,p*.36+offset+drift);
    vec2 q=p+(flow.rg-.50)*1.12;
    vec2 f=q*.61+(flow.ba-.5)*.32+offset.yx+drift.yx;
    vec4 folds=texture2D(clouds,f);
    vec4 wisp=texture2D(clouds,q*vec2(1.67,2.2)+folds.gb*.36+offset+drift*1.6);
    float grain=(flow.b-.5)*.44+(folds.a-.5)*.62+(wisp.r-.5)*.24;
    float thickness=.73-.86*dot(q,q)+grain*1.7;
    float cloud=smoothstep(-.14,.52,thickness)*edge;
    if(cloud<.005)discard;
    // Approximate self-shadowing by sampling up-light through the plume.
    float shadow=texture2D(clouds,f+lightUV).a;
    float relief=(folds.a-shadow)*1.17+(wisp.g-.5)*.28;
    float light=clamp(.48+p.y*.51+relief+.19*(1.-cloud)+.4*grain,0.,1.);
    vec3 colour=mix(vec3(.145,.185,.245),vec3(1.14,1.105,1.035),light);
    colour*=mix(vec3(.135,.195,.30),vec3(1.),daylight);
    colour+=vec3(.29,.032,.014)*(1.-daylight)*(1.-smoothstep(.0,.16,age));
    float life=smoothstep(0.,.007,age)*(1.-smoothstep(.36,1.,age));
    float alpha=1.-exp(-cloud*life*(.21+1.31*strength));
    float clarity=1.-.83*sight.z*(1.-smoothstep(.34,1.34,length(sight.xy)));
    float opacity=alpha*clarity*viewFade*mix(.41,1.,smoothstep(.006,.12,age));
    gl_FragColor=vec4(colour,opacity);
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
  heat=T.MathUtils.damp(heat,work,work>heat?8:3.5,dt);
  const emit=heat>.04&&sliding>1.2&&Math.hypot(car.u,car.v)>4;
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
  source.needsUpdate=wake.needsUpdate=state.needsUpdate=true;
  if(matrix){
   mat.uniforms.origin.value.setFromMatrixPosition(matrix);
   mat.uniforms.origin.value.y+=.74;
  }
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
  fragmentShader:`varying vec3 v;varying vec2 spot;uniform float clock;uniform sampler2D grain;
   void main(){
    vec2 grainy=texture2D(grain,spot*.57).rg;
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
