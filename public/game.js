import {updateWoodLight} from './forest-light.js';
import {weather} from './weather.js';
import {sunThroughClouds} from './sunlight.js';
import {loadPavement,updateRoadLights} from './asphalt.js';
import {chassisLight} from './contact-shadow.js';
import {CockpitMirrors} from './cockpit-mirrors.js';
import {RoadReflections} from './road-reflections.js';
import {physicalPaint,finishCoat} from './paint.js';
import {instruments} from './instruments.js';
import {driveDial} from './dial.js';
import {parkingDeck} from './parking.js';
import {CameraMotion} from './camera-motion.js';
import {tyreSmoke,skidMarks} from './drift.js';
import * as screen from './load-screen.js';
import {GP_KM,GP_LAPS,ridgeTunnel} from './gp-path.js';
import {buildGP} from './grand-prix.js';
import {expressway} from './expressway.js';
import {Afterfire} from './afterfire.js';
import {exhaust} from './flames.js';
import {impactSparks} from './sparks.js';
import {gridStart,MODES} from './course.js';
import {CourseMap} from './course-map.js';
import {cooldownInput} from './cooldown.js';
import {LapSession} from './lap-session.js';
import {CITY,setSurface,surfaceSlope} from './track.js';
import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {QUALITY,QUALITY_NAMES,renderScale} from './performance.js';
import {GRAND,wrapS,deltaS,frame,deckPoint,basis,bounds,inCity,laneOffset,LANES,shading,roadIndex,district,section,isCovered,localS} from './track.js';
import {CAR,SPECS,resolveContact,createCar,swapCar,indicatedRpm,stepCar,resolveBarriers,collideCar} from './car-physics.js';
import {buildWorld} from './world.js';
import {grandScenery} from './grand-scenery.js';
import {lighting,TIME_MODES} from './graphics.js';
import {noise,nightUniforms,carLighting,streetLitVehicle,MODE,LAMP_POWER} from './night-materials.js';
import {glassAirflow} from './windscreen.js';
import {detailCabin,updateRim,raceFabric} from './cabin-trim.js';
import {fitDriver,fitCabin} from './driver-rig.js';
import {driverDisplay} from './driver-display.js';
import {Post} from './post.js';
import {CarAudio,acoustics} from './car-audio.js';
import {TrafficRenderer} from './traffic-render.js';
import {stepCircuitTraffic,nearbyTraffic,trafficView,roughPosition,TOTAL_TRAFFIC} from './circuit-traffic.js';
import {KIND,WIDTHS,MASSES} from './traffic-config.js';
import {selectWorld} from './drive-world.js';
import {TrafficMotion} from './traffic-motion.js';
import {RunState} from './run-state.js';
import {rigBMW} from './wheels.js';
import {fixBMWGlass,CABIN_BOX} from './car-materials.js';
import {rigCockpit} from './bmw-cockpit.js';
import {GrandMap} from './grand-map.js';
import {Convoy} from './multiplayer.js';
import {advanceRemote} from './remote-pose.js';
import {Race} from './race.js';
import {loadGarage,saveGarage,garageRig,PAINTS,P1_INTERIORS,paintName,drawPlate,cleanPlate,GARAGE_DEFAULTS} from './garage.js';
import {lampUniforms,modelLamps,lampMaterial,lampMesh,blink,TurnSignal,BMW_LAMPS,AVENTADOR_LAMPS,P1_LAMPS} from './vehicle-lamps.js';
import {bmwLampParts,BMW_PLATES} from './bmw-traffic.js';
import {CARS,loadCar,saveCar} from './cars.js';
import {PRICES,Wallet,mayDrive,walletKey} from './wallet.js';
import {rigAventador,aventadorLampParts,SVJ} from './aventador.js';
import {rigP1,p1LampParts,P1_MODEL} from './p1.js';

const $=id=>document.getElementById(id),clamp=THREE.MathUtils.clamp,MILE=1609.344,dash=$('dash'),hudCache=new Map();
const hudText=(id,value)=>{value=String(value);if(hudCache.get(id)!==value){hudCache.set(id,value);$(id).textContent=value;}};
const SEED=38127,QUALITY_LEVEL=QUALITY_NAMES;

// ---------------------------------------------------------------- renderer
let qualityName=/CrOS/.test(navigator.userAgent)||navigator.deviceMemory<=4?'low':'balanced';try{qualityName=localStorage.getItem('northline-quality')||qualityName;}catch{}if(!QUALITY[qualityName])qualityName='balanced';let quality=QUALITY[qualityName];
// Lean presets draw straight to the canvas. Higher presets resolve MSAA in post.
const renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance',stencil:false});
const pixelRatio=()=>renderScale(quality,devicePixelRatio);
renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(pixelRatio());renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.shadowMap.enabled=quality.shadows>0;renderer.shadowMap.type=THREE.PCFSoftShadowMap;$('world').appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.fog=new THREE.FogExp2('#141a26',.00042);
const smoke=tyreSmoke(scene),rubber=skidMarks(scene),sparks=impactSparks(scene);
const camera=new THREE.PerspectiveCamera(56,innerWidth/innerHeight,.05,32000);scene.add(camera);
scene.add(new THREE.HemisphereLight('#24324f','#3b2a1c',.55));
const moon=new THREE.DirectionalLight('#9fb4ff',.42);moon.castShadow=quality.shadows>0;moon.shadow.bias=-.0004;moon.shadow.normalBias=.03;Object.assign(moon.shadow.camera,{left:-40,right:40,top:40,bottom:-40,near:1,far:300});scene.add(moon,moon.target);
// The sky: Chicago's real sun and moon (Live), or a fixed day, sunset or night.
let savedTime;
try{savedTime=localStorage.getItem('northline-time');}catch{}
if(!TIME_MODES.includes(savedTime))savedTime=null;
let timeMode=savedTime||'night';
const sky=lighting(scene,renderer,moon);sky.setMode(timeMode);
const post=new Post(renderer,scene,camera);
const mirrors=new CockpitMirrors(renderer.extensions.has('EXT_color_buffer_float'));

// ---------------------------------------------------------------- the city
let corridor=null,launching=false;
const pool=()=>mode==='racing'?'gp':'hesi';
THREE.DefaultLoadingManager.setURLModifier(screen.assetURL);
let mode='hesi',courseScene=null,world=null,scenery=null,loading=null,lap=null,routeMap=null;
const lampHeads=[];
nightUniforms.noiseMap.value=noise();
const studio=screen.automatic?null:parkingDeck(scene,renderer);
const modes={
 hesi:['No Hesi','A 40-mile Swiss Alpine loop through glacial lakes, pine forests and high passes. Weave through traffic or challenge a rival.'],
 racing:['Racing','Two timed laps through forest passes, the ridge tunnel and the stadium. Race solo or with friends.']
};
function selectMode(id){
 if(!MODES.includes(id))return;
 if(started||loading){
  if(id!==mode)switchMode(id);
  else if(editing)resume();
  return;
 }
 $('change-mode').textContent=id==='hesi'?'Switch to Racing':'Switch to No Hesi';
 $('switch-hud').textContent=modes[id][0]+'  ⇄';
 mode=id;sky.setCity(false);applyTime(savedTime||'day',false);convoy.mode=pool();document.body.dataset.mode=id;
 for(const button of document.querySelectorAll('.mode-picker button')){
  button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
 }
 $('mode-description').textContent=modes[id][1];
 $('room-mode').textContent=id==='racing'?'Kaze GP':modes[id][0];
 $('room-hint').textContent=id==='racing'?'Press T to ready up. Finish both laps with a rival who completes lap one to earn coins.':'Join the same server or share a private invite.';
 if(!$('start').dataset.retry)$('start').textContent='Drive · '+modes[id][0];
 $('race-start').textContent=id==='racing'?'Ready up':'Roll race';
 $('race-key').innerHTML='<kbd>T</kbd>'+(id==='racing'?'Ready':'Race');
 $('touch-race').textContent=id==='racing'?'Ready':'Race';
 $('circuit-card').textContent='Kaze GP · '+GP_KM+' km · '+GP_LAPS+' laps';
 $('restart').textContent=id==='racing'?'Restart race':'Restart';
 $('pause-race-key').innerHTML=$('race-key').innerHTML;
 document.querySelector('#tab-convoy .panel-art').style.setProperty('--art','url(assets/ui/'+pool()+'.jpg)');
 refreshServers();
}
let driverKit,cabinKit;
const raceSuit=raceFabric(streetLitVehicle(new THREE.MeshStandardMaterial({name:'Driver weave',vertexColors:true,roughness:.73,metalness:.025,side:THREE.DoubleSide,envMapIntensity:.48})));
async function prepare(){
 if(loading)return loading;
 $('load-status').textContent='Loading '+modes[mode][0]+'…';
 $('start').disabled=true;
 $('load-status').scrollIntoView({block:'nearest'});
 $('start').textContent='Loading '+modes[mode][0]+'…';
 loading=(async()=>{
  const optional=name=>new GLTFLoader().loadAsync('./assets/'+name+'.glb').then(file=>file.scene).catch(error=>{
   console.warn('Optional '+name+' meshes unavailable',error);
   return null;
  });
  const kit=optional('driver'),interiors=optional('cockpits');
  if(mode==='hesi'){
   screen.progress(14,'Alpenpass','Tracing 40 miles of mountain road');await screen.paint();
   world=buildWorld(scene,true);
   screen.progress(30,'Opening the pass','Viaducts, tunnels and guardrails');await screen.paint();
   corridor=expressway(scene);
   for(const k of ['lamp','parkLamp','cable'])lampHeads.push({material:world.materials[k],on:world.materials[k].color.clone(),off:new THREE.Color(k==='cable'?'#3a3d42':'#6d6e6c')});
   routeMap=new GrandMap($('route-map'));
   screen.progress(46,'Raising the Alps','Valais ridges, fir forests and glacial lakes');await screen.paint();
   [scenery]=await Promise.all([grandScenery(scene),traffic.load(),loadPavement(screen.assetURL)]);
   routeMap.terrain=scenery.survey;
   screen.progress(65,'Preparing traffic','Lac d’Azur');await screen.paint();
  }else{
   screen.progress(25,'Loading circuit','Kaze GP · '+GP_LAPS+' laps of '+GP_KM+' km');await screen.paint();
   [courseScene]=await Promise.all([buildGP(scene),loadPavement(screen.assetURL)]);
   screen.progress(68,'Setting the grid','Timing, floodlights and map');await screen.paint();
   // Ambient spill from the venue stays dim. The road shader handles
   // the actual floodlight pools so the woods are not lit like the pits.
   const fill=new THREE.HemisphereLight('#c9ddff','#c2ada4',0);
   const flood=new THREE.DirectionalLight('#fff2df',0);
   flood.position.set(-55,110,60);scene.add(fill,flood);
   courseScene.floodlights=level=>{fill.intensity=level*.18;flood.intensity=level*.11;};
   setSurface(courseScene.course.height,courseScene.course.slope);
   routeMap=new CourseMap($('route-map'),courseScene.course);
  }
  studio?.close();sky.setMode(timeMode);
  [driverKit,cabinKit]=await Promise.all([kit,interiors,sky.reflections(quality.physical),sky.panorama(screen.assetURL)]);
  applyQuality();$('load-status').textContent=modes[mode][0]+' ready';return true;
 })();
 try{return await loading;}catch(err){
  console.error(err);convoy.leave();
  $('load-status').textContent='Course failed to load.';
  $('room-status').textContent='Course failed to load. Use Retry to reload.';
  $('start').disabled=false;$('start').textContent='Retry';
  screen.fail('Course could not load');$('start').onclick=()=>location.reload();return false;
 }
}
function area(){
 if(!courseScene)return district(car.s,car.x).name;
 const h={};courseScene.course.near(car.x,CITY-car.s,h);
 return h.edge?.line.name||modes[mode][0];
}

