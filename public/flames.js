import * as THREE from 'three';
import {tips} from './afterfire.js';

// Render a small volume anchored in each tailpipe. Each pixel integrates
// turbulent burning gas along its line of sight, so the flame remains a
// tapered jet when the camera orbits the vehicle.
const geometries=new Map();
function exhaustGeometry(id){
 if(geometries.has(id))return geometries.get(id);
 const tip=tips[id],box=new THREE.BoxGeometry(1,1,1).toNonIndexed();
 // The P1's high, wide outlet has room for a single rising plume.
 const wide=id==='p1',positions=[],origins=[];
 for(const offset of tip.x){
  const vertices=box.attributes.position;
  for(let i=0;i<vertices.count;i++){
   const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i)+.5;
   if(wide)positions.push(x*1.14,y*1.18+.2,z*2.28);
   else positions.push(x*.76,y*.76,z*1.55);
   origins.push(offset,tip.y,tip.z);
  }
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 g.setAttribute('origin',new THREE.Float32BufferAttribute(origins,3));
 geometries.set(id,g);return g;
}

const vertexShader=`
attribute vec3 origin;
varying vec3 p,ray;
varying float outlet;
void main(){
 p=position;
 outlet=origin.x;
 vec4 eye=modelViewMatrix*vec4(p+origin,1.);
 ray=(isOrthographic?vec3(0.,0.,-1.):eye.xyz)*mat3(modelViewMatrix);
 gl_Position=projectionMatrix*eye;
}
`;
// Trilinear lookup replaces eight arithmetic hashes per noise sample.
// All emitters use the same 256 KiB, tileable volume.
let turbulence;
function flowTexture(){
 if(turbulence)return turbulence;
 const data=new Uint8Array(64**3);
 let seed=0x239ff;
 for(let i=0;i<data.length;i++){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  data[i]=seed>>>24;
 }
 const t=turbulence=new THREE.Data3DTexture(data,64,64,64);
 t.format=THREE.RedFormat;t.minFilter=t.magFilter=THREE.LinearFilter;
 t.wrapS=t.wrapT=t.wrapR=THREE.RepeatWrapping;t.needsUpdate=true;
 return t;
}
// Add radiance independently of the bloom mask in the alpha channel.
// Only the incandescent core should qualify for bloom, never the whole box.
const radiance={transparent:true,depthWrite:false,toneMapped:false,
 blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor};
