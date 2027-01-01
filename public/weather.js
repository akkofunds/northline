import * as T from './assets/three.module.js';
import {BORES,GALLERIES,inside} from './grand-loop.js';
import {TUNNEL_IN,TUNNEL_OUT} from './gp-path.js';

// Shared by the sky, trees, terrain and roadway. Weather is entirely visual.
// In particular the track surface never gives one driver more grip.
export const weatherUniforms={
 wind:{value:.15},weatherTime:{value:0},cloudCover:{value:0},rainAmount:{value:0},
 snowAmount:{value:0},waterFilm:{value:0},mistDensity:{value:0},
 overcastDay:{value:0},directOutput:{value:0},weatherHorizon:{value:new T.Color()},roadExposure:{value:1}
};

const fair={cloud:.0,wind:.17,rain:0,snow:0,fog:0};
const grey={cloud:1,wind:.49,rain:0,snow:0,fog:.00147};
const rain={cloud:1,wind:.68,rain:.71,snow:0,fog:.00205};
const mist={cloud:.84,wind:.06,rain:0,snow:0,fog:.0067};
const snow={cloud:.97,wind:.41,rain:0,snow:1,fog:.00315};
const storm={cloud:1,wind:1.45,rain:1,snow:0,fog:.00365};
const choices={changing:fair,clear:fair,overcast:grey,mist,rain,storm,snow};
const front=[fair,fair,grey,rain,storm,rain,grey,mist,fair];
const clamp=n=>Math.min(1,Math.max(0,n));
const smooth=x=>x*x*(3-2*x);
const fields=Object.keys(fair);

const film=s=>clamp(s.rain*1.28+s.snow*.44+Math.max(0,s.fog-.0015)*31);
const soak=(water,target,dt)=>water+(target-water)*(1-Math.exp(-dt*(target>water?.76:.043)));

// Sample the shared surface history once, including the drying tail. A
// driver joining after a shower sees the same puddles as an early starter.
const quarterSeconds=(front.length-1)*60*4;
function wetCycle(){
 const table=new Float32Array(quarterSeconds+1);
 let wet=0;
 const sample={};
 for(let i=1;i<=quarterSeconds;i++){
  const phase=i/240,k=Math.floor(phase)%(front.length-1);
  const t=smooth(phase%1);
  for(const key of fields)sample[key]=front[k][key]+t*(front[k+1][key]-front[k][key]);
  table[i]=wet=soak(wet,film(sample),.25);
 }
 return table;
}
const roadHistory=wetCycle();
export function forecast(){
 const state={...fair,mode:'changing',wet:0,clock:0};
 function update(dt,instant=false,elapsed=null){
  const shared=elapsed!==null;
  state.clock=shared?elapsed:state.clock+dt;
  const changing=state.mode==='changing';
  // An eight minute front, easing in and out of each stage. Switching
  // presets changes the target even while paused.
  const phase=state.clock/60%(front.length-1),i=Math.floor(phase);
  const a=changing?front[i]:choices[state.mode],b=changing?front[i+1]:a;
  const t=smooth(phase-i),k=shared||instant?1:1-Math.exp(-dt*1.63);
  for(const key of fields)state[key]+=(a[key]+(b[key]-a[key])*t-state[key])*k;
  const target=film(state);
  if(shared&&changing){
   const frame=phase*240,index=Math.floor(frame);
   state.wet=roadHistory[index]+(frame-index)*(roadHistory[index+1]-roadHistory[index]);
  }else state.wet=shared||instant?target:soak(state.wet,target,dt);
  return state;
 }
 function set(mode,instant=false){
  state.mode=Object.hasOwn(choices,mode)?mode:'changing';
  state.clock=0;
  if(instant)update(0,true);
  return state.mode;
 }
 return {state,set,update};
}

// Fade before tunnel portals, including the open-sided avalanche shelters.
// The station is relative to the start of the selected course.
export function exposure(gp,s){
 const depth=gp?Math.min(s-TUNNEL_IN,TUNNEL_OUT-s):Math.max(inside(s,BORES),inside(s,GALLERIES));
 return smooth(clamp((-depth-1)/10));
}