// ---------------------------------------------------------------- the car
// player: on the deck, turned by the heading. body: the sprung mass, pitching
// and rolling about its centre of mass on the suspension; the wheels stay
// with the player, on the road.
const player=new THREE.Group();player.matrixAutoUpdate=false;scene.add(player);
const footprint=chassisLight(player);
const body=new THREE.Group();body.name='car body';player.add(body);
const afterfire=new Afterfire(),plume=exhaust(body,true);
const PIVOT=new THREE.Vector3(0,.55,0),pivot=new THREE.Vector3();
const headlights=[-1,1].map(side=>{const l=new THREE.SpotLight('#fff1dc',0,140,.36,.5,1.4);l.position.set(side*.72,.72,-2.1);l.target.position.set(side*.9,-.6,-34);l.visible=false;body.add(l,l.target);return l;});
// Every light also lights what the towers' reflection probe sees (layer 1).
scene.traverse(o=>{if(o.isLight)o.layers.enable(1);});
// The garage's cars. Each has its own body parts (on the sprung body), wheel
// hubs (on the player, on the road), cockpit rig, lamps, garage (paint,
// finish, plates) and the eye points of its cockpit and bonnet cameras;
// only the car being driven is shown. The M4 loads with the game, the SVJ
// and the P1 when first driven or when another driver turns up in one.
function makeRide(id,view){
 const parts=new THREE.Group(),hubs=new THREE.Group();parts.name=CARS[id].short+' body';hubs.name=CARS[id].short+' wheels';parts.visible=hubs.visible=false;body.add(parts);player.add(hubs);
 const label=id==='aventador'?'Aventador SVJ':CARS[id].make+' '+CARS[id].model;
 return {id,parts,hubs,label,...view,wheels:null,cabin:null,lamps:null,paints:[],plates:[],applyGarage:null,garage:loadGarage(undefined,id),ready:false};
}
const rides={
 bmw:makeRide('bmw',{eye:[-.355,1.045,.16],bonnet:[0,1.13,-.95],headlamps:[.72,.72,-2.1],cabinBox:CABIN_BOX}),
 aventador:makeRide('aventador',{eye:SVJ.eye,bonnet:SVJ.bonnet,headlamps:SVJ.headlamps,cabinBox:SVJ.cabinBox}),
 p1:makeRide('p1',{eye:P1_MODEL.eye,bonnet:P1_MODEL.bonnet,headlamps:P1_MODEL.headlamps,cabinBox:P1_MODEL.cabinBox})
};
const wallet=new Wallet();
let shopping=null,ride=rides.bmw,wanted=loadCar(undefined,wallet.balance),modelReady=false,trafficReady=false,bmwDone=null;
const bmwReady=new Promise(resolve=>bmwDone=resolve);
const makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
const makeTexture=canvas=>{const t=new THREE.CanvasTexture(canvas);t.flipY=false;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;};
// A car's own lamps: one instance, on its sprung body.
function ownLamps(parts,spec,map,parent){const {geometry,glows}=modelLamps(parts,spec),mesh=lampMesh(geometry,lampMaterial(map),1);mesh.userData.lights={glows};parts.forEach(p=>p.geometry.dispose());mesh.count=1;mesh.setMatrixAt(0,new THREE.Matrix4());mesh.name='own lamps';parent.add(mesh);return mesh;}
const streetLit=roots=>{const lit=new Set();for(const root of roots)root.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))if(!lit.has(m)){lit.add(m);streetLitVehicle(m);}});};
const traffic=new TrafficRenderer(scene,240);
const roadReflections=new RoadReflections(sky.finishSky,traffic.spill.beam);
async function readyToDrive(){if(!modelReady)return;
 // Multiplayer needs the BMW even on courses that have no traffic.
 traffic.addBMW(player);mirrors.fit(rides.bmw);detailCabin(rides.bmw);studio?.populate(traffic);traffic.ready=trafficReady=true;
 // After the traffic BMWs are taken from the model, so they keep their own paint and plates.
 const m4=rides.bmw;m4.applyGarage=garageRig({paints:m4.paints,plates:m4.plates,makeCanvas,makeTexture});m4.garage=m4.applyGarage(m4.garage);
 bmwDone();
 if(wanted!=='bmw'&&mayDrive(wanted,wallet.balance)){
  screen.progress(64,'Loading '+CARS[wanted].short,'Restoring your garage');
  try{await loadModel(wanted,true);}catch(e){console.error(e);wanted='bmw';$('car-status').textContent='Saved car unavailable. Using the BMW M4.';}
 }
 useRide(wanted);
 $('start').textContent='Drive · '+modes[mode][0];refreshServers();
 if(screen.automatic){
  const url=new URL(location.href);url.searchParams.delete('drive');history.replaceState(null,'',url.href);
  start();
 }else{
  screen.progress(86,'Preparing showroom','Lighting and materials');
  await screen.paint();
  // compileAsync calls renderer.compile(scene,camera) and waits for parallel shader jobs.
  await renderer.compileAsync(scene,camera);
  $('start').disabled=false;screen.finish();
 }
}
screen.catalog.then(()=>new GLTFLoader().load('./assets/bmw.glb',gltf=>{
 screen.progress(58,'Setting up the M4','Wheels, paint and cockpit');
 const m4=rides.bmw,model=gltf.scene,b=new THREE.Box3().setFromObject(model),s=b.getSize(new THREE.Vector3());model.rotation.y=Math.PI;model.scale.setScalar(4.65/Math.max(s.x,s.z));b.setFromObject(model);const center=b.getCenter(new THREE.Vector3());model.position.sub(center);model.position.y-=b.min.y-center.y;
 model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});fixBMWGlass(model);m4.parts.add(model);
 // The light guides and the centre light are lit by the car's lamps (below),
 // not by their own glow, so they can flash and go dark.
 model.traverse(o=>{if(o.isMesh&&/^(emit|wmit_red)$/.test(o.material.name))o.material.emissive.set(0);});
 // The garage paints the body and redraws the plates (BMW_PLATES: where each
 // plate's face sits in its texture).
 const paints=new Set();model.traverse(o=>{if(!o.isMesh)return;for(const m of [].concat(o.material)){if(/PaintTNR/.test(m.name))paints.add(m);
  const face=BMW_PLATES.find(p=>p.material.test(m.name))?.face;if(face&&!m4.plates.some(p=>p.material===m))m4.plates.push({material:m,size:face.wide?[1024,256]:[512,256],uv:face.band});}});m4.paints=[...paints];physicalPaint(m4);finishCoat(m4,quality.physical);
 player.updateMatrixWorld(true);m4.wheels=rigBMW(model,m4.hubs);m4.cabin=rigCockpit(model,m4.parts);
 streetLit([m4.parts,m4.hubs]);for(const g of m4.cabin.glazing)for(const m of [].concat(g.inside))streetLitVehicle(m);
 // The car's own lamps: light blades (tail and brake), sequential indicators,
 // light guides, headlights and reversing lights, on the sprung body.
 {const {parts,map}=bmwLampParts(model,m4.parts);m4.lamps=ownLamps(parts,BMW_LAMPS,map,m4.parts);}
 m4.ready=true;modelReady=true;readyToDrive();
},screen.transfer,e=>{console.error(e);screen.fail('BMW could not load');}));

// The SVJ and the P1, each loaded once (after the M4, so the traffic BMWs
// are taken from the M4 alone): rigged, lit by the street lamps, its own
// lamps and garage. A clean copy, made before the garage repaints it, is
// kept for other drivers' cars of the same model.
const MODELS={
 aventador:{url:'./assets/aventador.glb',rig:rigAventador,lampParts:aventadorLampParts,lamps:AVENTADOR_LAMPS,kind:KIND.aventador,remote:frame=>traffic.addAventador(frame)},
 p1:{url:'./assets/p1.glb',rig:rigP1,lampParts:p1LampParts,lamps:P1_LAMPS,kind:KIND.p1,remote:frame=>traffic.addP1(frame)}
};
const modelLoads={},modelSources={},remoteModels=new Set();
function loadModel(id,restore=false){
 const M=MODELS[id];
 return modelLoads[id]??=bmwReady.then(()=>new GLTFLoader().loadAsync(M.url,e=>{
  if(wanted===id&&!rides[id].ready)screen.transfer(e,CARS[id].short,restore,M.url);
 })).then(gltf=>{
  // A dedicated Traffic scene shares the player's textures and vertex
  // data but has fewer triangles. Isolate materials before garage edits.
  const r=rides[id],source=modelSources[id]=gltf.scenes.find(s=>s.name==='Traffic')??gltf.scene.clone(true);
  source.traverse(o=>{if(o.isMesh)o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();});
  const rig=M.rig(gltf.scene);r.parts.add(rig.model);r.hubs.add(rig.hubs);r.wheels=rig.wheels;r.cabin=rig.cabin;r.paints=rig.paints;r.plates=rig.plates;physicalPaint(r);finishCoat(r,quality.physical);
  streetLit([rig.model,rig.hubs]);for(const g of rig.cabin.glazing)for(const m of [].concat(g.inside))streetLitVehicle(m);
  {const {parts,map}=M.lampParts(rig.model,rig.model);r.lamps=ownLamps(parts,M.lamps,map,r.parts);}
  r.applyGarage=garageRig({paints:r.paints,interior:rig.interior,plates:r.plates,makeCanvas,makeTexture,defaults:GARAGE_DEFAULTS[id]});r.garage=r.applyGarage(r.garage);
  // Its shaders compile in the background before it is first shown.
  const shown=r.parts.visible;r.parts.visible=r.hubs.visible=true;renderer.compileAsync(r.parts,camera,scene).catch(()=>{});r.parts.visible=r.hubs.visible=shown;
  mirrors.fit(r);detailCabin(r);r.ready=true;
 }).catch(e=>{modelLoads[id]=null;throw e;});
}
// Another driver's SVJ or P1: the traffic renderer builds its copy once.
function remoteModel(id){if(remoteModels.has(id))return;remoteModels.add(id);loadModel(id).then(()=>MODELS[id].remote(MODELS[id].rig(modelSources[id]).frame)).catch(e=>{console.error(e);remoteModels.delete(id);});}
// Drive another car: it takes the last one's place on the road with its own
// physics, sound, cockpit and garage (the SVJ and the P1 load the first time).
function useRide(id){
 shopping=null;if(!mayDrive(id,wallet.balance))id='bmw';wanted=saveCar(id);const next=rides[id];
 if(!next.ready){
  $('car-status').textContent=`Loading the ${CARS[id].name}…`;
  screen.begin('car',CARS[id].short);
  loadModel(id).then(async()=>{if(wanted===id){useRide(id);screen.progress(88,'Preparing materials','Lighting and paint');await screen.paint();screen.finish();}}).catch(e=>{console.error(e);if(wanted===id){wanted=saveCar('bmw');screen.finish();showGarage();$('car-status').textContent=`The ${CARS[id].short} could not load. Try again.`;}});
  showGarage();return;
 }
 const changed=next!==ride;ride=next;for(const r of Object.values(rides))r.parts.visible=r.hubs.visible=r===ride;
 const [hx,hy,hz]=ride.headlamps;headlights.forEach((l,i)=>l.position.set((i?1:-1)*hx,hy,hz));
 if(changed||car.spec!==SPECS[id])car=started?swapCar(car,SPECS[id]):createCar(car.s,car.x,SPECS[id]);
 showGarage();
}