const fragmentShader=`
varying vec3 p,ray;
varying float outlet;
uniform highp sampler3D field;
uniform float age,power,seed,reach,radius,blue,boost,clock,lean,crosswind;
float noise3(vec3 x){return texture(field,x/64.).r-.5;}
void main(){
 bool wide=radius>.08;
 vec3 dir=normalize(ray);
 vec3 inv=1./(dir+vec3(.000001));
 vec3 lo=wide?vec3(-.57,-.39,0.):vec3(-.38,-.38,0.);
 vec3 hi=wide?vec3(.57,.79,2.28):vec3(.38,.38,1.55);
 vec3 edge=max((lo-p)*inv,(hi-p)*inv);
 int steps=lean>.5?15:26;
 float stride=max(0.,min(edge.z,min(edge.x,edge.y)))/float(steps);
 float phase=clock*28.+outlet*77.+seed;
 float pop=(1.-smoothstep(.32,1.,age))*power;
 float drive=max(pop,boost);
 float flicker=.055*sin(phase)+.033*sin(phase*1.87);
 float burst=reach*(.64+.50*pop)*(.47+.53*smoothstep(-.08,.22,age));
 float thrust=wide?1.96:1.02+.25*reach;
 float extent=mix(burst,thrust*(.43+.57*boost),boost)*(1.+flicker);
 float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
 vec3 energy=vec3(0.);
 for(int i=0;i<26;i++){
  if(i>=steps)break;
  vec3 q=p+dir*stride*(float(i)+.22+.56*jitter);
  float t=q.z/max(.02,extent);
  if(t>1.1||t<0.)continue;
  // The slot on the P1 releases a single broad, rising sheet. The
  // narrower round ports spread apart and flicker out of phase.
  vec2 uv=q.xy;
  uv.x-=q.z*(outlet*.145+crosswind*t+.033*t*sin(phase*.67-9.*t));
  uv.y-=q.z*(mix(.046,.023,boost)+t*t*mix(.119,.052,boost)+.014*sin(phase-12.*t));
  uv.x*=wide?mix(.46,.8,smoothstep(.06,.94,t)):1.;
  float jet=radius*(.85+.69*smoothstep(.0,.26,t))+.031*sin(3.14159*t);
  jet*=1.-.51*smoothstep(.25,1.,t);
  float r=length(uv)/jet;
  if(r>2.6)continue;
  vec3 flow=vec3(uv*(wide?13.:19.),q.z*5.7-clock*18.+seed+outlet*11.);
  float eddy=noise3(flow);
  float wave=noise3(flow*2.46+eddy*.52);
  float rough=lean>.5?0.:noise3(flow*5.13+wave*.7);
  float gas=(eddy*.98+.52*wave+.25*rough)*(.39+2.08*t);
  float end=1.-smoothstep(.62,1.06,t-.35*gas);
  float shell=1.-r+gas;
  float hollow=1.-smoothstep(.01,.26,abs(shell-.19));
  float hot=smoothstep(.12,.79,shell)*end;
  float fringe=smoothstep(-.38,.38,shell)*end;
  float detached=smoothstep(.29*age-.14,.33*age+.03,t);
  // A barely blue collar, incandescent core and detached orange tips.
  float collar=1.-smoothstep(.04,.13+.65*blue,t+.055*gas);
  vec3 outer=mix(vec3(1.42,.115,.005),vec3(.14,.38,1.65),collar);
  vec3 centre=mix(vec3(2.38,1.38,.31),vec3(.73,1.50,2.44),collar);
  vec3 fire=outer*(.52*fringe+.29*hollow*end)+centre*hot;
  fire+=vec3(1.6,1.3,1.)*smoothstep(.43,.86,shell)*end*end;
  // Under power, resolve a cool core into pressure bands and let
  // violet and rose tongues peel away along the mixing boundary.
  float cell=.5+.5*cos(t*33.-sin(phase*.28)*.62);
  float filament=1.-smoothstep(.05,.58+.21*cell,r-.36*gas);
  vec3 rim=mix(vec3(.014,.19,1.68),vec3(.78,.071,1.08),smoothstep(.23,.93,t+gas*.2));
  vec3 nitro=rim*(.32*fringe+.23*hollow*end)
   +vec3(.031,.61,1.63)*hot*(.56+.35*cell)
   +vec3(.79,1.36,1.84)*filament*(.62+.73*cell)*end;
  if(wide)nitro+=vec3(.67,.048,.014)*fringe*smoothstep(.51,.96,t);
  energy+=mix(fire*detached,nitro,boost)*stride;
 }
 // Preserve headroom for selective bloom without bleaching neighbouring pipes.
 vec3 c=energy*drive*(wide?3.2:4.2);
 vec3 shoulder=mix(vec3(4.1,3.1,1.92),vec3(1.22,2.7,4.6),boost);
 vec3 rgb=shoulder*(1.-exp(-c/shoulder));
 gl_FragColor=vec4(rgb,.072*smoothstep(.55,1.9,max(rgb.r,rgb.b)));
}
`;
// Diffuse spill on the deck follows the wheel frame. The car body
// can pitch under power without lifting the light off the pavement.
let patch;
function roadLight(uniforms){
 const material=new THREE.ShaderMaterial({
  uniforms,...radiance,
  vertexShader:`varying vec2 v;
   void main(){v=vec2(position.x,-position.y);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v;uniform float spread,intensity,boost,clock;
   void main(){
    vec2 d=vec2(abs(v.x)-spread,v.y*(.63+.10*(1.-boost)));
    float dist=dot(d,d);
    float pool=exp(-dist*3.8)+.52*exp(-dist*14.);
    vec3 hue=mix(vec3(1.,.245,.019),vec3(.034,.235,1.),boost);
    gl_FragColor=vec4(hue*pool*intensity*(.16+.015*sin(clock*48.)),0.);
   }`
 });
 const mesh=new THREE.Mesh(patch??=new THREE.PlaneGeometry(4.8,4.8),material);
 mesh.rotation.x=-Math.PI/2;mesh.visible=false;mesh.renderOrder=1;
 mesh.name='Exhaust spill';mesh.userData.playerEffect=true;
 return mesh;
}