// One camera-centred, world-locked volume. The cell index wraps outside
// the visible radius. No particle objects or uploads during driving.
function precipitation(scene){
 const count=14500;
 const g=new T.InstancedBufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
 g.setIndex([0,1,2,2,1,3]);
 const seeds=new Float32Array(count*4);
 let seed=9551;
 for(let i=0;i<seeds.length;i++)seeds[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
 g.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4));
 const uniforms={...weatherUniforms,velocity:{value:new T.Vector3()},fallTime:{value:0},
  breeze:{value:0},day:{value:1},lean:{value:0}};
 const mat=new T.ShaderMaterial({depthWrite:false,transparent:true,uniforms,
  vertexShader:`
   attribute vec4 seed;
   uniform float rainAmount,snowAmount,fallTime,breeze,day,lean,roadExposure;
   uniform vec3 velocity;
   varying vec2 card;
   varying float opacity,flake;
   void main(){
    flake=step(rainAmount,seed.w*(rainAmount+snowAmount));
    vec3 box=vec3(40.,16.,40.);
    vec3 p=seed.xyz*box-cameraPosition;
    float fall=mix(11.+seed.z*11.,1.1+seed.z*1.68,flake);
    p.y-=fallTime*fall;
    p.xz+=breeze*vec2(2.38,1.1);
    p.xz+=flake*vec2(cos(seed.z*7.+fallTime*1.7),sin(seed.y*19.+fallTime*1.32))*.59;
    p=mod(p+.5*box,box)-.5*box;
    vec3 eye=mat3(viewMatrix)*p;
    float depth=-eye.z;
    float radius=length(p);
    float fade=smoothstep(1.37,3.3,radius)*(1.-smoothstep(13.,19.95,radius))
              *(1.-smoothstep(6.,8.,abs(p.y)))*smoothstep(.36,1.4,depth);
    // A finite shutter gives drops a fine streak along the screen-space
    // relative velocity. Flakes tumble more slowly and catch headlight glow.
    vec3 motion=mat3(viewMatrix)*(vec3(1.7,-fall,.87)-velocity);
    vec2 trail=motion.xy+motion.z*eye.xy/max(.6,depth);
    float speed=length(trail);
    vec2 along=speed>.01?trail/speed:vec2(0.,1.);
    float width=mix(.0027,.018,flake)*(.5+seed.y*.82)+max(depth,0.)*mix(.00045,.00078,flake);
    float run=width+min(.225,speed*mix(.004+.0034*seed.x,.00091,flake));
    eye.xy+=position.y*along*run+position.x*vec2(along.y,-along.x)*width;
    opacity=fade*roadExposure*min(1.,rainAmount+snowAmount)*(.6+.48*seed.z)
      *mix(.139+.048*lean,.78,flake);
    card=position.xy;
    gl_Position=projectionMatrix*vec4(eye,1.);
   }`,
  fragmentShader:`
   varying vec2 card;
   varying float opacity,flake;
   uniform float day;
   void main(){
    float edge=max(0.,1.-dot(card,card));
    gl_FragColor=vec4(mix(vec3(.32,.44,.57),vec3(1.,1.11,1.24),day),edge*opacity);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const drops=new T.Mesh(g,mat);
 drops.name='Precipitation';drops.frustumCulled=false;drops.visible=false;drops.renderOrder=12;
 scene.add(drops);
 function update(s,dt,lean,forward,speed,day,open){
  const intensity=s.rain+s.snow;
  uniforms.fallTime.value+=dt;
  uniforms.breeze.value+=s.wind*dt;
  drops.visible=open>0&&intensity>.005;
  if(!drops.visible)return;
  g.instanceCount=Math.round((lean?6100:count)*(.57+.43*intensity)*(1-.44*s.snow));
  uniforms.velocity.value.copy(forward).multiplyScalar(speed);
  uniforms.day.value=day;uniforms.lean.value=+lean;
 }
 return {update,drops};
}

// Spray lifts from two contact patches. Several expanding layers track the
// grade of the road using the same pose that was submitted for each car.
function tyreSpray(scene){
 const budget=64,geometry=new T.InstancedBufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3));
 geometry.setIndex([0,1,2,2,1,3]);
 const origin=new T.InstancedBufferAttribute(new Float32Array(budget*4),4);
 const heading=new T.InstancedBufferAttribute(new Float32Array(budget*4),4);
 origin.setUsage(T.DynamicDrawUsage);heading.setUsage(T.DynamicDrawUsage);
 geometry.setAttribute('origin',origin);geometry.setAttribute('heading',heading);
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:weatherUniforms,
  vertexShader:`
   attribute vec4 origin,heading;
   uniform float waterFilm,roadExposure,weatherTime;
   varying vec2 card;
   varying float density;
   void main(){
    float speed=clamp((origin.w-9.)*.029,0.,1.);
    float phase=fract(weatherTime*1.84+abs(heading.w));
    vec3 right=vec3(-heading.z,0.,heading.x);
    vec3 p=origin.xyz+right*sign(heading.w)*(.76+phase*.25);
    p-=heading.xyz*(1.5+phase*(2.+speed*4.4));
    p.y+=.16+phase*.59;
    vec3 v=mat3(viewMatrix)*(p-cameraPosition);
    float distanceFade=1.-smoothstep(52.,84.,length(v));
    float radius=(.32+phase*1.44)*(.51+.57*speed);
    v.xy+=position.xy*vec2(radius,radius*.73);
    card=position.xy;
    density=speed*waterFilm*roadExposure*distanceFade*.39*(1.-phase)*smoothstep(0.,.13,phase);
    gl_Position=projectionMatrix*vec4(v,1.);
   }`,
  fragmentShader:`
   varying float density;
   varying vec2 card;
   uniform vec3 weatherHorizon;
   uniform float weatherTime;
   void main(){
    float edge=dot(card,card)+.056*sin(card.x*12.+weatherTime*8.)*cos(card.y*16.);
    gl_FragColor=vec4(weatherHorizon*1.48+vec3(.036),density*(1.-smoothstep(.04,1.,edge)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Tyre spray';mesh.frustumCulled=false;mesh.visible=false;mesh.renderOrder=11;
 scene.add(mesh);
 let count=0;
 function add(p,f,speed,lean){
  if(!(speed>9))return;
  const n=lean?3:5;
  for(let i=0;i<n*2&&count<budget;i++){
   origin.setXYZW(count,p.x,p.y,p.z,speed);
   heading.setXYZW(count++,f.x,f.y,f.z,(i%2?1:-1)*(1+i/(2*n)));
  }
 }
 function update(lean,car,forward,speed,traffic){
  count=0;
  if(weatherUniforms.waterFilm.value*weatherUniforms.roadExposure.value>.07){
   add(car,forward,speed,lean);
   for(const st of traffic.states.values()){
    if(count===budget)break;
    if(st.seen!==traffic.clock||st.t.parked||st.pos.distanceToSquared(car)>84*84)continue;
    add(st.pos,st.fwd,st.t.speed,lean);
   }
  }
  geometry.instanceCount=count;
  mesh.visible=count>0;
  if(count)origin.needsUpdate=heading.needsUpdate=true;
 }
 return {update,mesh};
}

// The bright overcast deck is distinct from rain clouds and evening
// light. Blend it with the same interpolated forecast as wetness and fog.
export function overcastDaylight(state,day){
 const {smoothstep}=T.MathUtils;
 return smoothstep(state.cloud,.74,1)*smoothstep(day,.36,1)*
  (1-smoothstep(state.rain,.01,.62))*(1-state.snow);
}

export function weather(scene,light,traffic){
 const control=forecast(),spray=tyreSpray(scene),draw=precipitation(scene),u=weatherUniforms;
 const hemi=scene.children.find(o=>o.isHemisphereLight);
 const overcast=new T.Color(),haze=new T.Color();
 function update(dt,sky,lean,forward,speed,gp,station,carPosition,elapsed=null){
  const s=control.update(dt,false,elapsed),open=exposure(gp,station),day=sky.levels.day;
  u.weatherTime.value=elapsed??(u.weatherTime.value+dt);
  u.wind.value=s.wind;u.cloudCover.value=s.cloud;u.rainAmount.value=s.rain;
  u.snowAmount.value=s.snow;u.waterFilm.value=s.wet;u.roadExposure.value=open;
  const deck=u.overcastDay.value=overcastDaylight(s,day);
  // Wet weather trades direct sunlight for cool diffuse sky light.
  // Always use the clock's unmodified baselines to avoid feedback.
  light.intensity*=1-s.cloud*(.973-.025*s.rain);
  hemi.intensity=hemi.userData.base*(1+s.cloud*(.86-.5*s.rain));
  // Preserve the silhouettes of the tree line on moonless Live nights.
  // The ACES path loses more shadow detail than the AgX post pass.
  const night=(1-day)*(1+.58*u.directOutput.value);
  overcast.setRGB(.008+.058*night+.53*day+.119*deck,.015+.066*night+.585*day+.041*deck,.03+.083*night+.674*day-.093*deck);
  hemi.color.copy(sky.hemiSky).lerp(overcast,s.cloud*.8);
  const skylight=.051*night*(1-.54*s.cloud);
  hemi.color.r+=skylight*.79;hemi.color.g+=skylight;hemi.color.b+=skylight*1.25;
  scene.environmentIntensity=sky.environment*(1-.52*s.cloud+.54*night);
  const fog=s.fog*(.18+.82*open);
  u.mistDensity.value=fog;
  const thickness=1-.38*s.rain+.51*s.snow;
  haze.setRGB(.01+.234*day+.118*deck,.016+.268*day+.09*deck,.025+.327*day+.048*deck).multiplyScalar(thickness);
  scene.fog.color.copy(sky.fog).lerp(haze,s.cloud);
  u.weatherHorizon.value.copy(scene.fog.color);
  scene.fog.density=Math.hypot(scene.userData.fogDensity*(scene.userData.fogScale||1),fog);
  draw.update(s,dt,lean,forward,speed,day,open);
  spray.update(lean,carPosition,forward,speed,traffic);
 }
 // Precompile both passes behind the course loader. The regular update
 // restores visibility and budgets on the very next frame.
 function warm(){
  for(const mesh of [draw.drops,spray.mesh]){
   if(!mesh.visible){mesh.geometry.instanceCount=1;mesh.visible=true;}
  }
 }
 return {set:control.set,state:control.state,update,warm};
}
