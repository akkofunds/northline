import {uploadInstances} from './render-budget.js';
import {roadGrain} from './asphalt.js';
import {wetLamps,trafficSpill} from './vehicle-light.js';
import {weatherUniforms} from './weather.js';
import {contactShadows} from './contact-shadow.js';
import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {rallyRoadPaint,pickupPaint,pickupPaintTest} from './traffic-paint.js';
import {mergeGeometries} from './assets/BufferGeometryUtils.js';
import {modelLamps,splitLamps,lampMaterial,lampMesh,lampUniforms,blink,flashes,LAMP,HATCH_LAMPS,SEMI_LAMPS,BMW_LAMPS,AVENTADOR_LAMPS,P1_LAMPS,pickupLamps} from './vehicle-lamps.js';
import {bmwTrafficParts,bmwLampParts} from './bmw-traffic.js';
import {aventadorTrafficParts,aventadorLampParts} from './aventador.js';
import {p1TrafficParts,p1LampParts} from './p1.js';
import {PlateAtlas,plateMaterial,plateGeometry,PLATE_MOUNTS} from './plates.js';
import {bakedGeometry,bakedMaterial,texturePixels} from './traffic-lod.js';
import {basis,deckPoint,frame,shading} from './track.js';
import {streetLitVehicle} from './night-materials.js';
import {KIND} from './traffic-config.js';

// Detail per quality: the set drawn in each distance band (metres from the
// camera), per model [hatch, BMW, pickup, semi, SVJ, P1]. Textured sets near; baked
// sets (colours baked from the textures before welding, so nothing smears)
// further out. Every set is built at load, so switching presets or bands
// never waits for geometry. The three lighter traffic models retain
// their source UVs at passing distance, including on Low. Clustering
// the textured hatch distorted its door seams and tail lamps.
// Number plates are drawn from the plate atlas in the textured sets and the
// near baked ones (near and fine), plain in the far ones (mid and far).
export const TRAFFIC_LOD=Object.freeze({
 low:Object.freeze({bands:Object.freeze([25,70,170]),sets:Object.freeze([['full','fine','mid','far'],['near','fine','mid','far'],['full','fine','mid','far'],['full','fine','mid','far'],['near','fine','mid','far'],['near','fine','mid','far']])}),
 high:Object.freeze({bands:Object.freeze([70,220,500]),sets:Object.freeze([['full','fine','mid','far'],['full','fine','mid','far'],['full','fine','mid','far'],['full','fine','mid','far'],['full','fine','mid','far'],['full','fine','mid','far']])})
});
const PLATE_SETS=['full','near','fine'];
// Baked set resolution: weld cell in metres.
const BAKED={near:.024,fine:.06,mid:.14,far:.32};
// Paint: eight road colours, then the race rivals' and other players' liveries.
export const PALETTE=Object.freeze(['#b9bdbf','#e3e2dc','#272c30','#5d6266','#2e4355','#713a36','#aaa397','#3f4a43','#c8ff2e','#ff5a1f','#2f6bff','#f1f1ee','#c2185b','#111214','#ffc21a','#18c4b8']);
// Body motion: pitch per m/s2 of braking, roll per m/s2 sideways.
const PITCH=[.006,.005,.007,.003,.004,.004],ROLL=[.007,.006,.009,.004,.005,.005];
const WHEEL_RADIUS=[.31,.345,.39,.5,.345,.347];