// ---------------------------------------------------------------- state
const spawn0={distance:CITY,x:0,heading:Math.PI/2};
let car=createCar(spawn0.distance,spawn0.x,SPECS[ride.id]),started=false,paused=false,editing=false,cam=2,score=0,combo=1,comboTimer=0,invincible=0,noticeTime=0,travelled=0,lastS=car.s,frameCount=0,fps=60,recoveryGrace=0,stuckTime=0,wrongWay=0;
car.psi=spawn0.heading;
const keys={},run=new RunState(),audio=new CarAudio(),turnSignal=new TurnSignal();let braking=false,ticking=false;
let driveWorld=null,fleet=[];
const race=new Race({notice:(t,s)=>notice(t,s),hud:$('race-hud'),onFinish:(place,total)=>{const prize=[6000,3500,2000,1000][place-1]||500;score+=prize*Math.max(1,total-1)/3;}});
const convoy=new Convoy(status=>{if($('room-status').textContent===status)return;$('room-status').textContent=status;$('online-status').textContent=status;if(convoy.code)$('room-code').value=convoy.code;
 $('invite').hidden=$('leave').hidden=!convoy.code;
 $('invite').textContent='Copy invite · '+convoy.code;},welcome=>{start(welcome.seed,Number(welcome.slot)||0);},()=>({time:savedTime||'day',weather:savedWeather}));
function useWorld(seed){if(mode!=='hesi')return;const next=selectWorld(driveWorld,seed);if(next===driveWorld)return;driveWorld=next;fleet=next.fleet;}
function notice(text,seconds=2){$('notice').textContent=text;noticeTime=seconds;}

// ---------------------------------------------------------------- quality
function applyQuality(){
 qualityName=$('quality').value;if(!QUALITY[qualityName])qualityName='balanced';$('pause-quality').value=qualityName;quality=QUALITY[qualityName];try{localStorage.setItem('northline-quality',qualityName);}catch{}
 if(started)sky.reflections(quality.physical);
 renderer.toneMapping=quality.physical?THREE.AgXToneMapping:THREE.ACESFilmicToneMapping;
 renderer.setPixelRatio(pixelRatio());renderer.setSize(innerWidth,innerHeight);
 renderer.shadowMap.enabled=quality.shadows>0;moon.castShadow=quality.shadows>0;
 if(quality.shadows){moon.shadow.mapSize.set(quality.shadows,quality.shadows);const r=quality.shadows>=4096?60:quality.shadows>=2048?48:36;Object.assign(moon.shadow.camera,{left:-r,right:r,top:r,bottom:-r});moon.shadow.camera.updateProjectionMatrix();}
 if(moon.shadow.map){moon.shadow.map.dispose();moon.shadow.map=null;}
 for(const r of Object.values(rides))if(r.ready)finishCoat(r,quality.physical);
 roadReflections.configure(courseScene?.root||world?.group,quality,ride);
 post.configure(quality);post.setSize(innerWidth,innerHeight);
 scenery?.quality(quality);courseScene?.quality?.(quality);traffic.range=quality.trafficRange;traffic.low=quality.lean;traffic.lamps=quality.glow;
 nightUniforms.wetness.value=quality.wet;nightUniforms.quality.value=QUALITY_LEVEL.indexOf(qualityName);
 scene.userData.fogScale=courseScene?(quality.lean?4:2.9):quality.lean?1.25:.94;scene.fog.density=(scene.userData.fogDensity||.00042)*scene.userData.fogScale;
 // Shader programs depend on the number of lights: switched only here.
 for(const l of headlights)l.visible=quality.headlights;
}
$('quality').value=qualityName;$('quality').onchange=applyQuality;$('pause-quality').onchange=()=>{$('quality').value=$('pause-quality').value;applyQuality();};
applyQuality();
function applyTime(mode,save=true){timeMode=TIME_MODES.includes(mode)?mode:'live';for(const id of ['time-of-day','pause-time'])$(id).value=timeMode;if(save){savedTime=timeMode;try{localStorage.setItem('northline-time',timeMode);}catch{}}sky.setMode(timeMode);}
for(const id of ['time-of-day','pause-time'])$(id).onchange=()=>applyTime($(id).value);
applyTime(timeMode,false);
const climate=weather(scene,moon,traffic);
function applyWeather(mode,save=true){
 const selected=climate.set(mode,!started);
 $('weather').value=$('pause-weather').value=selected;
 if(save){
  savedWeather=selected;
  try{localStorage.setItem('northline-weather',selected);}catch{}
 }
}
for(const id of ['weather','pause-weather'])$(id).onchange=()=>applyWeather($(id).value);
let savedWeather='overcast';
try{savedWeather=localStorage.getItem('northline-weather')||savedWeather;}catch{}
applyWeather(savedWeather,false);
let activeSky=null;
function syncRoomSky(selection){
 if(selection===activeSky)return;
 activeSky=selection;
 applyTime(selection?.time??savedTime??'day',false);
 applyWeather(selection?.weather??savedWeather,false);
 for(const id of ['time-of-day','pause-time','weather','pause-weather']){
  const control=$(id);
  control.disabled=!!selection;
  control.title=selection?'The first driver sets conditions for the room':'';
 }
}
// Daylight: street and car park lamps, window glow, headlights and the
// light pools under traffic follow the sun.
const skyAmbient=new THREE.Color();
function daylight(){
 const L=sky.state.levels,hemi=ambient;
 const w=climate.state;
 const lamps=Math.max(L.lamps,w.rain*.56,w.snow*.45,Math.min(.48,w.fog*70));
 nightUniforms.lamps.value=lamps;nightUniforms.lampPower.value=LAMP_POWER.lamp*lamps;nightUniforms.parkPower.value=LAMP_POWER.park*lamps;nightUniforms.uplightPower.value=LAMP_POWER.uplight*lamps;
 nightUniforms.windowGlow.value=.06+.94*lamps;nightUniforms.officeLights.value=sky.state.windows.office;nightUniforms.homeLights.value=sky.state.windows.home;
 if(hemi)nightUniforms.skyAmbient.value.copy(hemi.color).multiplyScalar(hemi.intensity*(.08+.92*L.day));
 for(const h of lampHeads)h.material.color.copy(h.off).lerp(h.on,lamps);world?.night?.(lamps);
 courseScene?.floodlights?.(lamps);
 traffic.lamps=quality.glow;traffic.night=lamps;traffic.poolLevel=lamps;
 return lamps;
}

// ---------------------------------------------------------------- session
async function start(sharedSeed,slot=convoy.code?convoy.slot:0){
 if(!modelReady||!trafficReady||launching)return;
 const cold=!loading;
 audio.start();
 if(cold){
  launching=true;
  if(!screen.automatic)screen.begin(pool());
  screen.courseStage();
  screen.progress(9,'Preparing your drive',CARS[ride.id].name);await screen.paint();
 }
 if(!await prepare()){launching=false;return;}
 if(cold){screen.progress(73,mode==='hesi'?'Starting 2,800 drivers':'Preparing race clock','Positioning your car');await screen.paint();}
 useWorld(Number.isInteger(sharedSeed)?sharedSeed:(driveWorld?.seed??SEED));
 const spawn=gridStart(pool(),slot,SPECS[ride.id].length);car=createCar(spawn.distance,spawn.x,SPECS[ride.id]);car.heading=car.psi=spawn.heading;lastS=car.s;recoveryGrace=2;stuckTime=0;run.reset();race.cancel();
 motionRig.reset();orbit.yaw=0;orbit.pitch=CHASE.pitch;orbit.distance=CHASE.distance;started=true;paused=false;editing=false;score=0;combo=1;comboTimer=0;invincible=0;travelled=0;passStates.clear();chaseInit=false;
 cam=Number($('view').value);document.body.classList.add('playing');$('pause-panel').hidden=true;$('start').textContent='Drive';Object.keys(keys).forEach(k=>keys[k]=false);
 if(mode==='racing'){
  lap=new LapSession(convoy,$('race-hud'),toggleRace,wallet,showWallet);
  if(convoy.code)notice('Press T when ready',3);
  $('race-start').hidden=!convoy.code;
  $('restart').hidden=!!convoy.code;
 }else notice('Lac d’Azur · Merge left onto Alpenpass',3);
 if(cold){
  try{
   screen.progress(81,'Compiling shaders','Road, car and lighting');await screen.paint();
   // Populate the visible fleet and scene before compiling. The timer and
   // controls stay locked while the first real frames upload textures.
   update(.001,performance.now()/1000);
   await renderer.compileAsync(scene,camera);
   roadReflections.render(renderer,scene,carPos,ride);
   // Compile the cabin glazing, rear-only traffic LOD and mirror render
   // target behind the loader. Leave the chosen camera and its blend
   // untouched when the first playable frame arrives.
   screen.progress(90,'Preparing cockpit','Glass and mirrors');await screen.paint();
   const chosen=cam;
   try{
    cam=0;motionRig.reset();
    update(.001,performance.now()/1000);
    await mirrors.warm(renderer,scene);
    mirrors.render(renderer,scene,ride);
    post.render(.016);
   }finally{
    cam=chosen;motionRig.reset();chaseInit=false;
   }
   screen.progress(94,'Rendering the first view','Uploading textures');await screen.paint();
   for(let i=0;i<2;i++){
    update(.001,performance.now()/1000);
    // Hidden effects otherwise compile on the first shift or slide.
    // This local flash never enters the physics or multiplayer state.
    if(i===0){
     traffic.warmBodies();
     climate.warm();
     plume.update(ride.id,255,.016,null,false,quality.lean);
    }
    smoke.warm(i===0);
    mirrors.render(renderer,scene,ride);
    post.render(.016,blurStrength>0);await screen.paint();
   }
   last=performance.now();accumulator=0;$('start').disabled=false;screen.finish();
  }catch(error){console.error(error);convoy.leave();screen.fail('Could not prepare graphics');}
  finally{launching=false;}
 }
}
function pause(){if(!started||launching)return;paused=!paused;editing=false;$('pause-panel').hidden=!paused;$('pause-stats').innerHTML=`<span><b>${Math.round(score).toLocaleString()}</b>PTS</span><span><b>${(travelled/MILE).toFixed(2)}</b>MI</span><span><b>${area().toUpperCase()}</b>AREA</span>${convoy.code?'<em>Room time and weather stay in sync while paused</em>':''}`;Object.keys(keys).forEach(k=>keys[k]=false);}
function resume(){paused=false;editing=false;$('pause-panel').hidden=true;document.body.classList.add('playing');}
const VIEWS=[2,0,1];function cycleCamera(){cam=VIEWS[(VIEWS.indexOf(cam)+1)%VIEWS.length];$('view').value=String(cam);}
// Back on the road: the lane with the most room around the car, standing still.
function recover(){
 if(!started||paused)return;let best=1,room=-1;
 for(let lane=0;lane<LANES;lane++){const x=laneOffset(lane);let gap=Infinity;for(const t of visible)if(Math.abs(t.x-x)<2.6)gap=Math.min(gap,Math.abs(deltaS(t.distance,car.s)));if(gap>room){room=gap;best=lane;}}
 if(courseScene)courseScene.course.recover(car);
 else car.x=laneOffset(best);
 Object.assign(car,{psi:inCity(car.s)?car.psi:0,u:0,v:0,r:0,steer:0,hand:0,released:0,yawAcc:0,drift:0,slideSide:0,slideTime:0,commit:0,arcHold:0,slideDemand:0,nitroActive:false,nitroPower:0,rearLoss:0,spinSpeed:0,wheelSpin:0,tyreSlide:0,ax:0,ay:0,reverse:false,gear:1});recoveryGrace=2.5;stuckTime=0;notice('Recovered');
}
const opponents=[];
function raceOthers(){
 opponents.length=0;
 for(const [id,p] of convoy.players){
  const pose=remotePoses.get(id);
  if(!pose){opponents.push(p);continue;}
  const driver=pose.driver;
  driver.name=p.name;driver.race=p.race;driver.speed=p.speed;driver.distance=pose.distance;driver.x=pose.x;
  opponents.push(driver);
 }
 return opponents;
}
function resetGrid(){
 const p=gridStart(pool(),convoy.slot,SPECS[ride.id].length);car=createCar(p.distance,p.x,SPECS[ride.id]);
 car.psi=car.heading=p.heading;lastS=car.s;chaseInit=false;
}
function restart(){
 if(lap&&convoy.code){resume();if(lap.data?.closed||lap.data?.elapsed===null)toggleRace();else notice('T to retire · B to recover');return;}
 start();
}
function toggleRace(){
 if(!started||paused)return;
 if(lap){
  const action=lap.action();
  if(action==='grid')resetGrid();
  if(action==='restart')start();
  return;
 }
 race.toggle(car,{traffic:convoy.snapshot&&!convoy.isHost?visible:fleet,players:raceOthers()});}