export function exhaust(parent,local=false){
 const root=new THREE.Group();root.name='Exhaust afterfire';parent.add(root);
 const uniforms={field:{value:flowTexture()}};
 for(const key of ['age','power','seed','reach','blue','radius','boost','clock','lean','spread','intensity','crosswind'])uniforms[key]={value:0};
 const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,...radiance});
 const mesh=new THREE.Mesh(exhaustGeometry('bmw'),material);
 mesh.userData.playerEffect=true;mesh.frustumCulled=false;mesh.visible=false;root.add(mesh);
 const light=local?new THREE.PointLight(0xff803b,0,3.6):null;
 if(light)root.add(light);
 else root.matrixAutoUpdate=false;
 const ground=local&&parent.parent?parent.parent:root,spill=roadLight(uniforms);
 ground.add(spill);
 let previous=0,kind=null,age=1,pressure=0;
 return {
  get active(){return mesh.visible;},
  get intensity(){return uniforms.intensity.value;},
  get tip(){return tips[kind];},
  get length(){return THREE.MathUtils.lerp(tips[kind].length,kind==='p1'?1.96:1.02+.25*tips[kind].length,pressure);},
  update(id,packet,dt,matrix,nitro=false,lean=false,lateral=0){
   const tip=tips[id];
   if(matrix){root.matrix.copy(matrix);root.matrixWorldNeedsUpdate=true;}
   if(id!==kind){age=1;previous=pressure=0;kind=id;}
   if(!packet)age=1;
   if(packet&&packet!==previous){
    age=0;uniforms.seed.value=packet%37;
    uniforms.power.value=(packet%256)/255;
   }
   previous=packet;
   pressure=THREE.MathUtils.damp(pressure,nitro?1:0,nitro?23:19,dt);
   if(pressure<.018&&!nitro)pressure=0;
   const flash=age<1?uniforms.power.value*(1-THREE.MathUtils.smoothstep(age,.32,1)):0;
   const strength=uniforms.intensity.value=Math.max(flash,pressure);
   spill.visible=mesh.visible=!!tip&&strength>.012;
   if(!mesh.visible){if(light)light.intensity=0;return;}
   mesh.geometry=exhaustGeometry(id);
   uniforms.reach.value=tip.length;uniforms.blue.value=tip.blue;
   uniforms.radius.value=tip.radius;uniforms.lean.value=lean?1:0;
   uniforms.age.value=Math.min(age,1);
   uniforms.boost.value=pressure;
   uniforms.spread.value=Math.abs(tip.x[0]);
   uniforms.crosswind.value=THREE.MathUtils.clamp(-lateral*.004,-.085,.085);
   uniforms.clock.value=(uniforms.clock.value+dt)%64;
   spill.position.set(0,.049,tip.z+tip.length*.44);
   if(light){
    light.position.set(0,tip.y,tip.z+(id==='p1'?.48:.28));
    light.color.setHex(pressure>.35?0x509cff:0xff8a28);
    light.intensity=(id==='p1'?3.4:2.6)*strength;
   }
   if(age<1)age+=dt/tip.duration;
  },
  dispose(){parent.remove(root);ground.remove(spill);spill.material.dispose();material.dispose();}
 };
}