// The light the lamps cast: camera-facing glow sprites on each lamp (bright
// only from the direction the lamp points) and the pool of headlight on the
// road ahead.
function lampGlow(capacity){
 const g=new THREE.InstancedBufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
 for(const [name,size] of [['aPos',3],['aDir',3],['aColor',4]]){const a=new THREE.InstancedBufferAttribute(new Float32Array(capacity*size),size);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(name,a);}
 g.instanceCount=0;
 const m=new THREE.ShaderMaterial({uniforms:{fogDensity:{value:0},strength:{value:1}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  vertexShader:`attribute vec3 aPos;attribute vec3 aDir;attribute vec4 aColor;uniform float fogDensity;uniform float strength;varying vec2 vUv;varying vec3 vColor;
void main(){vec3 toCam=cameraPosition-aPos;float dist=length(toCam);vec3 v=toCam/max(dist,1e-3);
 float facing=smoothstep(-.25,.65,dot(aDir,v));float fog=exp(-fogDensity*fogDensity*dist*dist);
 // Up close a glow shrinks to about the size of the lamp, so a car alongside
 // shows red lamps rather than red balls; far off it grows to stay visible.
 vec4 mv=viewMatrix*vec4(aPos+v*.25,1.);mv.xy+=position.xy*aColor.a*(1.+dist*.004)*mix(.45,1.,smoothstep(3.,30.,dist));
 gl_Position=projectionMatrix*mv;vUv=position.xy;vColor=aColor.rgb*facing*fog*strength;}`,
  fragmentShader:`varying vec2 vUv;varying vec3 vColor;
void main(){float r2=dot(vUv,vUv);float a=(exp(-r2*10.)+.16*exp(-r2*2.6))*(1.-smoothstep(.8,1.,r2));gl_FragColor=vec4(vColor*a,1.);}`});
 const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=20;mesh.name='traffic-lamp-glow';return mesh;
}
function lightPools(capacity){
 const g=new THREE.InstancedBufferGeometry(),pos=[],index=[];
 for(let j=0;j<=6;j++)for(let i=0;i<=4;i++)pos.push(i/2-1,j/6,0);
 for(let j=0;j<6;j++)for(let i=0;i<4;i++){const a=j*5+i;index.push(a,a+1,a+6,a,a+6,a+5);}
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(index);
 for(const [name,size] of [['aPos',3],['aFwd',3],['aRight',3],['aColor',4]]){const a=new THREE.InstancedBufferAttribute(new Float32Array(capacity*size),size);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(name,a);}
 g.instanceCount=0;
 const m=new THREE.ShaderMaterial({uniforms:{fogDensity:{value:0},strength:{value:1}},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8,
  vertexShader:`attribute vec3 aPos;attribute vec3 aFwd;attribute vec3 aRight;attribute vec4 aColor;uniform float fogDensity;uniform float strength;varying vec2 vUv;varying vec3 vColor;
void main(){float len=aColor.a;vec3 up=normalize(cross(aRight,aFwd));float spread=1.+position.y*len*.2;
 vec3 p=aPos+aRight*position.x*spread+aFwd*position.y*len+up*.035;vec3 toCam=cameraPosition-p;float dist=length(toCam);
 // Seen nearly edge-on (from a car alongside or far down the road) a pool is
 // a thin sliver of lit asphalt: fade it out there, or the additive sliver
 // reads as a glowing bar laid across the road.
 float graze=smoothstep(.06,.3,abs(dot(toCam/max(dist,1e-3),up)));
 gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);vUv=position.xy;vColor=aColor.rgb*exp(-fogDensity*fogDensity*dist*dist)*strength*graze;}`,
  fragmentShader:`varying vec2 vUv;varying vec3 vColor;
void main(){
 // Clamped: with multisampling a varying can land a hair outside the quad,
 // and pow() of a negative number is NaN (a black line along the far edge).
 float y=clamp(vUv.y,0.,1.),x=min(abs(vUv.x),1.);float a=smoothstep(0.,.08,y)*pow(max(1.-y,0.),1.6)*(1.-smoothstep(.35,1.,x));gl_FragColor=vec4(vColor*a,1.);}`});
 const mesh=new THREE.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=5;mesh.name='traffic-light-pools';return mesh;
}
// Where a car is in the street lighting's coordinates (lateral x, shading
// distance, mode).
const SHADE={};

const B={f:[0,0,0],r:[0,0,0],u:[0,0,0]},P={},K={};
export class TrafficRenderer {
 constructor(scene,capacity=190){
  this.scene=scene;this.capacity=capacity;this.palette=PALETTE.map(c=>new THREE.Color(c));this.frustum=new THREE.Frustum();this.viewProj=new THREE.Matrix4();this.sphere=new THREE.Sphere(new THREE.Vector3(),5);
  this.models=[];this.meshes=[];this.lampMeshes=[];this.ready=false;this.bmwReady=false;this.low=false;this.range=1100;this.lamps=1;this.night=1;this.poolLevel=1;this.states=new Map();this.clock=0;
  this.matrix=new THREE.Matrix4();this.hub=new THREE.Matrix4();this.turn=new THREE.Matrix4();this.spin=new THREE.Matrix4();this.white=new THREE.Color(1,1,1);this.eye=new THREE.Vector3();this.custom=new Map();
  this.shadows=contactShadows(scene,capacity);
  this.bands=Array.from({length:6},()=>[[],[],[],[],[],[],[]]);
  this.free=Array.from({length:capacity*2},()=>this.newState());
  this.bakedMaterial=streetLitVehicle(bakedMaterial());
  // Every plate in the traffic comes from one atlas (plates.js); the far
  // baked sets have plain ones.
  this.plates=new PlateAtlas();this.plainPlate=new THREE.MeshStandardMaterial({name:'Plain plate',color:'#e4e4de',roughness:.5,metalness:0});
  this.wet=wetLamps(scene,capacity*4);
  this.spill=trafficSpill();
  this.localLights={matrix:null,signal:0,signalStart:0,t:{braking:false}};
  this.glow=lampGlow(capacity*8);this.pools=lightPools(capacity);scene.add(this.glow,this.pools);
  this.lightEffects=[this.glow,this.pools];
  for(const m of this.lightEffects)m.userData.buffers=Object.values(m.geometry.attributes).filter(a=>a.isInstancedBufferAttribute);
 }
 instanced(geometry,material,{shadows=false,colors=false,plate=false}={}){
  if(geometry.attributes.aInstRoad)geometry=geometry.clone();
  const road=new THREE.InstancedBufferAttribute(new Float32Array(this.capacity*4),4),fwd=new THREE.InstancedBufferAttribute(new Float32Array(this.capacity*3),3);road.setUsage(THREE.DynamicDrawUsage);fwd.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('aInstRoad',road);geometry.setAttribute('aInstFwd',fwd);
  // Plates: the atlas slot of each vehicle's plate.
  if(plate){const slot=new THREE.InstancedBufferAttribute(new Float32Array(this.capacity),1);slot.setUsage(THREE.DynamicDrawUsage);geometry.setAttribute('aPlate',slot);}
  const mesh=new THREE.InstancedMesh(geometry,streetLitVehicle(material),this.capacity);mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=shadows;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);if(colors)mesh.setColorAt(0,this.white);
  this.scene.add(mesh);this.meshes.push(mesh);return mesh;
 }
 // The baked sets; plates: the model's plates ([{geometry}]), baked plain in
 // the far sets (the near ones draw them from the atlas).
 baked(parts,plates=[]){const sets={},plain=this.plainPlates(plates);
  for(const [name,cell] of Object.entries(BAKED))sets[name]=[{mesh:this.instanced(bakedGeometry(PLATE_SETS.includes(name)?parts:parts.concat(plain),cell),this.bakedMaterial,{colors:true}),paint:true}];return sets;}
 plainPlates(plates){return plates.map(p=>({geometry:p.geometry,material:this.plainPlate,paint:null}));}
 // A model's plates ([{geometry, band, wide}], see plateMaterial) added to
 // the sets that draw them from the atlas.
 withPlates(sets,plates){
  const entries=plates.map(p=>({mesh:this.instanced(p.geometry,plateMaterial(this.plates,p),{plate:true}),plate:true}));
  for(const name of PLATE_SETS)if(sets[name])sets[name]=sets[name].concat(entries);
  return sets;
 }
 // Plates of their own for models that came without (PLATE_MOUNTS), both
 // in one geometry.
 mountedPlates(mounts){const parts=mounts.map(m=>plateGeometry(m)),geometry=mergeGeometries(parts);parts.forEach(g=>g.dispose());return [{geometry,band:[0,0,1,1],wide:false}];}
 // A model's lamps: the steady ones (tail, brake, headlights, light guides)
 // drawn for every vehicle near enough, the indicators only for vehicles
 // that are indicating.
 lampSet({geometry,glows},map){
  const [steady,signal]=splitLamps(geometry,role=>role===LAMP.signal),material=lampMaterial(map),set={glows,steady:null,signal:null};geometry.dispose();
  for(const [key,g] of [['steady',steady],['signal',signal]])if(g){const mesh=lampMesh(g,material,this.capacity);mesh.visible=false;this.scene.add(mesh);this.lampMeshes.push(mesh);set[key]=mesh;}
  const heads=glows.filter(g=>g.role===LAMP.head);set.poolZ=heads.length?Math.min(...heads.map(g=>g.pos[2]))+.2:0;
  return set;
 }
 async load(){
  const loader=new GLTFLoader();
  const [rally,pickup,semi]=await Promise.all(['./assets/rally.glb','./assets/pickup.glb','./assets/semi.glb'].map(url=>loader.loadAsync(url)));
  this.loadHatch(rally.scene);this.loadPickup(pickup.scene);this.loadSemi(semi.scene);
  this.ready=true;return this;
 }
 loadHatch(model){
  const collision=[];model.traverse(o=>{if(/^Collision/.test(o.name))collision.push(o);});collision.forEach(o=>o.removeFromParent());
  // Wheel names in the source confirm that the original front points along +Z.
  model.rotation.y=Math.PI;model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());model.scale.multiplyScalar(4.5/size.z);model.updateMatrixWorld(true);
  bounds.setFromObject(model);const center=bounds.getCenter(new THREE.Vector3());model.position.set(-center.x,-bounds.min.y,-center.z);model.updateMatrixWorld(true);
  const wheelGroups=new Map();model.traverse(o=>{if(/^(FL|FR|BL|BR)_\d+$/.test(o.name))wheelGroups.set(o,new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));});
  const full=[],bake=[],lampParts=[];let map=null;
  model.traverse(o=>{if(!o.isMesh)return;const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld);let ancestor=o,wheelCenter=null,front=false;while(ancestor){if(wheelGroups.has(ancestor)){wheelCenter=wheelGroups.get(ancestor);front=/^(FL|FR)_/.test(ancestor.name);break;}ancestor=ancestor.parent;}
   if(wheelCenter)geometry.translate(-wheelCenter.x,-wheelCenter.y,-wheelCenter.z);
   // Its lamps are lenses in the body's texture.
   const body=o.material.name==='Body';if(body&&!wheelCenter){lampParts.push({geometry,material:o.material});map=o.material.map;}
   const material=body?o.material.clone():o.material;if(material.name==='Glass'){material.transparent=true;material.depthWrite=false;material.opacity=.6;material.side=THREE.DoubleSide;}if(material.name!=='Glass'){material.transparent=false;material.opacity=1;material.depthWrite=true;}if(body){rallyRoadPaint(material);material.color.set('#ffffff');material.alphaTest=0;material.metalness=.28;material.roughness=.42;}
   full.push({mesh:this.instanced(geometry,material,{shadows:true,colors:body}),wheelCenter,front,paint:body});
   // The cabin is hidden behind tinted glass beyond the textured range.
   if(material.name!=='Inside')bake.push({geometry,material,wheelCenter,paint:body?'mask':null,glass:material.name==='Glass'});
  });
  const lamps=modelLamps(lampParts,HATCH_LAMPS);if(!lamps.geometry.attributes.position.count)throw Error('Rally lamp lenses not found');
  const plates=this.mountedPlates(PLATE_MOUNTS.hatch);
  this.models[KIND.hatch]={sets:this.withPlates({full,...this.baked(bake,plates)},plates),lamps:this.lampSet(lamps,map)};
 }
 loadPickup(root){
  root.updateMatrixWorld(true);const full=[],bake=[],lampParts=[];let map=null;
  root.traverse(o=>{if(!o.isMesh)return;const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld),material=o.material,glass=material.transparent;
   // Its lamps are drawn in its emissive texture: the lamps light them (the
   // body itself no longer glows, so a lamp can go dark).
   if(!glass&&material.emissiveMap){map=material.emissiveMap;material.emissiveMap=null;material.emissive.set(0);lampParts.push({geometry,material});}
   if(glass){material.depthWrite=false;material.side=THREE.DoubleSide;}else{pickupPaint(material);material.color.set('#ffffff');}
   full.push({mesh:this.instanced(geometry,material,{shadows:!glass,colors:!glass}),paint:!glass});
   bake.push({geometry,material,paint:glass?null:'mask',paintTest:pickupPaintTest,glass});
  });
  const px=map&&texturePixels(map,512),sample=(u,v)=>{u-=Math.floor(u);v-=Math.floor(v);const x=Math.min(px.w-1,Math.floor(u*px.w)),y=Math.min(px.h-1,Math.floor((map.flipY?1-v:v)*px.h)),o=(y*px.w+x)*4;return [px.data[o]/255,px.data[o+1]/255,px.data[o+2]/255];};
  if(!px)throw Error('Pickup lamp texture not readable');
  const plates=this.mountedPlates(PLATE_MOUNTS.pickup);
  this.models[KIND.pickup]={sets:this.withPlates({full,...this.baked(bake,plates)},plates),lamps:this.lampSet(modelLamps(lampParts,pickupLamps(sample)),map)};
 }
 loadSemi(root){
  root.updateMatrixWorld(true);const full=[],bake=[],lampParts=[];let map=null;
  root.traverse(o=>{if(!o.isMesh||/^lamps_(rear|front)$/.test(o.name))return;const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld);
   // Its lamps are the trailer's round lamps and the cab's headlight panels
   // in its texture.
   lampParts.push({geometry,material:o.material});map||=o.material.map;
   full.push({mesh:this.instanced(geometry,o.material,{shadows:true})});bake.push({geometry,material:o.material,paint:null});
  });
  // Its plates are its own, in its texture.
  this.models[KIND.semi]={sets:{full,...this.baked(bake)},lamps:this.lampSet(modelLamps(lampParts,SEMI_LAMPS),map)};
 }
 addBMW(player){
  if(this.bmwReady)return;const full=[],bake=[],plates=[];
  for(const part of bmwTrafficParts(player)){
   // Its plates show each car's own (the atlas), not the model's.
   if(part.plate){plates.push({geometry:part.geometry,...part.plate});continue;}
   const entry={mesh:this.instanced(part.geometry,part.material,{shadows:!part.material.transparent,colors:part.body}),wheelCenter:part.wheelCenter,front:part.front,paint:part.body};
   // The red glass over the tail lamps, as on the player's car.
   if(part.material.transparent)entry.mesh.renderOrder=10;
   full.push(entry);
   if(!/InteriorA|BadgeA/.test(part.material.name))bake.push({geometry:part.geometry,material:part.material,wheelCenter:part.wheelCenter,paint:part.body?'all':null,glass:part.material.transparent&&!part.material.map,cellScale:/Material\.002|disk\.001/.test(part.material.name)?3:part.wheelCenter?1.6:1});
  }
  const {parts,map}=bmwLampParts(player,player);
  this.models[KIND.bmw]={sets:this.withPlates({full,...this.baked(bake,plates)},plates),lamps:this.lampSet(modelLamps(parts,BMW_LAMPS),map)};this.bmwReady=true;
 }
 // Other players' SVJs and P1s, from the rigged model in its own frame
 // (aventador.js, p1.js). Built a step at a time (a frame each), so a driver
 // joining in one never stalls the game; until it is done they show as BMWs.
 addAventador(frame){return this.addRigged(KIND.aventador,frame,{parts:aventadorTrafficParts,lampParts:aventadorLampParts,lamps:AVENTADOR_LAMPS,cabin:/^(InteriorA|SeatBelt)$/});}
 addP1(frame){return this.addRigged(KIND.p1,frame,{parts:p1TrafficParts,lampParts:p1LampParts,lamps:P1_LAMPS,cabin:/^INT?_/,glass:/^(Windows_alpha|Clear_Glass)$/});}
 async addRigged(kind,frame,model){
  this.building||=new Set();if(this.models[kind]||this.building.has(kind))return;this.building.add(kind);const pause=()=>new Promise(r=>setTimeout(r,0));
  try{
   // Taken from the frame at once: the caller may reuse it afterwards.
   const full=[],bake=[],plates=[],sets={},trafficParts=model.parts(frame),{parts,map}=model.lampParts(frame,frame);
   for(const part of trafficParts){
    if(part.plate){plates.push({geometry:part.geometry,...part.plate});continue;}
    const entry={mesh:this.instanced(part.geometry,part.material,{shadows:!part.material.transparent,colors:part.body}),wheelCenter:part.wheelCenter,front:part.front,paint:part.body};
    if(part.material.transparent)entry.mesh.renderOrder=10;
    full.push(entry);
    // The cabin is hidden behind the tinted glass beyond the textured range.
    const glass=model.glass?model.glass.test(part.material.name):part.material.transparent&&!part.material.map;
    if(!model.cabin.test(part.material.name))bake.push({geometry:part.geometry,material:part.material,wheelCenter:part.wheelCenter,paint:part.body?'all':null,glass,cellScale:part.wheelCenter?1.6:1});
   }
   await pause();
   const plain=this.plainPlates(plates);
   for(const [name,cell] of Object.entries(BAKED)){sets[name]=[{mesh:this.instanced(bakedGeometry(PLATE_SETS.includes(name)?bake:bake.concat(plain),cell),this.bakedMaterial,{colors:true}),paint:true}];await pause();}
   const lamps=this.lampSet(modelLamps(parts,model.lamps),map);parts.forEach(p=>p.geometry.dispose());
   this.models[kind]={sets:this.withPlates({full,...sets},plates),lamps};
  }finally{this.building.delete(kind);}
 }
 // Where a vehicle is and how its body sits: on the deck at (s, x), turned by
 // its lane-change heading, pitched by its braking and rolled by the
 // sideways load, all eased like a real suspension.
 place(t,st,dt){
  const kind=t.kind|0,speed=Math.max(0,t.speed||0);frame(t.distance,K);
  const yaw=Number.isFinite(t.psi)?t.psi:Math.atan2(t.vx||0,Math.max(4,speed)),lateral=speed*speed*K.k+(dt>0?((t.vx||0)-st.vx)/dt:0);st.vx=t.vx||0;
  const ease=1-Math.exp(-dt*5);st.pitch+=(Math.max(-.03,Math.min(.035,-(t.acceleration||0)*PITCH[kind]))-st.pitch)*ease;st.roll+=(Math.max(-.05,Math.min(.05,-lateral*ROLL[kind]))-st.roll)*ease;st.yaw=Number.isFinite(t.steer)?yaw:st.yaw+(yaw-st.yaw)*(1-Math.exp(-dt*12));
  st.spin=(st.spin+speed*dt/WHEEL_RADIUS[kind])%(Math.PI*2);st.steer=Number.isFinite(t.steer)?-t.steer:-(Math.atan(2.8*K.k)+st.yaw*1.6);
  basis(t.distance,B,t.x);deckPoint(t.distance,t.x,0,P);
  const f=B.f,r=B.r,u=B.u,cy=Math.cos(st.yaw),sy=Math.sin(st.yaw),cp=Math.cos(st.pitch),sp=Math.sin(st.pitch),cr=Math.cos(st.roll),sr=Math.sin(st.roll);
  const f1x=f[0]*cy+r[0]*sy,f1y=f[1]*cy+r[1]*sy,f1z=f[2]*cy+r[2]*sy,r1x=r[0]*cy-f[0]*sy,r1y=r[1]*cy-f[1]*sy,r1z=r[2]*cy-f[2]*sy;
  const fx=f1x*cp-u[0]*sp,fy=f1y*cp-u[1]*sp,fz=f1z*cp-u[2]*sp,u2x=u[0]*cp+f1x*sp,u2y=u[1]*cp+f1y*sp,u2z=u[2]*cp+f1z*sp;
  const rx=r1x*cr-u2x*sr,ry=r1y*cr-u2y*sr,rz=r1z*cr-u2z*sr,ux=u2x*cr+r1x*sr,uy=u2y*cr+r1y*sr,uz=u2z*cr+r1z*sr;
  st.matrix.set(rx,ux,-fx,P.x,ry,uy,-fy,P.y,rz,uz,-fz,P.z,0,0,0,1);
  shading(t.distance,t.x,SHADE);st.road.set(SHADE.x,SHADE.s,0,SHADE.mode);st.fwd.set(fx,fy,fz);st.pos.set(P.x,P.y,P.z);
 }
 newState(){return {matrix:new THREE.Matrix4(),road:new THREE.Vector4(),fwd:new THREE.Vector3(),pos:new THREE.Vector3()};}
 state(id){
  let st=this.states.get(id);
  if(!st){
   st=this.free.pop()??this.newState();
   st.spin=Math.random()*6;st.pitch=st.roll=st.yaw=st.steer=st.vx=st.seen=st.signal=st.signalStart=st.plate=0;
   this.states.set(id,st);
  }
  return st;
 }
 // Other players' cars wear the paint they chose in the garage ('#rrggbb').
 paintOf(t){if(!t.paint)return this.palette[t.color||0];let c=this.custom.get(t.paint);
  if(!c){if(this.custom.size>=64)this.custom.clear();c=new THREE.Color(t.paint);this.custom.set(t.paint,c);}return c;}
 write(entry,list){
  const mesh=entry.mesh,road=mesh.geometry.attributes.aInstRoad,fwd=mesh.geometry.attributes.aInstFwd,plate=entry.plate?mesh.geometry.attributes.aPlate:null;let i=mesh.count;
  for(const st of list){
   const t=st.t;if(entry.paint)mesh.setColorAt(i,this.paintOf(t));
   this.matrix.copy(st.matrix);let rx=st.road.x,rs=st.road.y,ru=0;
   if(entry.wheelCenter){const c=entry.wheelCenter;this.matrix.multiply(this.hub.makeTranslation(c.x,c.y,c.z));if(entry.front)this.matrix.multiply(this.turn.makeRotationY(st.steer));this.matrix.multiply(this.spin.makeRotationX(-st.spin));rx+=c.x;rs-=c.z;ru=c.y;}
   mesh.setMatrixAt(i,this.matrix);road.setXYZW(i,rx,rs,ru,st.road.w);fwd.setXYZ(i,st.fwd.x,st.fwd.y,st.fwd.z);if(plate)plate.setX(i,st.plate);i++;
  }
  mesh.count=i;uploadInstances(mesh.instanceMatrix,i);uploadInstances(road,i);uploadInstances(fwd,i);
  if(entry.paint)uploadInstances(mesh.instanceColor,i);
  uploadInstances(plate,i);
 }
 // Lamps: one instance per vehicle with its state (braking, indicator side
 // and when it came on; headlights always on).
 writeLamps(mesh,list){
  const state=mesh.geometry.attributes.aLampState;let i=mesh.count;
  for(const st of list){if(i>=this.capacity)break;mesh.setMatrixAt(i,st.matrix);state.setXYZW(i,st.t.braking?1:0,st.signal,st.signalStart,1);i++;}
  mesh.count=i;uploadInstances(mesh.instanceMatrix,i);uploadInstances(state,i);
 }
 // Glows on the lit lamps: headlights at night, tail lamps at night and brake
 // lamps always, indicators while they flash, the M4's light guides.
 lampsFor(st,lamps,reflect=false,own=false){
  if(this.lamps<=0)return;
  const e=st.matrix.elements,g=this.glow.geometry,pos=g.attributes.aPos,dir=g.attributes.aDir,col=g.attributes.aColor,t=st.t,night=this.night;
  const flash=st.signal?blink(this.clock,st.signalStart).on:false;
  for(const L of lamps.glows){
   const flashing=st.signal!==0&&L.side===st.signal&&flashes(L.role);let r,gr,b,size=L.size;
   if(L.role===LAMP.head){if(night<.02)continue;r=5.2*night;gr=4.8*night;b=4.1*night;}
   else if(L.role===LAMP.tail||L.role===LAMP.stopTurn){
    if(flashing){if(!flash)continue;r=4.2;gr=.12;b=.05;size*=.95;}
    else if(t.braking){const k=.45+.55*night;r=4.2*k;gr=.12*k;b=.05*k;size*=.95;}
    else if(night>.02){r=1.25*night;gr=.03*night;b=.015*night;size*=.75;}else continue;}
   else if(L.role===LAMP.stop){if(!t.braking)continue;const k=.45+.55*night;r=4.2*k;gr=.12*k;b=.05*k;size*=.8;}
   else if(flashing){if(!flash)continue;const k=.6+.4*night;r=3.4*k;gr=.75*k;b=0;size*=.8;}
   else if(L.role===LAMP.drl){const k=.2+.8*night;r=1.1*k;gr=.28*k;b=0;size*=.7;}
   else if(L.role===LAMP.blade){const k=.25+.75*night;r=1.3*k;gr=1.25*k;b=1.15*k;size*=.6;}
   else if(L.role===LAMP.park&&night>.02){r=.9*night;gr=.22*night;b=0;size*=.6;}
   else continue;
   const [x,y,z]=L.pos;
   if(reflect)this.wet.add(e,x,y,z,L.dir[2],r,gr,b);
   if(own)continue;
   const n=g.instanceCount;if(n>=pos.count)return;
   pos.setXYZ(n,e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]);
   const d=L.dir[2];dir.setXYZ(n,e[8]*d,e[9]*d,e[10]*d);col.setXYZW(n,r,gr,b,size);g.instanceCount=n+1;
  }
  if(own)return;
  const p=this.pools.geometry,n=p.instanceCount;if(n>=p.attributes.aPos.count||!lamps.poolZ)return;const z=lamps.poolZ;
  p.attributes.aPos.setXYZ(n,e[8]*z+e[12],e[9]*z+e[13],e[10]*z+e[14]);p.attributes.aFwd.setXYZ(n,-e[8],-e[9],-e[10]);p.attributes.aRight.setXYZ(n,e[0]*1.25,e[1]*1.25,e[2]*1.25);
  p.attributes.aColor.setXYZW(n,.3,.27,.22,z<-6?20:16);p.instanceCount=n+1;
 }
 // During the hidden loading frames submit one instance of each active
 // quality's near body. Otherwise a rare model's first overtake can
 // compile a whole set of paint, depth and cabin shaders during play.
 warmBodies(){
  const tier=this.low?TRAFFIC_LOD.low:TRAFFIC_LOD.high;
  for(let i=0;i<this.models.length;i++){
   const model=this.models[i];
   if(!model)continue;
   for(const {mesh} of model.sets[tier.sets[i][0]]){
    if(mesh.count)continue;
    mesh.count=1;mesh.visible=true;
   }
  }
 }
 // list: vehicles to draw ({id, kind, color, distance, x, vx, speed,
 // acceleration, braking, signal}); camera: the view, for culling and detail.
 update(list,dt,camera,fogDensity=0,rear=null,pose=null,lights=null,brake=false,signal=null){
  if(!this.ready)return;this.clock+=dt;camera.updateMatrixWorld();camera.getWorldPosition(this.eye);
  this.frustum.setFromProjectionMatrix(this.viewProj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const lod=this.low?TRAFFIC_LOD.low:TRAFFIC_LOD.high,[near,mid,far]=lod.bands,lists=this.bands;
  for(const bands of lists)for(const group of bands)group.length=0;
  const wet=weatherUniforms.waterFilm.value>.015;
  this.wet.reset();
  if(wet&&pose&&lights){
   const local=this.localLights;
   local.matrix=pose;local.t.braking=brake;
   local.signal=signal?.side||0;local.signalStart=signal?.start||0;
   this.lampsFor(local,lights,true,true);
  }
  this.shadows.reset();
  this.glow.geometry.instanceCount=0;this.pools.geometry.instanceCount=0;
  for(const t of list){
   let kind=t.kind|0;if((kind===KIND.aventador||kind===KIND.p1)&&!this.models[kind])kind=KIND.bmw;if(kind===KIND.bmw&&!this.bmwReady)kind=KIND.hatch;if(!this.models[kind])continue;
   const st=this.state(t.id);st.t=t;st.seen=this.clock;this.place(t,st,dt);
   // The indicator flashes from the moment it comes on.
   const signal=Math.sign(t.signal||0);if(signal!==st.signal){st.signal=signal;st.signalStart=this.clock;}
   const d=st.pos.distanceToSquared(this.eye);if(d>this.range*this.range)continue;
   this.sphere.center.copy(st.pos);this.sphere.center.y+=1.2;this.sphere.radius=(kind===KIND.semi?8.6:3.4);
   const visible=this.frustum.intersectsSphere(this.sphere);
   // Lamps and their light on the road show even when the body is off screen.
   if(!t.parked){
    if(pose&&this.night>.01&&d<60*60)this.spill.add(pose,st.matrix);
    this.lampsFor(st,this.models[kind].lamps,wet&&d<64*64);
   }
   if(!visible&&!(rear&&d<180*180&&rear.intersectsSphere(this.sphere)))continue;
   st.plate=this.plates.slotFor(t);
   if(this.low||d<165*165)this.shadows.add(kind,B,st.yaw,P);
   // Preserve the grille, paint and lamps of following cars at close
   // range. The extra full-detail set is visible only in the rear feed.
   const level=visible?(d<near*near?0:d<mid*mid?1:d<far*far?2:3):(!this.low&&d<25*25?0:d<42*42?1:2);
   // Even on Low, keep other players' textured paint and plates close up.
   const full=visible&&this.low&&t.player&&d<45*45;
   lists[kind][full?6:level].push(st);
   if(level<2&&!t.parked){lists[kind][4].push(st);if(signal)lists[kind][5].push(st);}
  }
  this.shadows.finish();
  this.wet.finish(roadGrain(),fogDensity);
  this.spill.finish(dt,pose?this.night:0);
  for(const [id,st] of this.states)if(this.clock-st.seen>2){st.t=null;this.free.push(st);this.states.delete(id);}
  for(const mesh of this.meshes)mesh.count=0;for(const mesh of this.lampMeshes)mesh.count=0;
  for(let m=0;m<this.models.length;m++){
   const model=this.models[m];if(!model)continue;
   for(let level=0;level<4;level++){const l=lists[m][level];if(l.length)for(const entry of model.sets[lod.sets[m][level]])this.write(entry,l);}
   // The lamps themselves up to the textured range; beyond it, their glow.
   if(lists[m][6].length)for(const entry of model.sets.full)this.write(entry,lists[m][6]);
   const near=lists[m][4],indicating=lists[m][5],lamps=model.lamps;
   if(lamps.steady&&near.length)this.writeLamps(lamps.steady,near);
   if(lamps.signal&&indicating.length)this.writeLamps(lamps.signal,indicating);
  }
  lampUniforms.lampClock.value=this.clock;lampUniforms.lampNight.value=this.night;lampUniforms.lampFog.value=fogDensity;
  // Empty instanced meshes are skipped entirely instead of issuing empty draws.
  for(const mesh of this.meshes)mesh.visible=mesh.count>0;for(const mesh of this.lampMeshes)mesh.visible=mesh.count>0;
  for(const mesh of this.lightEffects){const g=mesh.geometry;for(const a of mesh.userData.buffers)uploadInstances(a,g.instanceCount);const strength=this.lamps*(mesh===this.pools?this.poolLevel:1);mesh.visible=g.instanceCount>0&&strength>.005;mesh.material.uniforms.fogDensity.value=fogDensity;mesh.material.uniforms.strength.value=strength;}
 }
}