$('start').onclick=()=>{if(editing){resume();return;}start();};$('pause').onclick=pause;$('resume').onclick=resume;$('restart').onclick=restart;
// Load a fresh renderer so Kaze GP and the expressway never have
// to coexist in the GPU budget. Keep the destination in the URL.
function switchMode(id){
 convoy.leave();
 const url=new URL(location.href);url.searchParams.set('mode',id);url.searchParams.delete('room');
 url.searchParams.delete('layout');url.searchParams.set('drive','1');location.replace(url.href);
}
$('change-mode').onclick=()=>switchMode(mode==='hesi'?'racing':'hesi');
$('menu-return').onclick=()=>{convoy.leave();location.assign(location.pathname+'?mode='+mode);};
$('switch-hud').onclick=()=>{if(!paused)pause();};

$('settings').onclick=()=>{editing=true;document.querySelector('[data-tab=drive]').click();$('pause-panel').hidden=true;document.body.classList.remove('playing');$('start').textContent='Return to driving';};
$('sound').onclick=()=>{audio.muted=!audio.muted;$('sound').textContent=audio.muted?'Sound off':'Sound on';};$('touch-camera').onclick=cycleCamera;
$('race-start').onclick=()=>{resume();toggleRace();};$('touch-race').onclick=toggleRace;

// ---------------------------------------------------------------- input
// The chase cam: a sim racer's, low and close behind the car. The orbit
// (elevation, rad) and distance (m) put the camera 2 m up and 5.9 m back;
// it follows the car's heading at follow (1/s) and looks at a point aimUp
// (m) above the road and ahead (m) past the car, about 5 degrees down; the
// field of view is the setting plus fov, widening by up to widen at speed.
const motionRig=new CameraMotion();
const CHASE={pitch:.24,distance:6.1,follow:16,aimUp:1.05,ahead:5,fov:2,widen:5};
const orbit={yaw:0,pitch:CHASE.pitch,distance:CHASE.distance,dragging:false,lastX:0,lastY:0,lastLook:0};
const canvas=renderer.domElement;canvas.style.touchAction='none';
canvas.addEventListener('pointerdown',e=>{if(!started||paused||editing)return;if(cam!==2){cam=2;$('view').value='2';}orbit.dragging=true;orbit.lastX=e.clientX;orbit.lastY=e.clientY;orbit.lastLook=performance.now();canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!orbit.dragging)return;orbit.yaw-=(e.clientX-orbit.lastX)*.006;orbit.pitch=clamp(orbit.pitch+(e.clientY-orbit.lastY)*.004,.04,1.05);orbit.lastX=e.clientX;orbit.lastY=e.clientY;orbit.lastLook=performance.now();});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{orbit.dragging=false;orbit.lastLook=performance.now();});
canvas.addEventListener('wheel',e=>{if(!started||paused||cam!==2)return;e.preventDefault();motionRig.center=null;orbit.distance=clamp(orbit.distance+e.deltaY*.008,4.4,14);},{passive:false});
driveDial();
// Both palettes update the car immediately and save in this browser.
function colourPicker(field,palette){
 const swatches=$(field+'-swatches'),custom=$(field+'-custom'),label=$(field+'-label');
 for(const [hex,name] of palette){
  const b=document.createElement('button');b.type='button';b.setAttribute('role','radio');b.dataset[field]=hex;
  b.title=name;b.setAttribute('aria-label',name);b.style.setProperty('--paint',hex);
  b.onclick=()=>{b.focus({preventScroll:true});setGarage({[field]:hex});};swatches.insertBefore(b,custom);
 }
 custom.oninput=()=>setGarage({[field]:custom.value});
 return hex=>{
  for(const b of swatches.querySelectorAll('button'))b.setAttribute('aria-checked',String(b.dataset[field]===hex));
  label.textContent=paintName(hex,palette);custom.classList.toggle('picked',label.textContent==='Custom');custom.value=hex;
 };
}
const showPaint=colourPicker('paint',PAINTS),showInterior=colourPicker('interior',P1_INTERIORS);
for(const b of $('paint-finish').children)b.onclick=()=>setGarage({finish:b.dataset.finish});
function showWallet(){
 const {coins}=wallet.balance;
 for(const el of document.querySelectorAll('[data-coins]'))el.textContent=coins.toLocaleString('en-US');
 const id=shopping,button=$('buy-car'),status=$('car-status');
 button.hidden=!id;
 if(!id){
  status.textContent=wallet.temporary?'Browser storage is unavailable. Coins last for this session.':'Finish both laps online with a rival who completes at least one lap. Earn 1,000–1,250 coins.';
  return;
 }
 const price=PRICES[id],short=CARS[id].short,missing=price-coins;
 button.disabled=missing>0;
 button.textContent=missing>0?'Locked':'Buy '+short;
 status.textContent=missing>0?short+' · '+missing.toLocaleString('en-US')+' more coins. Finish online GP races with 2+ drivers.':
  'Spend '+price.toLocaleString('en-US')+' coins to own the '+short+'?';
}
for(const b of $('car-pick').children)b.onclick=()=>{
 const id=b.dataset.car;
 if(mayDrive(id,wallet.refresh()))useRide(id);
 else{shopping=id;showGarage();}
};
$('buy-car').onclick=()=>{
 const id=shopping;
 if(!id)return;
 if(wallet.buy(id)||mayDrive(id,wallet.balance))useRide(id);
 else showGarage();
};
addEventListener('storage',e=>{
 if(e.key===walletKey){wallet.refresh();if(mayDrive(shopping,wallet.balance))shopping=null;showGarage();}
});
function showGarage(){
 const g=ride.garage,info=CARS[ride.id],picked=CARS[wanted]?wanted:ride.id;
 for(const b of $('car-pick').children){
  const id=b.dataset.car,owned=mayDrive(id,wallet.balance);
  b.setAttribute('aria-checked',String(id===picked));
  b.dataset.cost=owned?'Owned':PRICES[id].toLocaleString('en-US')+' coins';
  b.classList.toggle('inspecting',id===shopping);
 }
 showWallet();
 $('car-label').textContent=CARS[picked].name;$('garage-car').textContent=info.short;
 $('machine-name').replaceChildren(info.make+' ',Object.assign(document.createElement('em'),{textContent:info.model}));$('machine-trim').textContent=info.trim;
 $('machine-specs').replaceChildren(...info.specs.map(t=>Object.assign(document.createElement('span'),{textContent:t})));
 showPaint(g.paint);
 $('p1-interior').hidden=ride.id!=='p1'||picked!=='p1';
 if(!$('p1-interior').hidden)showInterior(g.interior);
 for(const b of $('paint-finish').children)b.setAttribute('aria-checked',String(b.dataset.finish===g.finish));
 $('plate-style').value=g.plateStyle;
 if(document.activeElement!==$('plate-text'))$('plate-text').value=g.plate;
 const preview=$('plate-preview');preview.parentElement.style.setProperty('--paint',g.paint);drawPlate(preview.getContext('2d'),{w:preview.width,h:preview.height,text:g.plate,style:g.plateStyle});
}
function setGarage(change){ride.garage=saveGarage({...ride.garage,...change},undefined,ride.id);if(ride.applyGarage)ride.garage=ride.applyGarage(ride.garage);finishCoat(ride,quality.physical);showGarage();}
$('plate-text').oninput=()=>{const field=$('plate-text'),text=cleanPlate(field.value);
 // Capitals and allowed characters only, with the caret kept where it was.
 if(text!==field.value){const at=cleanPlate(field.value.slice(0,field.selectionStart??field.value.length)).length;field.value=text;field.setSelectionRange(at,at);}
 setGarage({plate:text});};
$('plate-text').onblur=showGarage;$('plate-style').onchange=()=>setGarage({plateStyle:$('plate-style').value});
// The plates are drawn in Barlow: draw them again once it has loaded.
showGarage();document.fonts?.load('600 40px Barlow').then(()=>{showGarage();for(const r of Object.values(rides))if(r.applyGarage)r.garage=r.applyGarage(r.garage,true);traffic.plates.draw();}).catch(()=>{});
let driftCarry=true;
const carryControls=['drift-carry','pause-carry'];
function setCarry(value){
 driftCarry=value!=='natural';
 for(const id of carryControls)$(id).value=driftCarry?'hold':'natural';
}
try{setCarry(localStorage.getItem('northline-drift-carry'));}catch{}
for(const id of carryControls)$(id).onchange=()=>{
 setCarry($(id).value);
 try{localStorage.setItem('northline-drift-carry',$(id).value);}catch{}
};
let driftAngle=80;
const angleControls=['drift-angle','pause-angle'];
function setAngle(value){
 driftAngle=Number.isFinite(value)?clamp(Math.round(value/5)*5,40,80):80;
 for(const id of angleControls){
  $(id).value=driftAngle;
  $(id+'-label').textContent=driftAngle+'°';
 }
}
try{setAngle(Number(localStorage.getItem('northline-drift-angle')||80));}catch{setAngle(80);}
for(const id of angleControls)$(id).oninput=()=>{
 setAngle(Number($(id).value));
 try{localStorage.setItem('northline-drift-angle',String(driftAngle));}catch{}
};
let blurStrength=matchMedia('(prefers-reduced-motion: reduce)').matches?0:.65;
function setBlur(value){
 blurStrength=clamp(value,0,100)/100;
 for(const id of ['blur','pause-blur']){
  $(id).value=Math.round(blurStrength*100);
  $(id+'-label').textContent=blurStrength?$(id).value+'%':'Off';
 }
}
try{
 const saved=localStorage.getItem('northline-blur');
 if(saved!==null&&Number.isFinite(+saved))blurStrength=+saved/100;
}catch{}
setBlur(blurStrength*100);
for(const id of ['blur','pause-blur'])$(id).oninput=()=>{
 setBlur(Number($(id).value));
 try{localStorage.setItem('northline-blur',$(id).value);}catch{}
};
const seatView=$('driver-fov');
function seatControl(id,key,fallback,update){
 const menu=$(id),pause=$('pause-'+id);
 try{menu.value=localStorage.getItem(key)||fallback;}catch{menu.value=fallback;}
 const apply=value=>{
  menu.value=pause.value=value||fallback;
  update(menu.value);
 };
 apply(menu.value);
 for(const el of [menu,pause])el.oninput=()=>{
  apply(el.value);
  try{localStorage.setItem(key,menu.value);}catch{}
 };
}
seatControl('driver-fov','northline-seat-fov',seatView.defaultValue,value=>{
 $('driver-fov-label').textContent=$('pause-driver-fov-label').textContent=value+'°';
});
seatControl('driver-gauges','northline-seat-gauges',innerWidth<900?'both':'car',value=>{
 document.body.classList.toggle('instruments-only',value==='car');
});
$('fov').oninput=()=>{$('fov-label').textContent=$('fov').value+'°';};$('motion').oninput=()=>{$('motion-label').textContent=$('motion').value+'%';};$('view').onchange=()=>cam=Number($('view').value);
$('quick-join').onclick=()=>{if(modelReady&&trafficReady)convoy.joinServer('',$('driver-name').value);};
$('refresh-servers').onclick=refreshServers;
let hostedRooms=false,query=0;
async function refreshServers(){
 const list=$('server-list'),id=++query;
 list.textContent='Loading servers…';$('quick-join').disabled=true;
 $('host').disabled=$('join').disabled=true;
 try{
  const response=await fetch('/api/rooms?mode='+pool(),{cache:'no-store',signal:AbortSignal.timeout(7500)});
  const rooms=await response.json();
  if(id!==query)return;
  if(!response.ok||!Array.isArray(rooms)||!rooms.length)throw Error();
  hostedRooms=!!(rooms[0].relay||rooms[0].privateCodes);
  $('quick-join').disabled=!modelReady||!trafficReady;
  $('quick-join').textContent='Quick join · '+rooms[0].capacity+' seats';
  list.replaceChildren();
  for(const room of rooms){
   const button=document.createElement('button');
   button.textContent=room.name+' · '+room.players+'/'+room.capacity+' drivers';
   button.disabled=room.players>=room.capacity||!modelReady||!trafficReady;
   button.onclick=()=>convoy.joinServer(room.id,$('driver-name').value);list.append(button);
  }
 }catch{
  if(id!==query)return;
  hostedRooms=false;$('quick-join').disabled=true;$('quick-join').textContent='Public rooms unavailable';
  list.textContent='Room directory unreachable. Refresh or use a private room.';
 }finally{
  if(id===query)$('host').disabled=$('join').disabled=!modelReady||!trafficReady;
 }
}
for(const button of document.querySelectorAll('.mode-picker button'))button.onclick=()=>selectMode(button.dataset.mode);
const requestedMode=new URLSearchParams(location.search).get('mode');
const invited=new URLSearchParams(location.search).get('room');
$('invite').onclick=async()=>{
 const link=new URL(location.pathname,location.href);link.searchParams.set('mode',mode);link.searchParams.set('room',convoy.code);
 try{await navigator.clipboard.writeText(link.href);notice('Invite link copied');$('invite').textContent='Copied';}
 catch{window.prompt('Copy this invite link',link.href);}
};

selectMode(MODES.includes(requestedMode)?requestedMode:'hesi');
const publicRoom=/^(gp|northline)-[123]$/;
if(invited&&(publicRoom.test(invited)||/^[a-z0-9-]{6,40}$/.test(invited))){
 $('room-code').value=invited;document.querySelector('[data-tab=convoy]').click();
 $('room-status').textContent='Your invite is ready. Enter your name and join.';
}
$('host').onclick=()=>{if(trafficReady)hostedRooms?convoy.joinServer('',$('driver-name').value,true,true):convoy.open(true,'',$('driver-name').value);};
$('join').onclick=()=>{if(!trafficReady)return;
 const room=$('room-code').value.trim(),name=$('driver-name').value;
 if(publicRoom.test(room))convoy.joinServer(room,name);
 else if(hostedRooms)convoy.joinServer(room,name,true);
 else convoy.open(false,room,name);};$('leave').onclick=()=>convoy.leave();
addEventListener('keydown',e=>{
 if(launching||!document.body.classList.contains('ready'))return;
 if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys[e.key.toLowerCase()]=true;if(e.repeat)return;
 const k=e.key.toLowerCase();if(e.key==='Escape'){if(routeMap?.expanded){routeMap.toggle();return;}if(editing)resume();else pause();}if(k==='c')cycleCamera();if(k==='z'||k==='x')indicate(k==='z'?-1:1);if(k==='m'&&started&&!paused&&!editing)routeMap?.toggle();if(k==='v'&&started&&!editing){
  if(cam===2)motionRig.recenter(orbit);
  else{
   motionRig.center=null;
   orbit.pitch=CHASE.pitch;orbit.yaw=0;orbit.distance=CHASE.distance;
  }
  cam=2;$('view').value='2';orbit.lastLook=performance.now();
 }if(k==='r'&&started)restart();if(k==='b'&&started&&!lap?.lock)recover();if(k==='t')toggleRace();
});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
// Indicators: Z left, X right (LB and RB on a gamepad, or the dash arrows);
// press again to cancel. They cancel themselves after a lane change or turn.
function indicate(side){if(started)turnSignal.press(side,traffic.clock,car.x);}
for(const [id,side] of [['turn-left',-1],['turn-right',1]])$(id).onpointerdown=e=>{e.preventDefault();indicate(side);};
addEventListener('blur',()=>{Object.keys(keys).forEach(k=>keys[k]=false);if(started&&!paused&&!convoy.code&&!race.active)pause();});
document.querySelectorAll('[data-key]').forEach(b=>{b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[b.dataset.key]=true;};b.onpointerup=b.onpointercancel=()=>keys[b.dataset.key]=false;});
// Gamepads and wheels: analogue steering and pedals (standard mapping:
// left stick, right and left triggers, A/B drift mode, X reverse, Y camera,
// LB/RB indicators, left stick click for nitro).
let padCamera=false,padTurn=0;
const padInput={},dz=v=>Math.abs(v)<.07?0:(v-Math.sign(v)*.07)/.93,pressed=b=>b.pressed;
function gamepad(){
 const pads=navigator.getGamepads?.()||[];
 for(const p of pads){if(!p||!p.connected)continue;
  const steer=dz(p.axes[0]||0),throttle=p.buttons[7]?.value||0,brake=p.buttons[6]?.value||0,y=!!p.buttons[3]?.pressed;
  if(y&&!padCamera)cycleCamera();padCamera=y;
  const turn=p.buttons[4]?.pressed?-1:p.buttons[5]?.pressed?1:0;if(turn&&turn!==padTurn)indicate(turn);padTurn=turn;
  if(Math.abs(steer)>0||throttle>.02||brake>.02||p.buttons.some(pressed)){
   padInput.steer=Math.sign(steer)*Math.pow(Math.abs(steer),1.3);padInput.throttle=throttle;padInput.brake=brake;
   padInput.nitro=!!p.buttons[10]?.pressed;padInput.driftMode=!!(p.buttons[0]?.pressed||p.buttons[1]?.pressed);
   padInput.reverse=!!p.buttons[2]?.pressed;return padInput;
  }
 }
 return null;
}

// ---------------------------------------------------------------- road and car pose
const RF={},RB={},BOUND={};
let curveS=0;const curveHit={};
function road(s,out){
 if(courseScene){
  const track=courseScene.course;
  if(s===car.s){
   const runoff=track.near(car.x,CITY-car.s,curveHit);
   curveS=curveHit.s||0;
   out.runoff=THREE.MathUtils.smoothstep(runoff,0,2);
  }
  // The physics frame stays Cartesian. Only the bend assist needs the
  // curvature measured along the race line, including its look-ahead.
  out.bend=track.curvature(curveS+(s-car.s));out.k=out.vc=0;
  return surfaceSlope(car.x,CITY-car.s,out);
 }
 frame(s,RF);if(inCity(s)){out.k=out.vc=0;return surfaceSlope(car.x,RF.z,out);}out.k=RF.k;out.g=RF.g;out.b=RF.b;frame(s+2.5,RB);const ahead=RB.g;frame(s-2.5,RB);out.vc=(ahead-RB.g)/5;return out;}
const BASIS={f:[0,0,0],r:[0,0,0],u:[0,0,0]},POS={},SHADE={},carFwd=new THREE.Vector3(0,0,-1),carUp=new THREE.Vector3(0,1,0),carPos=new THREE.Vector3();
// The car in the world: the deck under it, turned by its heading; the body
// on its springs.
function placeCar(p=car){
 basis(p.s,BASIS,p.x);deckPoint(p.s,p.x,0,POS);const f=BASIS.f,r=BASIS.r,u=BASIS.u,c=Math.cos(p.psi),s=Math.sin(p.psi);
 const fx=f[0]*c+r[0]*s,fy=f[1]*c+r[1]*s,fz=f[2]*c+r[2]*s,rx=r[0]*c-f[0]*s,ry=r[1]*c-f[1]*s,rz=r[2]*c-f[2]*s;
 player.matrix.set(rx,u[0],-fx,POS.x,ry,u[1],-fy,POS.y,rz,u[2],-fz,POS.z,0,0,0,1);player.matrixWorldNeedsUpdate=true;
 if(courseScene&&ride.wheels){
  ride.wheels.settle(player.matrix,courseScene.course.height);
  POS.y=player.matrix.elements[13];
 }
 carFwd.set(fx,fy,fz);carUp.set(u[0],u[1],u[2]);carPos.set(POS.x,POS.y,POS.z);
 body.rotation.set(-p.pitch,0,p.roll);pivot.copy(PIVOT).applyEuler(body.rotation);body.position.copy(PIVOT).sub(pivot);
 shading(p.s,p.x,SHADE);carLighting.carRoad.value.set(SHADE.x,SHADE.s,0,SHADE.mode);carLighting.carFwd.value.copy(carFwd);carLighting.carOrigin.value.copy(carPos);
}

// ---------------------------------------------------------------- traffic

const motionFleet=new TrafficMotion(),localTraffic=trafficView(QUALITY.max.traffic);let sampleAt=-1,previousWorld;
let visible=[],pickClock=1;const passStates=new Map(),me={x:0,distance:0,speed:0,heading:0},drivers=[me];
const sharedTraffic=()=>!!(convoy.snapshot&&!convoy.isHost);
function updateTraffic(dt){
 if(!started||mode!=='hesi')return;
 const shared=sharedTraffic();
 me.x=car.x;me.distance=car.s;me.speed=car.u;me.heading=car.psi;drivers.length=1;for(const p of convoy.players.values())drivers.push(p);for(const r of race.rivals)drivers.push(r);
 if(!shared)stepCircuitTraffic(fleet,drivers,dt);
 if(previousWorld!==driveWorld){previousWorld=driveWorld;pickClock=1;sampleAt=-1;motionFleet.sample([]);}
 // Extrapolate continuously, including between private room packets.
 visible=motionFleet.step(dt);
 pickClock+=dt;
 if(shared){
  if(sampleAt!==convoy.snapshotAt){
   sampleAt=convoy.snapshotAt;useWorld(convoy.snapshot.seed);
   motionFleet.sample(convoy.snapshot.fleet,Math.min(1,Math.max(0,(performance.now()-sampleAt)/1000)),quality.traffic);
  }
 }else if(pickClock>=.08){
  pickClock=0;sampleAt=-1;
  motionFleet.sample(nearbyTraffic(fleet,car.s,quality.traffic,car.x,quality.trafficRange,localTraffic),fleet.accumulator||0);
 }
 visible=motionFleet.visible;
}
// Contacts with traffic and rivals, in the road frame.
const obstacle={};
function contact(t,z,heading,length,width,mass){
 obstacle.x=t.x;obstacle.z=z;obstacle.heading=heading;obstacle.length=length;obstacle.width=width;
 obstacle.speed=t.speed;obstacle.lateral=t.vx||0;obstacle.mass=mass;return collideCar(car,obstacle);
}
function contactsWithTraffic(contacts){
 if(recoveryGrace>0)return contacts;
 for(const t of visible){const z=deltaS(t.distance,car.s);if(Math.abs(z)>14||Math.abs(t.x-car.x)>4)continue;
  const kind=t.kind|0,hit=contact(t,z,Math.atan2(t.vx||0,Math.max(4,t.speed)),t.length,WIDTHS[kind],MASSES[kind]);
  if(!hit)continue;car.s=wrapS(car.s);contacts.push({id:'car-'+t.id,impact:hit.impact,forward:hit.forward,right:hit.right});if(hit.impact>.8)audio.impact(hit.impact);
  // The other driver feels it too: the host (or solo game) changes the real car.
  if(!sharedTraffic()){const real=fleet[t.id];if(real){real.speed=Math.max(0,real.speed-hit.impulse/MASSES[kind]);t.speed=real.speed;}}
 }
 for(const r of race.rivals){const z=deltaS(r.distance,car.s);if(Math.abs(z)>8||Math.abs(r.x-car.x)>4)continue;
  const hit=contact(r,z,r.heading,CAR.length,CAR.width,CAR.mass);
  if(hit){car.s=wrapS(car.s);contacts.push({id:'rival-'+r.id,impact:hit.impact,forward:hit.forward,right:hit.right});r.bump(hit);if(hit.impact>.8)audio.impact(hit.impact);}}
 return contacts;
}
// Close passes: a car you overtake within a metre of your door, above
// 115 km/h, builds the combo; closer and past a semi, more.
function scorePasses(dt){
 comboTimer=Math.max(0,comboTimer-dt);if(comboTimer===0&&combo>1)combo=Math.max(1,combo-dt*.5);
 for(const t of visible){const z=deltaS(car.s,t.distance);if(Math.abs(z)>40){passStates.delete(t.id);continue;}const behind=z>(t.length||4.6)/2+car.spec.length/2,was=passStates.get(t.id);
  if(was===false&&behind&&invincible===0){const gap=Math.abs(t.x-car.x)-(WIDTHS[t.kind|0]+car.spec.width)/2,rel=car.u-t.speed;
   if(gap>-.05&&gap<1.1&&car.u>32&&rel>6){const bonus=Math.round((gap<.5?400:250)*combo*(t.kind===KIND.semi?1.5:1));score+=bonus;combo=Math.min(combo+.5,8);comboTimer=6;notice((gap<.5?'Close call +':'Near miss +')+bonus,1.4);audio.whoosh(Math.sign(t.x-car.x),Math.min(1,rel/40));}
   else if(rel>3){score+=10*combo;if(gap<2.5)audio.whoosh(Math.sign(t.x-car.x),Math.min(.6,rel/60));}}
  passStates.set(t.id,behind);}
 if(passStates.size>800)passStates.clear();
}
function crash(){if(combo>1)notice('Crashed · combo lost',1.6);combo=1;comboTimer=0;invincible=1.5;}

// ---------------------------------------------------------------- physics
// The car is stepped at 240 Hz and drawn between its last two steps, so it
// moves smoothly at any frame rate and the camera locked to it never
// stutters.
const STEP=1/240;let accumulator=0;const before={s:0,x:0,psi:0,pitch:0,roll:0},drawn={s:0,x:0,psi:0,pitch:0,roll:0};
const keepPose=(to,from)=>{to.s=from.s;to.x=from.x;to.psi=from.psi;to.pitch=from.pitch;to.roll=from.roll;return to;};
const impacts=[],barrierHits=[];
function physics(dt,input,contacts){
 accumulator+=dt;let steps=0;
 while(accumulator>=STEP&&steps<24){
  keepPose(before,car);stepCar(car,input,STEP,road);afterfire.step(car,STEP);
  car.s=wrapS(car.s);
  if(courseScene)courseScene.course.contacts(car,resolveContact,contacts);
  else{
   const b=bounds(car.s,BOUND);
   barrierHits.length=0;
   for(const c of resolveBarriers(car,b.left,b.right,barrierHits))if(c.impact>0)contacts.push(c);
  }
  accumulator-=STEP;steps++;
 }
 if(steps>=24)accumulator=0;
 return contacts;
}
// Where to draw the car: the share of a step since the last one, between
// that step and the one before (straight to the car after a jump).
function drawnPose(live){
 const a=accumulator/STEP,ds=deltaS(car.s,before.s);
 if(!live||Math.abs(ds)>8||Math.abs(car.x-before.x)>3)return keepPose(drawn,car);
 drawn.s=wrapS(before.s+ds*a);drawn.x=before.x+(car.x-before.x)*a;drawn.psi=before.psi+Math.atan2(Math.sin(car.psi-before.psi),Math.cos(car.psi-before.psi))*a;
 drawn.pitch=before.pitch+(car.pitch-before.pitch)*a;drawn.roll=before.roll+(car.roll-before.roll)*a;return drawn;
}

// ---------------------------------------------------------------- camera
const eye=new THREE.Vector3(),aim=new THREE.Vector3(),tmp=new THREE.Vector3(),q=new THREE.Quaternion();let chaseInit=false,driftView=0,showroomAngle=.64;const chaseDir=new THREE.Vector3(0,0,-1);
// Shape diffuse cabin light in body space and let bright surfaces
// retain their contrasts. The windscreen and displays use their own materials.
const CABIN_LIGHT={fill:1.78,day:.76,night:.43};
function cabinLight(on){
 carLighting.cabinFill.value=on?CABIN_LIGHT.fill:0;if(!on)return;
 const box=ride.cabinBox,g=CABIN_LIGHT.night+(CABIN_LIGHT.day-CABIN_LIGHT.night)*sky.state.levels.day;
 carLighting.cabinCenter.value.fromArray(box.center);carLighting.cabinHalf.value.fromArray(box.half);const dusk=sky.state.levels.twilight;
 carLighting.cabinGlow.value.setRGB(g*(.89+dusk*.31),g,g*(1.12-dusk*.19));
 carLighting.cabinInverse.value.copy(body.matrixWorld).invert();updateRim(ride,body);glassAirflow(car.u,ride,quality.post);
}
function viewMaterials(inCar){
 document.body.classList.toggle('cockpit',inCar);
 if(inCar&&ride.cabin&&!ride.display)ride.display=driverDisplay(ride,car.spec.redline);
 if(inCar&&cabinKit&&ride.display&&!ride.setInterior)ride.setInterior=fitCabin(ride,cabinKit);
 if(inCar&&driverKit&&ride.display&&!ride.driver)ride.driver=fitDriver(ride,driverKit,raceSuit);
 for(const r of garageRides){
  const active=inCar&&r===ride;
  r.cabin?.setView(active,false);
  if(r.display)r.display.visible=active;
  const atWheel=active&&started&&!editing&&cam===0&&motionRig.position.z>r.eye[2]-.15;
  r.setInterior?.(atWheel);
  if(r.driver)r.driver.root.visible=atWheel;
 }
}
function updateCamera(dt,time){
 const menu=!started||editing;
 const preview=menu&&ride.id==='p1'&&$('p1-interior').contains(document.activeElement);
 const motion=Number($('motion').value)/100,baseFov=Number($('fov').value)+car.nitroPower*motion*5,speed=Math.hypot(car.u,car.v);
 if(menu){
  viewMaterials(preview);
  motionRig.reset();
  // Show the trim while the picker has focus, without changing the driving camera.
  if(preview){
   body.updateWorldMatrix(true,false);cabinLight(true);post.speedBlur(0);
   camera.position.fromArray(ride.eye).applyMatrix4(body.matrixWorld);
   body.getWorldQuaternion(camera.quaternion);camera.rotateX(-.36);
   camera.fov=68;camera.near=.035;camera.updateProjectionMatrix();chaseInit=false;return;
  }
  // Menu: a slow orbit round the car at the meet.
  cabinLight(false);post.speedBlur(0);
  if(!started&&studio){studio.frame(camera,dt);chaseInit=false;return;}
  if(document.body.classList.contains('ready'))showroomAngle+=dt*.1;
  const a=showroomAngle;camera.position.copy(carPos).add(tmp.set(Math.sin(a)*7.2,1.9,Math.cos(a)*7.2));camera.up.set(0,1,0);camera.lookAt(carPos.x,carPos.y+.8,carPos.z);camera.fov=50;camera.near=.1;camera.updateProjectionMatrix();chaseInit=false;return;
 }
 // The car was just placed (player.matrix by hand): update the world matrix
 // from the root down, or the eye would ride on last frame's pose.
 body.updateWorldMatrix(true,false);
 if(cam===0||cam===1){
  chaseInit=false;
  // Cockpit and bonnet: fixed to the body; the head leans a little against
  // the g-forces and stays nearer level than the body does.
  if(cam===0)eye.set(ride.eye[0]-car.ay*.0032*motion,ride.eye[1]+(ride.id==='bmw'?.013:0),ride.eye[2]-(ride.id==='aventador'?.064:.042)+car.ax*.0025*motion);else eye.fromArray(ride.bonnet);
  eye.applyMatrix4(body.matrixWorld);camera.position.copy(eye);body.getWorldQuaternion(q);camera.quaternion.copy(q);
  camera.rotateX((cam===0?-.11:-.035)+car.pitch*.5);camera.rotateZ(-car.roll*.55);
  if(!courseScene&&speed>20){const buzz=Math.min(1,(speed-20)/60)*motion;camera.rotateX(Math.sin(time*43)*.0007*buzz);camera.rotateZ(Math.sin(time*37+1)*.0006*buzz);}
  camera.near=cam===0?.035:.08;camera.fov=THREE.MathUtils.damp(camera.fov,cam===0?Number(seatView.value)+car.nitroPower*motion*3:baseFov+4,6,dt);
 }else{
  // Chase: normally locked to the heading with only a few hundredths of a
  // second of give, so the car stays square on screen and the road swings
  // the moment the car turns; it keeps its place as the speed builds. Looking
  // round (drag) aims nearer the car the higher the camera goes.
  const fresh=!chaseInit;
  if(!chaseInit){chaseDir.copy(carFwd);chaseInit=true;driftView=0;}
  // Keep the exit visible and let the tail step out in chase view.
  const travel=tmp.copy(carFwd);
  const slide=Math.atan2(-car.v,Math.max(1,car.u))*car.drift;
  if(slide)travel.applyAxisAngle(carUp,slide*.78);
  driftView=THREE.MathUtils.damp(driftView,THREE.MathUtils.smoothstep(Math.abs(slide),.06,.5),6,dt);
  chaseDir.lerp(travel,1-Math.exp(-dt*CHASE.follow)).normalize();
  motionRig.orbit(orbit,CHASE,dt);
  const distance=orbit.distance+.85*driftView;
  const h=Math.sin(orbit.pitch)*distance+.55,back=Math.cos(orbit.pitch)*distance,ahead=CHASE.ahead*clamp(1-(orbit.pitch-CHASE.pitch)*2,0,1);
  const tour=lap?.coastTime||0;
  const pan=tour&&!orbit.dragging&&performance.now()-orbit.lastLook>2600?
   .34*Math.sin(tour*.27)*Math.min(1,tour*.5):0;
  tmp.copy(chaseDir).applyAxisAngle(carUp,orbit.yaw+pan);camera.position.copy(carPos).addScaledVector(tmp,-back).addScaledVector(carUp,h);
  if(!orbit.dragging&&!motionRig.center&&performance.now()-orbit.lastLook>2600){
   orbit.yaw=Math.atan2(Math.sin(orbit.yaw),Math.cos(orbit.yaw))*Math.exp(-dt*1.6);
  }
  const lift=motionRig.clearRoof(camera.position,carUp,drawList,traffic.states,dt,fresh);
  aim.copy(carPos).addScaledVector(carUp,CHASE.aimUp).addScaledVector(tmp,ahead/(1+lift*.46));
  camera.up.copy(carUp).lerp(tmp.set(0,1,0),.6).normalize();camera.lookAt(aim);camera.near=.1;
  camera.fov=THREE.MathUtils.damp(camera.fov,baseFov+CHASE.fov+Math.min(CHASE.widen,speed*.055),5,dt);
  const shake=courseScene?0:Math.max(0,speed-45)/40*motion;if(shake>0){camera.rotateZ(Math.sin(time*37)*.0011*shake);camera.rotateX(Math.sin(time*29+1)*.0008*shake);}

 }
 post.speedBlur(speed,car.r,dt,paused||(lap?.lock&&!lap.coasting)||orbit.dragging?0:blurStrength,cam);
 if(invincible>1.2){camera.position.x+=Math.sin(time*71)*.03*motion;camera.position.y+=Math.cos(time*67)*.015*motion;}
 motionRig.apply(camera,player.matrix,cam,dt);
 // Switch the windshield and cabin with the actual eye position. On
 // every preset the rig stays intact while the camera crosses the glass.
 const local=motionRig.position;
 post.exhaust(body,plume,car.nitroPower,local,blurStrength);
 const seated=motionRig.duration?local.z>ride.bonnet[2]+.09&&local.z<1.18&&local.y<1.53:cam===0;
 viewMaterials(seated);
 const turn=ride.cabin?.update(car.steer);
 if(ride.driver?.root.visible)ride.driver.update(turn,dt);
 cabinLight(seated);
 camera.updateProjectionMatrix();
}

// ---------------------------------------------------------------- other drivers
const remotePoses=new Map(),hash=s=>{let h=0;for(const c of String(s))h=(Math.imul(h,31)+c.charCodeAt(0))|0;return Math.abs(h);};
// tick serializes the state or copies it into a packet before returning.
const localState={};let entrantRoom;
function updatePeers(dt,now){
 const room=lap&&convoy.code;
 if(room!==entrantRoom){
  entrantRoom=room;
  localState.entrant=room?(hash(room+wallet.profile)>>>0).toString(16).padStart(8,"0"):null;
 }
 const s=localState;
 s.sentAt=now;s.lateral=car.v;s.yawRate=car.r;s.slide=car.drift;s.nitro=car.nitroActive;
 s.x=car.x;s.distance=car.s;s.speed=car.u;s.heading=car.psi;s.steer=car.steer;s.score=score;
 s.seed=driveWorld?.seed??SEED;s.flash=afterfire.cooldown>0?afterfire.packet:0;
 s.ready=lap?.ready||0;s.retire=lap?.retire||0;s.race=race.packet();s.car=ride.id;
 s.paint=ride.garage.paint;s.plate=ride.garage.plate;s.plateStyle=ride.garage.plateStyle;
 s.signal=turnSignal.side;s.brake=braking;
 convoy.tick(now,s,fleet);
 for(const [id,p] of convoy.players){let pose=remotePoses.get(id);if(!pose){pose={x:p.x,distance:p.distance,heading:p.heading,steer:0,driver:{id},drawable:{player:true,id:'p'+id,color:10+hash(id)%6,acceleration:0}};remotePoses.set(id,pose);}
  advanceRemote(pose,p,dt,now);
 }
 for(const id of remotePoses.keys())if(!convoy.players.has(id)){remotePoses.get(id).plume?.dispose();remotePoses.get(id).smoke?.dispose();remotePoses.delete(id);}
 if(frameCount%20===0){$('leaderboard').replaceChildren();if(convoy.code&&mode==='hesi'){const entries=[{name:$('driver-name').value+' (you)',score},...convoy.players.values()].sort((a,b)=>b.score-a.score);entries.forEach((p,i)=>{const row=document.createElement('div');row.textContent=`${i+1}  ${p.name}  ·  ${Math.round(p.score)} pts`;$('leaderboard').appendChild(row);});}}
}
// Everything the traffic renderer draws: traffic, rivals, other players.
const drawList=[],rivalCars=new WeakMap();
function drawables(){
 drawList.length=0;for(const t of visible)drawList.push(t);
 for(const r of race.rivals){
  let d=rivalCars.get(r);
  if(!d){d={id:'r'+r.id,kind:KIND.bmw};rivalCars.set(r,d);}
  d.color=r.color;d.distance=r.distance;d.x=r.x;d.psi=r.heading;
  d.speed=r.speed;d.acceleration=r.acceleration;d.braking=r.braking;drawList.push(d);
 }
 for(const [id,pose] of remotePoses){
  const p=convoy.players.get(id),model=MODELS[p?.car],d=pose.drawable;
  if(model)remoteModel(p.car);
  d.kind=model?model.kind:KIND.bmw;d.paint=p?.paint||null;d.plate=p?.plate??null;d.plateStyle=p?.plateStyle;
  d.distance=pose.distance;d.x=pose.x;d.psi=pose.heading;d.steer=pose.steer;d.speed=p?.speed||0;
  d.braking=!!p?.brake;d.signal=p?.signal||0;drawList.push(d);
 }
 return drawList;
}

// ---------------------------------------------------------------- frame
let last=performance.now();
const input={sport:true},mapCar={position:carPos},mapOthers=[],markers=Array.from({length:256},()=>({}));
const fleetKinds=new Set(),audioFrame={};
const garageRides=Object.values(rides),ambient=scene.children.find(o=>o.isHemisphereLight);
function update(dt,time){
 frameCount++;
 input.driftAngle=driftAngle;input.driftCarry=driftCarry;
 input.throttle=input.brake=input.steer=0;
 input.analog=input.driftMode=input.nitro=input.reverse=false;
 if(started&&!paused&&!editing&&!launching){const pad=gamepad();input.throttle=keys.w||keys.arrowup?1:0;input.brake=keys.s||keys.arrowdown?1:0;input.steer=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);input.driftMode=!!keys[' '];input.reverse=!!keys.q;input.nitro=!!keys.shift;
  if(pad){input.throttle=Math.max(input.throttle,pad.throttle);input.brake=Math.max(input.brake,pad.brake);if(pad.steer){input.steer=pad.steer;input.analog=true;}input.driftMode||=pad.driftMode;input.nitro||=pad.nitro;input.reverse||=pad.reverse;}}
 else if(started)input.brake=1;
 const live=started&&!launching&&(!paused||convoy.code);
 if(live){
  recoveryGrace=Math.max(0,recoveryGrace-dt);invincible=Math.max(0,invincible-dt);
  if(lap?.update(dt,car)==='grid')resetGrid();
  if(lap?.coasting)cooldownInput(car,input);
  else if(lap?.lock){
   input.throttle=0;input.brake=1;input.reverse=input.driftMode=input.nitro=false;
   // Stop transmitting motion, smoke and boost once our time is recorded.
   if(lap.me?.retired||lap.data?.closed){
    Object.assign(car,{speed:0,u:0,v:0,r:0,ax:0,ay:0,rpm:car.spec.idle,throttle:0,drift:0,spinSpeed:0,
     wheelSpin:0,tyreSlide:0,nitroActive:false,nitroPower:0,shift:0,boost:0,electric:0});
   }
  }
  const contacts=impacts;contacts.length=0;
  if(lap?.lock&&!lap.coasting)keepPose(before,car);else physics(dt,input,contacts);
  updateTraffic(dt);contactsWithTraffic(contacts);
  if(run.step(dt,contacts))crash();
  if(!paused&&input.throttle&&Math.abs(car.u)<2.5&&contacts.length){stuckTime+=dt;if(stuckTime>1.5)recover();}else stuckTime=Math.max(0,stuckTime-dt);
  const moved=inCity(car.s)?Math.max(0,car.u)*dt:deltaS(car.s,lastS);if(Math.abs(moved)<60)travelled+=Math.max(0,moved);lastS=car.s;
  if(!paused&&!inCity(car.s)){score+=Math.max(0,car.u-20)*dt*.12*combo;scorePasses(dt);}
  wrongWay=!inCity(car.s)&&Math.abs(car.psi)>2.1&&car.u>5?wrongWay+dt:0;if(wrongWay>1&&noticeTime<=0)notice('Wrong way',1);
  if(mode==='hesi')race.update(dt,car,sharedTraffic()?visible:fleet,raceOthers());
 }else updateTraffic(dt);
 if(started&&!launching&&(convoy.code||remotePoses.size))updatePeers(dt,time*1000);
 if(started)placeCar(drawnPose(live));
 else {player.matrix.identity();player.matrixWorldNeedsUpdate=true;carPos.set(0,0,0);carLighting.carOrigin.value.set(0,0,0);}
 const rear=mirrors.prepare(ride,started&&!editing&&cam===0,quality.lean,dt,quality.mirrorWidth);
 traffic.update(drawables(),dt,camera,scene.fog.density,rear,started?player.matrix:null,ride.lamps?.userData.lights,braking,turnSignal);
 if(car!==afterfire.car||!live||paused||lap?.lock)afterfire.reset(car);
 plume.update(ride.id,afterfire.packet,dt,null,live&&!paused&&car.nitroActive,quality.lean,car.v);
 for(const [id,pose] of remotePoses){
  const p=convoy.players.get(id),st=traffic.states.get(pose.drawable.id);
  const burning=st&&(p?.flash||p?.nitro)&&st.pos.distanceToSquared(camera.position)<10000;
  if(burning)pose.plume??=exhaust(scene);
  pose.plume?.update(p?.car,burning?p.flash||0:0,dt,st?.matrix,burning&&p.nitro,true,p?.lateral);
  const near=st&&p&&st.pos.distanceToSquared(camera.position)<(quality.lean?38:76)**2;
  if(near&&p.slide>.12)pose.smoke??=tyreSmoke(scene);
  if(pose.smoke){
   // Keep ageing the existing wake after the remote car leaves draw range.
   if(near){
    pose.spec=SPECS[p.car]||SPECS.bmw;pose.v=p.lateral;pose.r=p.yawRate;
    pose.u=p.speed;pose.spinSpeed=0;pose.drift=p.slide;
   }else pose.u=pose.v=pose.r=pose.drift=0;
   pose.smoke(pose,st?.matrix,dt,true,nightUniforms.lamps.value,sky.state.lightDir);
  }
 }
 carLights(input);
 if(!started)lampUniforms.lampNight.value=1;
 if(live){
  sparks(car,player.matrix,dt,impacts,quality.lean);
  smoke(car,player.matrix,dt,quality.lean,nightUniforms.lamps.value,sky.state.lightDir);
  if(courseScene)rubber(car,player.matrix,dt,courseScene.course);
 }
 ride.wheels?.update(live?car.u*dt:0,car.steer,live?(car.u+car.spinSpeed)*dt:0);
 updateCamera(dt,time);
 world?.cull(camera,Math.min(quality.worldRange,quality.lean?1250:2700));
 const clock=convoy.roomClock,shared=started&&clock.sky;
 const local=performance.now(),elapsed=shared?clock.elapsed(local):null;
 const worldTime=elapsed??time;
 if(started){
  syncRoomSky(clock.sky);
  sky.update(worldTime,camera,shared?clock.now(local):Date.now());
  sunThroughClouds(moon,carPos,sky.state,worldTime);
  updateWoodLight(carPos,sky.state.lightDir,quality.lean,quality.reflections<256);
  climate.update(dt,sky.state,quality.lean,carFwd,car.u,!!courseScene,courseScene?curveS:car.s-GRAND.start,carPos,elapsed);
 }
 const lamps=started?daylight():1;
 updateRoadLights(player.matrix,ride.headlamps[0],started?lamps:0,quality.headlights);
 footprint(car.spec,lamps,braking,started&&car.reverse,plume.active?plume.intensity:0);
 if(!started&&studio){studio.light();moon.intensity=.09;ambient.intensity=.28;nightUniforms.lamps.value=1;}corridor?.(camera,lamps,quality.worldRange);scenery?.update(camera,lamps,worldTime,car.s);courseScene?.update(worldTime,lamps,lap?.elapsed,camera,curveS);nightUniforms.time.value=worldTime;
 for(const l of headlights)l.intensity=started&&quality.headlights?55*lamps:0;
 moon.target.position.copy(carPos);moon.position.copy(carPos).addScaledVector(moon.userData.dir||tmp.set(0,1,0),150);
 audio.cockpit=cam===0;if(frameCount%6===0)audio.room=courseScene?acoustics(ridgeTunnel(curveS)?'tunnel':'open',false):acoustics(section(car.s),isCovered(roadIndex(car.s),localS(car.s)));audioFrame.active=started&&!paused;audioFrame.dt=dt;audio.update(car,audioFrame);
 const revs=indicatedRpm(car);
 if(ride.display?.visible)ride.display.update(car,revs,!started,sky.state.levels.day,dt,courseScene?.course,courseScene?curveS:car.s-GRAND.start);
 instruments(ride.id,ride.label,car.spec.redline,revs,dt);
 if(frameCount%3===0)hud();
 if(noticeTime>0){noticeTime-=dt;if(noticeTime<=0)$('notice').textContent='';}
 if(started&&routeMap&&frameCount%2===0){
  mapOthers.length=0;
  for(const t of visible)mark(t,t.kind,false,false,'');
  for(const r of race.rivals)mark(r,0,true,false,r.name);
  for(const [id,pose] of remotePoses)mark(pose,0,false,true,convoy.players.get(id)?.name||'');
  mapCar.distance=car.s;mapCar.x=car.x;mapCar.heading=Math.atan2(carFwd.x,-carFwd.z);
  routeMap.update(mapCar,mapOthers);
 }
}
function mark(t,kind,rival,player,name){
 const marker=markers[mapOthers.length];if(!marker)return;
 roughPosition(t.distance,t.x,POS);marker.x=POS.x;marker.z=POS.z;marker.kind=kind;
 marker.rival=rival;marker.player=player;marker.name=name;mapOthers.push(marker);
}
// The car's lamps: brake lamps with the pedal, reversing lights in reverse,
// the indicator (and its relay ticking), the dash arrows.
const arrows=[['turn-left',-1],['turn-right',1]];
function carLights(input){
 if(!started)turnSignal.side=0;else turnSignal.update(car);
 braking=started&&(input.brake>.05||car.under>.5);const side=turnSignal.side,flash=side?blink(traffic.clock,turnSignal.start).on:false;
 const lamps=ride.lamps;if(lamps){lamps.geometry.attributes.aLampState.setXYZW(0,braking?1:0,side,turnSignal.start,1+(car.reverse&&started?2:0));lamps.geometry.attributes.aLampState.needsUpdate=true;
  // Never seen from the driver's seat in the Low cockpit.
  lamps.visible=!(cam===0&&qualityName==='low');}
 if(flash!==ticking){ticking=flash;if(side||!flash)audio.tick(flash);}
 for(const [id,s] of arrows){const on=flash&&side===s,el=$(id);if(el.classList.contains('on')!==on)el.classList.toggle('on',on);}
}
function hud(){
 const slip=Math.abs(Math.atan2(car.v,Math.max(1,car.u)))*180/Math.PI;
 const tank=Math.round(car.nitro*100),gauge=$('nitro');
 if(gauge.value!==tank)gauge.value=tank;
 gauge.classList.toggle('firing',car.nitroActive);
 gauge.classList.toggle('empty',tank===0);
 $('slip-indicator').hidden=car.drift<.16||slip<5;
 if(!$('slip-indicator').hidden){
  hudText('slip-degrees',Math.round(slip)+'°');
  $('slip-indicator').style.setProperty('--angle',Math.min(100,Math.round(slip*1.25))+'%');
 }
 const gear=!started||paused?'P':car.reverse?'R':Math.abs(car.u)<.5?'N':'D',mph=Math.round(Math.hypot(car.u,car.v)*2.23694);
 hudText('performance',Math.round(fps)+' FPS');
 hudText('speed',mph);if(dash.dataset.gear!==gear)dash.dataset.gear=gear;hudText('gear',gear==='D'?car.gear:gear);
 hudText('score',Math.floor(score).toLocaleString());hudText('distance',(travelled/MILE).toFixed(2));hudText('combo',combo>1?`${combo.toFixed(1)}×`:'');hudText('camera-label',cam===0?CARS[ride.id].cockpit:cam===1?'BONNET CAMERA':'CHASE CAMERA');
 // The dash clock tells the time in the scene: Chicago's clock when the sky is
 // live, the fixed sky's own hour for Day, Sunset and Night.
 const st=sky.state,live=st.mode==='live'&&st.clock,minutes=live?st.clock.hour*60+st.clock.minute:Math.round(st.hour*60)%1440;
 if(live||Number.isFinite(st.hour)){const hh=Math.floor(minutes/60),h=hh%12||12;hudText('dash-clock',`${h}:${String(minutes%60).padStart(2,'0')} ${hh<12?'AM':'PM'}`);}
}
function frameLoop(now){
 requestAnimationFrame(frameLoop);if(launching){last=now;return;}
 // A 20 FPS display can alternate 33 and 67 ms frames. Keep both in
 // simulation time, while bounding catch-up after a stall to 20 steps.
 const raw=Math.max(.001,(now-last)/1000),dt=Math.min(raw,.08);
 last=now;fps=THREE.MathUtils.damp(fps,1/raw,2,dt);
 update(dt,now/1000);
 if(!started&&studio&&modelReady&&!loading)studio.reflect(camera,dt,quality.physical);
 if(started&&(!paused||roadReflections.dirty))roadReflections.render(renderer,scene,carPos,ride);
 mirrors.render(renderer,scene,ride);
 if(cam===0&&(post.blur.enabled||post.ao))mirrors.project(camera,post.blur.uniforms);
 post.render(dt);
 if(frameCount%30===0){
  const d=renderer.domElement.dataset,info=renderer.info.render;let brakingCount=0;fleetKinds.clear();
  for(const t of visible){fleetKinds.add(t.kind);if(t.braking)brakingCount++;}
  d.trafficCount=visible.length;d.drawCalls=info.calls;d.triangles=info.triangles;d.renderRatio=renderer.getPixelRatio();
  d.speed=car.u.toFixed(2);d.distance=car.s.toFixed(1);d.x=car.x.toFixed(1);d.quality=qualityName;d.peers=convoy.players.size;
  d.trafficModels=Array.from(fleetKinds).join(',');d.brakingCars=brakingCount;
 }
}
requestAnimationFrame(frameLoop);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setPixelRatio(pixelRatio());renderer.setSize(innerWidth,innerHeight);post.setSize(innerWidth,innerHeight);});
window.gameDiagnostics=()=>({mode,layout:pool(),heat:lap?.data,started:started&&!launching,loading:launching,paused,car:ride.id,speed:car.u,distance:car.s,x:car.x,psi:car.psi,gear:car.gear,rpm:car.rpm,nitro:car.nitro,nitroActive:car.nitroActive,score,combo,modelReady,trafficReady,trafficCount:visible.length,camera:cam,fps:Math.round(fps),peers:convoy.players.size,room:convoy.code,quality:qualityName,race:race.status()});
window.gameDebug={remotePoses,audio,car:()=>car,fleet:()=>fleet,visible:()=>visible,traffic,turnSignal,setCar:(s,x,u=0)=>{car.s=wrapS(s);car.x=x;car.u=u;car.v=car.r=car.psi=0;lastS=car.s;chaseInit=false;},keys,start,race,camera,renderer,scene,get course(){return courseScene?.course;},setCam:c=>{cam=c;},orbit,post,sky,get scenery(){return scenery;},setTime:applyTime,setWeather:applyWeather,climate,useRide,rides,ride:()=>ride,body,convoy,cabinLight:CABIN_LIGHT};
