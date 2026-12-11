import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {QUALITY,renderScale,DynamicResolution} from './performance.js';
import {TRACK_LENGTH,wrapS,deltaS,frame,deckPoint,basis,bounds,meetSpawn,laneOffset,LANES,EDGE} from './track.js';
import {CAR,createCar,stepCar,resolveBarriers,collideCar} from './car-physics.js';
import {buildWorld} from './world.js';
import {buildCity,isWater} from './city.js';
import {lighting,TIME_MODES} from './graphics.js';
import {nightUniforms,carLighting,streetLitVehicle,MODE,LAMP_POWER} from './night-materials.js';
import {Post} from './post.js';
import {CarAudio} from './car-audio.js';
import {TrafficRenderer} from './traffic-render.js';
import {stepCircuitTraffic,nearbyTraffic,roughPosition,TOTAL_TRAFFIC} from './circuit-traffic.js';
import {KIND,WIDTHS,MASSES} from './traffic-config.js';
import {selectWorld} from './drive-world.js';
import {snapshotTraffic} from './traffic-snapshot.js';
import {RunState} from './run-state.js';
import {rigBMW} from './wheels.js';
import {fixBMWGlass,lowCarMaterials} from './car-materials.js';
import {prepareCarLOD} from './geometry-lod.js';
import {rigCockpit} from './bmw-cockpit.js';
import {RouteMap} from './route-map.js';
import {Convoy} from './multiplayer.js';
import {smoothRemote} from './remote-pose.js';
import {Race} from './race.js';
import {loadGarage,saveGarage,garageRig,PAINTS,paintName,drawPlate,cleanPlate} from './garage.js';
import {modelLamps,lampMaterial,lampMesh,blink,TurnSignal,BMW_LAMPS} from './vehicle-lamps.js';
import {bmwLampParts} from './bmw-traffic.js';

const $=id=>document.getElementById(id),clamp=THREE.MathUtils.clamp,MILE=1609.344,dash=$('dash'),hudCache=new Map();
const hudText=(id,value)=>{value=String(value);if(hudCache.get(id)!==value){hudCache.set(id,value);$(id).textContent=value;}};
const SEED=38127,QUALITY_LEVEL=['low','balanced','high','ultra','max'];

// ---------------------------------------------------------------- renderer
let qualityName='balanced';try{qualityName=localStorage.getItem('northline-quality')||'balanced';}catch{}if(!QUALITY[qualityName])qualityName='balanced';let quality=QUALITY[qualityName];
// No multisampling on the canvas: Balanced and up draw through post-processing
// with its own MSAA, and on Low (drawn straight to the canvas) it cost weak
// GPUs a large share of the frame.
const renderer=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance',stencil:false});
// Dynamic resolution (Low): the render scale follows the frame rate.
const dynamicResolution=new DynamicResolution();
const pixelRatio=()=>renderScale(quality,devicePixelRatio)*(quality.dynamic&&!quality.post?dynamicResolution.scale:1);
renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(pixelRatio());renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.shadowMap.enabled=quality.shadows>0;renderer.shadowMap.type=THREE.PCFSoftShadowMap;$('world').appendChild(renderer.domElement);
const scene=new THREE.Scene();scene.fog=new THREE.FogExp2('#141a26',.00042);
const camera=new THREE.PerspectiveCamera(56,innerWidth/innerHeight,.05,9500);scene.add(camera);
scene.add(new THREE.HemisphereLight('#24324f','#3b2a1c',.55));
const moon=new THREE.DirectionalLight('#9fb4ff',.42);moon.castShadow=quality.shadows>0;moon.shadow.bias=-.0004;moon.shadow.normalBias=.03;Object.assign(moon.shadow.camera,{left:-40,right:40,top:40,bottom:-40,near:1,far:300});scene.add(moon,moon.target);
// The sky: Chicago's real sun and moon (Live), or a fixed day, sunset or night.
let timeMode='live';try{timeMode=localStorage.getItem('northline-time')||'live';}catch{}if(!TIME_MODES.includes(timeMode))timeMode='live';
const sky=lighting(scene,renderer,moon);sky.setMode(timeMode);
const post=new Post(renderer,scene,camera);

// ---------------------------------------------------------------- the city
const city=buildCity(scene),world=buildWorld(scene);
// Lamp heads, car park lamps and the bridge's cable lights: lit from dusk to dawn.
const lampHeads=['lamp','parkLamp','cable'].map(k=>({material:world.materials[k],on:world.materials[k].color.clone(),off:new THREE.Color(k==='cable'?'#3a3d42':'#6d6e6c')}));

// ---------------------------------------------------------------- the car
// player: on the deck, turned by the heading. body: the sprung mass, pitching
// and rolling about its centre of mass on the suspension; the wheels stay
// with the player, on the road.
const player=new THREE.Group();player.matrixAutoUpdate=false;scene.add(player);
const body=new THREE.Group();body.name='BMW body';player.add(body);
const PIVOT=new THREE.Vector3(0,.55,0),pivot=new THREE.Vector3();
const headlights=[-1,1].map(side=>{const l=new THREE.SpotLight('#fff1dc',0,140,.36,.5,1.4);l.position.set(side*.72,.72,-2.1);l.target.position.set(side*.9,-.6,-34);l.visible=false;body.add(l,l.target);return l;});
// Every light also lights what the towers' reflection probe sees (layer 1).
scene.traverse(o=>{if(o.isLight)o.layers.enable(1);});
let carModel=null,wheelRig=null,cabinRig=null,carLOD=null,carLow=null,carLamps=null,modelReady=false,trafficReady=false;
// The garage (paint, finish, plates): loaded from this browser, applied once the car is in.
let garage=loadGarage(),applyGarage=null;const carPaints=new Set(),carPlates=[];
const traffic=new TrafficRenderer(scene,200);
function readyToDrive(){if(!modelReady||!trafficReady)return;traffic.addBMW(player);
 // After the traffic BMWs are taken from the model, so they keep their own paint and plates.
 applyGarage=garageRig({paints:[...carPaints],plates:carPlates,makeCanvas:(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h}),
  makeTexture:canvas=>{const t=new THREE.CanvasTexture(canvas);t.flipY=false;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;}});
 garage=applyGarage(garage);
$('start').disabled=false;$('start').textContent='Drive';$('load-status').textContent='Ready to drive';refreshServers();}
new GLTFLoader().load('./assets/bmw.glb',gltf=>{
 const model=gltf.scene,b=new THREE.Box3().setFromObject(model),s=b.getSize(new THREE.Vector3());model.rotation.y=Math.PI;model.scale.setScalar(4.65/Math.max(s.x,s.z));b.setFromObject(model);const center=b.getCenter(new THREE.Vector3());model.position.sub(center);model.position.y-=b.min.y-center.y;
 model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});fixBMWGlass(model);body.add(model);
 // The light guides and the centre light are lit by the car's lamps (below),
 // not by their own glow, so they can flash and go dark.
 model.traverse(o=>{if(o.isMesh&&/^(emit|wmit_red)$/.test(o.material.name))o.material.emissive.set(0);});
 // The garage paints the body and redraws the plates: the rear plate's face fills its
 // texture, the narrow front one sits in a band of its square texture.
 model.traverse(o=>{if(!o.isMesh)return;for(const m of [].concat(o.material)){if(/PaintTNR/.test(m.name))carPaints.add(m);
  if(m.name==='Material'&&!carPlates.some(p=>p.material===m))carPlates.push({material:m,size:[1024,256],uv:[-.08,.33,1.036,.604]});
  if(/ManufacturerPlateA_/.test(m.name)&&!carPlates.some(p=>p.material===m))carPlates.push({material:m,size:[512,256],uv:[0,0,1,1]});}});carModel=model;
 player.updateMatrixWorld(true);wheelRig=rigBMW(model,player);cabinRig=rigCockpit(model,body);carLOD=prepareCarLOD(player);carLow=lowCarMaterials(body);
 const lit=new Set();player.traverse(o=>{if(o.isMesh)for(const m of [].concat(o.material))if(!lit.has(m)){lit.add(m);streetLitVehicle(m);}});
 for(const g of cabinRig.glazing)for(const m of [].concat(g.inside))streetLitVehicle(m);
 // Low: compile the cockpit's lighter materials now (the driver's GPU does it in
 // the background), so the first switch to the cockpit does not stall.
 if(quality.lowCar){carLow(true,true);renderer.compileAsync(body,camera,scene).catch(()=>{});carLow(true,false);}
 // The car's own lamps: light blades (tail and brake), sequential indicators,
 // light guides, headlights and reversing lights, on the sprung body.
 {const {parts,map}=bmwLampParts(model,body);carLamps=lampMesh(modelLamps(parts,BMW_LAMPS).geometry,lampMaterial(map),1);parts.forEach(p=>p.geometry.dispose());carLamps.count=1;carLamps.setMatrixAt(0,new THREE.Matrix4());carLamps.name='BMW lamps';body.add(carLamps);}
 modelReady=true;readyToDrive();
},undefined,e=>{console.error(e);$('load-status').textContent='BMW could not load. Reload to try again.';});
traffic.load().then(()=>{trafficReady=true;readyToDrive();}).catch(e=>{console.error(e);$('load-status').textContent='Traffic models could not load. Reload to try again.';});

// ---------------------------------------------------------------- state
const spawn0=meetSpawn(0);
let car=createCar(spawn0.distance,spawn0.x),started=false,paused=false,editing=false,cam=2,score=0,combo=1,comboTimer=0,invincible=0,noticeTime=0,travelled=0,lastS=car.s,frameCount=0,fps=60,recoveryGrace=0,stuckTime=0,wrongWay=0;
const keys={},run=new RunState(),audio=new CarAudio(),turnSignal=new TurnSignal();let braking=false,ticking=false;
let driveWorld=selectWorld(null,SEED),fleet=driveWorld.fleet;
const race=new Race({notice:(t,s)=>notice(t,s),hud:$('race-hud'),onFinish:(place,total)=>{const prize=[6000,3500,2000,1000][place-1]||500;score+=prize*Math.max(1,total-1)/3;}});
$('traffic-population').textContent=TOTAL_TRAFFIC.toLocaleString();
const routeMap=new RouteMap($('route-map'),{waterAt:isWater});
const convoy=new Convoy(status=>{$('room-status').textContent=status;$('online-status').textContent=status;if(convoy.code)$('room-code').value=convoy.code;},welcome=>{start(welcome.seed,Number(welcome.slot)||0);if(Number.isFinite(welcome.distance)){car.s=wrapS(welcome.distance);if(Number.isFinite(welcome.x))car.x=welcome.x;lastS=car.s;}notice('Joined '+(convoy.serverName||'the room'));});
function useWorld(seed){const next=selectWorld(driveWorld,seed);if(next===driveWorld)return;driveWorld=next;fleet=next.fleet;}
function notice(text,seconds=2){$('notice').textContent=text;noticeTime=seconds;}

// ---------------------------------------------------------------- quality
function applyQuality(){
 qualityName=$('quality').value;if(!QUALITY[qualityName])qualityName='balanced';$('pause-quality').value=qualityName;quality=QUALITY[qualityName];try{localStorage.setItem('northline-quality',qualityName);}catch{}
 dynamicResolution.reset(quality.dynamic||1);renderer.setPixelRatio(pixelRatio());renderer.setSize(innerWidth,innerHeight);
 renderer.shadowMap.enabled=quality.shadows>0;moon.castShadow=quality.shadows>0;
 if(quality.shadows){moon.shadow.mapSize.set(quality.shadows,quality.shadows);const r=quality.shadows>=4096?60:quality.shadows>=2048?48:36;Object.assign(moon.shadow.camera,{left:-r,right:r,top:r,bottom:-r});moon.shadow.camera.updateProjectionMatrix();}
 if(moon.shadow.map){moon.shadow.map.dispose();moon.shadow.map=null;}
 post.configure(quality);post.setSize(innerWidth,innerHeight);
 city.quality(quality);traffic.range=quality.trafficRange;traffic.low=qualityName==='low';traffic.lamps=quality.glow;
 nightUniforms.wetness.value=quality.wet;nightUniforms.quality.value=QUALITY_LEVEL.indexOf(qualityName);
 scene.userData.fogScale=qualityName==='low'?1.5:1;scene.fog.density=(scene.userData.fogDensity||.00042)*scene.userData.fogScale;
 // Shader programs depend on the number of lights: switched only here.
 for(const l of headlights)l.visible=quality.headlights;
}
$('quality').value=qualityName;$('quality').onchange=applyQuality;$('pause-quality').onchange=()=>{$('quality').value=$('pause-quality').value;applyQuality();};
applyQuality();
function applyTime(mode){timeMode=TIME_MODES.includes(mode)?mode:'live';for(const id of ['time-of-day','pause-time'])$(id).value=timeMode;try{localStorage.setItem('northline-time',timeMode);}catch{}sky.setMode(timeMode);}
for(const id of ['time-of-day','pause-time'])$(id).onchange=()=>applyTime($(id).value);
applyTime(timeMode);
// Daylight: street and car park lamps, window glow, headlights and the
// light pools under traffic follow the sun.
const skyAmbient=new THREE.Color();
function daylight(){
 const L=sky.state.levels,lamps=L.lamps,hemi=scene.children.find(o=>o.isHemisphereLight);
 nightUniforms.lamps.value=lamps;nightUniforms.lampPower.value=LAMP_POWER.lamp*lamps;nightUniforms.parkPower.value=LAMP_POWER.park*lamps;nightUniforms.uplightPower.value=LAMP_POWER.uplight*lamps;
 nightUniforms.windowGlow.value=.06+.94*lamps;nightUniforms.officeLights.value=sky.state.windows.office;nightUniforms.homeLights.value=sky.state.windows.home;
 if(hemi)nightUniforms.skyAmbient.value.copy(hemi.color).multiplyScalar(hemi.intensity*(.08+.92*L.day));
 for(const h of lampHeads)h.material.color.copy(h.off).lerp(h.on,lamps);
 traffic.lamps=quality.glow;traffic.night=lamps;traffic.poolLevel=lamps;
 return lamps;
}

// ---------------------------------------------------------------- session
function start(sharedSeed,slot=0){
 if(!modelReady||!trafficReady)return;audio.start();useWorld(Number.isInteger(sharedSeed)?sharedSeed:(convoy.code?driveWorld.seed:SEED));
 const spawn=meetSpawn(slot);car=createCar(spawn.distance,spawn.x);lastS=car.s;recoveryGrace=2;stuckTime=0;run.reset();race.cancel();
 orbit.yaw=0;orbit.pitch=CHASE.pitch;orbit.distance=CHASE.distance;started=true;paused=false;editing=false;score=0;combo=1;comboTimer=0;invincible=0;travelled=0;passStates.clear();chaseInit=false;
 cam=Number($('view').value);document.body.classList.add('playing');$('pause-panel').hidden=true;$('start').textContent='Drive';Object.keys(keys).forEach(k=>keys[k]=false);
 notice('Northline meet · drive out onto the expressway',3);
}
function pause(){if(!started)return;paused=!paused;editing=false;$('pause-panel').hidden=!paused;$('pause-stats').innerHTML=`<span><b>${Math.round(score).toLocaleString()}</b>PTS</span><span><b>${(travelled/MILE).toFixed(2)}</b>MI</span><span><b>${Math.floor(travelled/TRACK_LENGTH)+1}</b>LAP</span>${convoy.code?'<em>Multiplayer traffic continues while paused</em>':''}`;Object.keys(keys).forEach(k=>keys[k]=false);}
function resume(){paused=false;editing=false;$('pause-panel').hidden=true;document.body.classList.add('playing');}
const VIEWS=[2,0,1];function cycleCamera(){cam=VIEWS[(VIEWS.indexOf(cam)+1)%VIEWS.length];$('view').value=String(cam);}
// Back on the road: the lane with the most room around the car, standing still.
function recover(){
 if(!started||paused)return;let best=1,room=-1;
 for(let lane=0;lane<LANES;lane++){const x=laneOffset(lane);let gap=Infinity;for(const t of visible)if(Math.abs(t.x-x)<2.6)gap=Math.min(gap,Math.abs(deltaS(t.distance,car.s)));if(gap>room){room=gap;best=lane;}}
 if(car.x<=EDGE.right)car.x=laneOffset(best);
 Object.assign(car,{psi:0,u:0,v:0,r:0,steer:0,hand:0,released:0,yawAcc:0,ax:0,ay:0,reverse:false,gear:1});recoveryGrace=2.5;stuckTime=0;notice('Recovered');
}
function raceOthers(){const list=[];for(const [id,p] of convoy.players){const pose=remotePoses.get(id);list.push(pose?{...p,distance:pose.distance,x:pose.x}:p);}return list;}
function toggleRace(){if(!started||paused)return;race.toggle(car,{traffic:convoy.snapshot&&!convoy.isHost?visible:fleet,players:raceOthers()});}
$('start').onclick=()=>{if(editing){resume();return;}start();};$('pause').onclick=pause;$('resume').onclick=resume;$('restart').onclick=()=>start();
$('settings').onclick=()=>{editing=true;document.querySelector('[data-tab=drive]').click();$('pause-panel').hidden=true;document.body.classList.remove('playing');$('start').textContent='Return to driving';};
$('sound').onclick=()=>{audio.muted=!audio.muted;$('sound').textContent=audio.muted?'Sound off':'Sound on';};$('touch-camera').onclick=cycleCamera;
$('race-start').onclick=()=>{resume();toggleRace();};$('touch-race').onclick=toggleRace;

// ---------------------------------------------------------------- input
// The chase cam: a sim racer's, low and close behind the car. The orbit
// (elevation, rad) and distance (m) put the camera 2 m up and 5.9 m back;
// it follows the car's heading at follow (1/s) and looks at a point aimUp
// (m) above the road and ahead (m) past the car, about 5 degrees down; the
// field of view is the setting plus fov, widening by up to widen at speed.
const CHASE={pitch:.24,distance:6.1,follow:16,aimUp:1.05,ahead:5,fov:2,widen:5};
const orbit={yaw:0,pitch:CHASE.pitch,distance:CHASE.distance,dragging:false,lastX:0,lastY:0,lastLook:0};
const canvas=renderer.domElement;canvas.style.touchAction='none';
canvas.addEventListener('pointerdown',e=>{if(!started||paused||editing)return;if(cam!==2){cam=2;$('view').value='2';}orbit.dragging=true;orbit.lastX=e.clientX;orbit.lastY=e.clientY;orbit.lastLook=performance.now();canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(!orbit.dragging)return;orbit.yaw-=(e.clientX-orbit.lastX)*.006;orbit.pitch=clamp(orbit.pitch+(e.clientY-orbit.lastY)*.004,.04,1.05);orbit.lastX=e.clientX;orbit.lastY=e.clientY;orbit.lastLook=performance.now();});
for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{orbit.dragging=false;orbit.lastLook=performance.now();});
canvas.addEventListener('wheel',e=>{if(!started||paused||cam!==2)return;e.preventDefault();orbit.distance=clamp(orbit.distance+e.deltaY*.008,4.4,14);},{passive:false});
document.querySelectorAll('[data-tab]').forEach(button=>button.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('selected',b===button));for(const id of ['drive','garage','camera','convoy'])$('tab-'+id).hidden=id!==button.dataset.tab;});
// Garage: paint swatches, a custom colour, the finish and the plates. Every
// change shows on the car at once and is saved in this browser.
const swatches=$('paint-swatches');
for(const [hex,name] of PAINTS){const b=document.createElement('button');b.type='button';b.setAttribute('role','radio');b.dataset.paint=hex;b.title=name;b.setAttribute('aria-label',name);b.style.setProperty('--paint',hex);b.onclick=()=>setGarage({paint:hex});swatches.insertBefore(b,$('paint-custom'));}
for(const b of $('paint-finish').children)b.onclick=()=>setGarage({finish:b.dataset.finish});
function showGarage(){
 for(const b of swatches.querySelectorAll('button'))b.setAttribute('aria-checked',String(b.dataset.paint===garage.paint));
 for(const b of $('paint-finish').children)b.setAttribute('aria-checked',String(b.dataset.finish===garage.finish));
 const custom=paintName(garage.paint)==='Custom';$('paint-custom').classList.toggle('picked',custom);$('paint-custom').value=garage.paint;
 $('paint-label').textContent=paintName(garage.paint);$('plate-style').value=garage.plateStyle;
 if(document.activeElement!==$('plate-text'))$('plate-text').value=garage.plate;
 const preview=$('plate-preview');preview.parentElement.style.setProperty('--paint',garage.paint);drawPlate(preview.getContext('2d'),{w:preview.width,h:preview.height,text:garage.plate,style:garage.plateStyle});
}
function setGarage(change){garage=saveGarage({...garage,...change});if(applyGarage)garage=applyGarage(garage);showGarage();}
$('paint-custom').oninput=()=>setGarage({paint:$('paint-custom').value});
$('plate-text').oninput=()=>{const field=$('plate-text'),text=cleanPlate(field.value);
 // Capitals and allowed characters only, with the caret kept where it was.
 if(text!==field.value){const at=cleanPlate(field.value.slice(0,field.selectionStart??field.value.length)).length;field.value=text;field.setSelectionRange(at,at);}
 setGarage({plate:text});};
$('plate-text').onblur=showGarage;$('plate-style').onchange=()=>setGarage({plateStyle:$('plate-style').value});
// The plates are drawn in Barlow: draw them again once it has loaded.
showGarage();document.fonts?.load('600 40px Barlow').then(()=>{showGarage();if(applyGarage)garage=applyGarage(garage,true);}).catch(()=>{});
$('fov').oninput=()=>{$('fov-label').textContent=$('fov').value+'°';};$('motion').oninput=()=>{$('motion-label').textContent=$('motion').value+'%';};$('view').onchange=()=>cam=Number($('view').value);
$('quick-join').onclick=()=>{if(modelReady&&trafficReady)convoy.joinServer('',$('driver-name').value);};$('refresh-servers').onclick=refreshServers;
async function refreshServers(){const list=$('server-list');list.textContent='Loading servers…';try{const response=await fetch('/api/rooms');if(!response.ok)throw Error();const rooms=await response.json();if(!Array.isArray(rooms))throw Error();$('quick-join').disabled=!modelReady||!trafficReady;$('quick-join').textContent='Quick Join · 20-player servers';list.replaceChildren();for(const room of rooms){const button=document.createElement('button');button.textContent=room.name+' · '+room.players+'/20 drivers';button.disabled=room.players>=20||!modelReady||!trafficReady;button.onclick=()=>convoy.joinServer(room.id,$('driver-name').value);list.append(button);}}catch{$('quick-join').disabled=true;$('quick-join').textContent='Public servers offline';list.textContent='This game link has no live public server. Private rooms below still connect directly with friends.';}}
refreshServers();
$('host').onclick=()=>convoy.open(true,'',$('driver-name').value);$('join').onclick=()=>convoy.open(false,$('room-code').value,$('driver-name').value);$('leave').onclick=()=>convoy.leave();
addEventListener('keydown',e=>{
 if(['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName))return;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(e.key))e.preventDefault();keys[e.key.toLowerCase()]=true;if(e.repeat)return;
 const k=e.key.toLowerCase();if(e.key==='Escape'){if(editing)resume();else pause();}if(k==='c')cycleCamera();if(k==='z'||k==='x')indicate(k==='z'?-1:1);if(k==='m')routeMap.toggle();if(k==='v'){orbit.yaw=0;orbit.pitch=CHASE.pitch;orbit.distance=CHASE.distance;}if(k==='r'&&started)start();if(k==='b')recover();if(k==='t')toggleRace();
});
addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
// Indicators: Z left, X right (LB and RB on a gamepad, or the dash arrows);
// press again to cancel. They cancel themselves after a lane change or turn.
function indicate(side){if(started)turnSignal.press(side,traffic.clock,car.x);}
for(const [id,side] of [['turn-left',-1],['turn-right',1]])$(id).onpointerdown=e=>{e.preventDefault();indicate(side);};
addEventListener('blur',()=>{Object.keys(keys).forEach(k=>keys[k]=false);if(started&&!paused&&!convoy.code&&!race.active)pause();});
document.querySelectorAll('[data-key]').forEach(b=>{b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);keys[b.dataset.key]=true;};b.onpointerup=b.onpointercancel=()=>keys[b.dataset.key]=false;});
// Gamepads and wheels: analogue steering and pedals (standard mapping:
// left stick, right and left triggers, A/B handbrake, X reverse, Y camera,
// LB/RB indicators).
let padCamera=false,padTurn=0;
function gamepad(){
 const pads=navigator.getGamepads?.()||[];
 for(const p of pads){if(!p||!p.connected)continue;const dz=v=>Math.abs(v)<.07?0:(v-Math.sign(v)*.07)/.93;
  const steer=dz(p.axes[0]||0),throttle=p.buttons[7]?.value||0,brake=p.buttons[6]?.value||0,y=!!p.buttons[3]?.pressed;
  if(y&&!padCamera)cycleCamera();padCamera=y;
  const turn=p.buttons[4]?.pressed?-1:p.buttons[5]?.pressed?1:0;if(turn&&turn!==padTurn)indicate(turn);padTurn=turn;
  if(Math.abs(steer)>0||throttle>.02||brake>.02||p.buttons.some(b=>b.pressed))return {steer:Math.sign(steer)*Math.pow(Math.abs(steer),1.3),throttle,brake,handbrake:!!(p.buttons[0]?.pressed||p.buttons[1]?.pressed),reverse:!!p.buttons[2]?.pressed};}
 return null;
}

// ---------------------------------------------------------------- road and car pose
const RF={},RB={},BOUND={};
function road(s,out){frame(s,RF);out.k=RF.k;out.g=RF.g;out.b=RF.b;frame(s+2.5,RB);const ahead=RB.g;frame(s-2.5,RB);out.vc=(ahead-RB.g)/5;return out;}
const BASIS={f:[0,0,0],r:[0,0,0],u:[0,0,0]},POS={},carFwd=new THREE.Vector3(0,0,-1),carUp=new THREE.Vector3(0,1,0),carPos=new THREE.Vector3();
// The car in the world: the deck under it, turned by its heading; the body
// on its springs.
function placeCar(p=car){
 basis(p.s,BASIS);deckPoint(p.s,p.x,0,POS);const f=BASIS.f,r=BASIS.r,u=BASIS.u,c=Math.cos(p.psi),s=Math.sin(p.psi);
 const fx=f[0]*c+r[0]*s,fy=f[1]*c+r[1]*s,fz=f[2]*c+r[2]*s,rx=r[0]*c-f[0]*s,ry=r[1]*c-f[1]*s,rz=r[2]*c-f[2]*s;
 player.matrix.set(rx,u[0],-fx,POS.x,ry,u[1],-fy,POS.y,rz,u[2],-fz,POS.z,0,0,0,1);player.matrixWorldNeedsUpdate=true;
 carFwd.set(fx,fy,fz);carUp.set(u[0],u[1],u[2]);carPos.set(POS.x,POS.y,POS.z);
 body.rotation.set(-p.pitch,0,p.roll);pivot.copy(PIVOT).applyEuler(body.rotation);body.position.copy(PIVOT).sub(pivot);
 const mode=p.x>EDGE.right+.5?MODE.parking:MODE.open;carLighting.carRoad.value.set(p.x,p.s,0,mode);carLighting.carFwd.value.copy(carFwd);carLighting.carOrigin.value.copy(carPos);
}

// ---------------------------------------------------------------- traffic
let visible=[],pickClock=1;const passStates=new Map(),me={x:0,distance:0,speed:0,heading:0},drivers=[me];
const sharedTraffic=()=>!!(convoy.snapshot&&!convoy.isHost);
function updateTraffic(dt){
 const shared=sharedTraffic();
 me.x=car.x;me.distance=car.s;me.speed=car.u;me.heading=car.psi;drivers.length=1;for(const p of convoy.players.values())drivers.push(p);for(const r of race.rivals)drivers.push(r);
 if(!shared)stepCircuitTraffic(fleet,started?drivers:drivers.slice(1),dt);
 pickClock+=dt;
 if(pickClock>=.05){pickClock=0;
  if(shared){useWorld(convoy.snapshot.seed);visible=snapshotTraffic(convoy.snapshot,car.s,car.x,(performance.now()-(convoy.snapshotAt||performance.now()))/1000);}
  else visible=nearbyTraffic(fleet,car.s,quality.traffic,car.x,quality.trafficRange);
 }else for(const t of visible){t.distance=wrapS(t.distance+t.speed*dt);t.x+=(t.vx||0)*dt;}
}
// Contacts with traffic and rivals, in the road frame.
function contactsWithTraffic(){
 const contacts=[];if(recoveryGrace>0)return contacts;
 for(const t of visible){const z=deltaS(t.distance,car.s);if(Math.abs(z)>14||Math.abs(t.x-car.x)>4)continue;
  const kind=t.kind|0,hit=collideCar(car,{x:t.x,z,heading:Math.atan2(t.vx||0,Math.max(4,t.speed)),length:t.length,width:WIDTHS[kind],speed:t.speed,lateral:t.vx||0,mass:MASSES[kind]});
  if(!hit)continue;car.s=wrapS(car.s);contacts.push({id:'car-'+t.id,impact:hit.impact});if(hit.impact>.8)audio.impact(hit.impact);
  // The other driver feels it too: the host (or solo game) changes the real car.
  if(!sharedTraffic()){const real=fleet[t.id];if(real){real.speed=Math.max(0,real.speed-hit.impulse/MASSES[kind]);t.speed=real.speed;}}
 }
 for(const r of race.rivals){const z=deltaS(r.distance,car.s);if(Math.abs(z)>8||Math.abs(r.x-car.x)>4)continue;
  const hit=collideCar(car,{x:r.x,z,heading:r.heading,length:CAR.length,width:CAR.width,speed:r.speed,lateral:r.vx,mass:CAR.mass});
  if(hit){car.s=wrapS(car.s);contacts.push({id:'rival-'+r.id,impact:hit.impact});r.bump(hit);if(hit.impact>.8)audio.impact(hit.impact);}}
 return contacts;
}
// Close passes: a car you overtake within a metre of your door, above
// 115 km/h, builds the combo; closer and past a semi, more.
function scorePasses(dt){
 comboTimer=Math.max(0,comboTimer-dt);if(comboTimer===0&&combo>1)combo=Math.max(1,combo-dt*.5);
 for(const t of visible){const z=deltaS(car.s,t.distance);if(Math.abs(z)>40){passStates.delete(t.id);continue;}const behind=z>(t.length||4.6)/2+CAR.length/2,was=passStates.get(t.id);
  if(was===false&&behind&&invincible===0){const gap=Math.abs(t.x-car.x)-(WIDTHS[t.kind|0]+CAR.width)/2,rel=car.u-t.speed;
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
function physics(dt,input){
 accumulator+=dt;let steps=0;const contacts=[];
 while(accumulator>=STEP&&steps<24){
  keepPose(before,car);stepCar(car,input,STEP,road);car.s=wrapS(car.s);const b=bounds(car.s,BOUND);for(const c of resolveBarriers(car,b.left,b.right))if(c.impact>0)contacts.push(c);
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
const eye=new THREE.Vector3(),aim=new THREE.Vector3(),tmp=new THREE.Vector3(),q=new THREE.Quaternion();let chaseInit=false;const chaseDir=new THREE.Vector3(0,0,-1);
function updateCamera(dt,time){
 const motion=Number($('motion').value)/100,baseFov=Number($('fov').value),speed=Math.abs(car.u),inCar=started&&!editing&&cam===0;
 carLOD?.(quality.lowCar,inCar);carLow?.(quality.lowCar,inCar);document.body.classList.toggle('cockpit',inCar);cabinRig?.setView(inCar,quality.lowCar);
 if(!started||editing){
  // Menu: a slow orbit round the car at the meet.
  post.speedBlur(0);const a=time*.1;camera.position.copy(carPos).add(tmp.set(Math.sin(a)*7.2,1.9,Math.cos(a)*7.2));camera.up.set(0,1,0);camera.lookAt(carPos.x,carPos.y+.8,carPos.z);camera.fov=50;camera.near=.1;camera.updateProjectionMatrix();chaseInit=false;return;
 }
 // The car was just placed (player.matrix by hand): update the world matrix
 // from the root down, or the eye would ride on last frame's pose.
 body.updateWorldMatrix(true,false);
 if(cam===0||cam===1){
  // Cockpit and bonnet: fixed to the body; the head leans a little against
  // the g-forces and stays nearer level than the body does.
  if(cam===0)eye.set(-.355-car.ay*.0032*motion,1.045,.16+car.ax*.0025*motion);else eye.set(0,1.13,-.95);
  eye.applyMatrix4(body.matrixWorld);camera.position.copy(eye);body.getWorldQuaternion(q);camera.quaternion.copy(q);
  camera.rotateX(-.035+car.pitch*.5);camera.rotateZ(-car.roll*.55);
  if(speed>20){const buzz=Math.min(1,(speed-20)/60)*motion;camera.rotateX(Math.sin(time*43)*.0007*buzz);camera.rotateZ(Math.sin(time*37+1)*.0006*buzz);}
  camera.near=cam===0?.035:.08;camera.fov=THREE.MathUtils.damp(camera.fov,cam===0?Math.max(62,baseFov):baseFov+4,6,dt);
 }else{
  // Chase: locked to the car's heading with only a few hundredths of a
  // second of give, so the car stays square on screen and the road swings
  // the moment the car turns; it keeps its place as the speed builds. Looking
  // round (drag) aims nearer the car the higher the camera goes.
  if(!chaseInit){chaseDir.copy(carFwd);chaseInit=true;}
  chaseDir.lerp(carFwd,1-Math.exp(-dt*CHASE.follow)).normalize();
  const h=Math.sin(orbit.pitch)*orbit.distance+.55,back=Math.cos(orbit.pitch)*orbit.distance,ahead=CHASE.ahead*clamp(1-(orbit.pitch-CHASE.pitch)*2,0,1);
  tmp.copy(chaseDir).applyAxisAngle(carUp,orbit.yaw);camera.position.copy(carPos).addScaledVector(tmp,-back).addScaledVector(carUp,h);
  if(!orbit.dragging&&performance.now()-orbit.lastLook>2600)orbit.yaw*=Math.exp(-dt*1.6);
  aim.copy(carPos).addScaledVector(carUp,CHASE.aimUp).addScaledVector(tmp,ahead);
  camera.up.copy(carUp).lerp(tmp.set(0,1,0),.6).normalize();camera.lookAt(aim);camera.near=.1;
  camera.fov=THREE.MathUtils.damp(camera.fov,baseFov+CHASE.fov+Math.min(CHASE.widen,speed*.055),5,dt);
  const shake=Math.max(0,speed-45)/40*motion;if(shake>0){camera.rotateZ(Math.sin(time*37)*.0011*shake);camera.rotateX(Math.sin(time*29+1)*.0008*shake);}

 }
 // The edges streak with speed outside (not in the cockpit), with the camera motion setting.
 post.speedBlur(cam===0?0:clamp((speed-22)/45,0,1)*Math.min(1,motion*2));
 if(invincible>1.2){camera.position.x+=Math.sin(time*71)*.03*motion;camera.position.y+=Math.cos(time*67)*.015*motion;}
 camera.updateProjectionMatrix();cabinRig?.update(car.steer);
}

// ---------------------------------------------------------------- other drivers
const remotePoses=new Map(),hash=s=>{let h=0;for(const c of String(s))h=(Math.imul(h,31)+c.charCodeAt(0))|0;return Math.abs(h);};
function updatePeers(dt,now){
 convoy.tick(now,{x:car.x,distance:car.s,speed:car.u,heading:car.psi,steer:car.steer,score,seed:driveWorld.seed,race:race.packet(),paint:garage.paint,signal:turnSignal.side,brake:braking},fleet);
 for(const [id,p] of convoy.players){let pose=remotePoses.get(id);if(!pose){pose={x:p.x,distance:p.distance,heading:p.heading,steer:0};remotePoses.set(id,pose);}
  // smoothRemote works on plain distances: unwrap across the loop's end.
  const target={...p,distance:pose.distance+deltaS(p.distance,pose.distance)};smoothRemote(pose,target,dt);pose.distance=wrapS(pose.distance);}
 for(const id of remotePoses.keys())if(!convoy.players.has(id))remotePoses.delete(id);
 if(frameCount%20===0){$('leaderboard').replaceChildren();if(convoy.code){const entries=[{name:$('driver-name').value+' (you)',score},...convoy.players.values()].sort((a,b)=>b.score-a.score);entries.forEach((p,i)=>{const row=document.createElement('div');row.textContent=`${i+1}  ${p.name}  ·  ${Math.round(p.score)} pts`;$('leaderboard').appendChild(row);});}}
}
// Everything the traffic renderer draws: traffic, rivals, other players.
const drawList=[];
function drawables(){
 drawList.length=0;for(const t of visible)drawList.push(t);
 for(const r of race.rivals)drawList.push({id:'r'+r.id,kind:KIND.bmw,color:r.color,distance:r.distance,x:r.x,psi:r.heading,speed:r.speed,acceleration:r.acceleration,braking:r.braking});
 for(const [id,pose] of remotePoses){const p=convoy.players.get(id);drawList.push({id:'p'+id,kind:KIND.bmw,color:10+hash(id)%6,paint:p?.paint||null,distance:pose.distance,x:pose.x,psi:pose.heading,speed:p?.speed||0,acceleration:0,braking:!!p?.brake,signal:p?.signal||0});}
 return drawList;
}

// ---------------------------------------------------------------- frame
let last=performance.now();
function update(dt,time){
 frameCount++;
 const input={throttle:0,brake:0,steer:0,analog:false,handbrake:false,reverse:false};
 if(started&&!paused&&!editing){const pad=gamepad();input.throttle=keys.w||keys.arrowup?1:0;input.brake=keys.s||keys.arrowdown?1:0;input.steer=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0);input.handbrake=!!keys[' '];input.reverse=!!keys.q;
  if(pad){input.throttle=Math.max(input.throttle,pad.throttle);input.brake=Math.max(input.brake,pad.brake);if(pad.steer){input.steer=pad.steer;input.analog=true;}input.handbrake||=pad.handbrake;input.reverse||=pad.reverse;}}
 else if(started)input.brake=1;
 const live=started&&(!paused||convoy.code);
 if(live){
  recoveryGrace=Math.max(0,recoveryGrace-dt);invincible=Math.max(0,invincible-dt);
  const contacts=physics(dt,input);updateTraffic(dt);contacts.push(...contactsWithTraffic());
  if(run.step(dt,contacts))crash();
  if(!paused&&input.throttle&&Math.abs(car.u)<2.5&&contacts.length){stuckTime+=dt;if(stuckTime>1.5)recover();}else stuckTime=Math.max(0,stuckTime-dt);
  const moved=deltaS(car.s,lastS);if(Math.abs(moved)<60)travelled+=Math.max(0,moved);lastS=car.s;
  if(!paused){score+=Math.max(0,car.u-20)*dt*.12*combo;scorePasses(dt);}
  wrongWay=Math.abs(car.psi)>2.1&&car.u>5?wrongWay+dt:0;if(wrongWay>1&&noticeTime<=0)notice('Wrong way',1);
  race.update(dt,car,sharedTraffic()?visible:fleet,raceOthers());
 }else updateTraffic(dt);
 placeCar(drawnPose(live));
 traffic.update(drawables(),dt,camera,scene.fog.density);
 carLights(input);
 wheelRig?.update(live?car.u*dt:0,car.steer);
 updateCamera(dt,time);
 world.cull(camera,quality.worldRange);sky.update(time,camera);const lamps=daylight();city.update(time,camera,lamps);nightUniforms.time.value=time;
 for(const l of headlights)l.intensity=quality.headlights?55*lamps:0;
 moon.target.position.copy(carPos);moon.position.copy(carPos).addScaledVector(moon.userData.dir||tmp.set(0,1,0),150);
 if(started||convoy.code)updatePeers(dt,time*1000);
 audio.cockpit=cam===0;audio.update(car,{active:started&&!paused,dt});
 if(frameCount%3===0)hud();
 if(noticeTime>0){noticeTime-=dt;if(noticeTime<=0)$('notice').textContent='';}
 if(frameCount%2===0){const others=[];for(const t of visible){roughPosition(t.distance,t.x,POS);others.push({x:POS.x,z:POS.z,kind:t.kind});}
  for(const r of race.rivals){roughPosition(r.distance,r.x,POS);others.push({x:POS.x,z:POS.z,rival:true,name:r.name});}
  for(const [id,pose] of remotePoses){roughPosition(pose.distance,pose.x,POS);others.push({x:POS.x,z:POS.z,player:true,name:convoy.players.get(id)?.name||''});}
  routeMap.update({distance:car.s,x:car.x,heading:Math.atan2(carFwd.x,-carFwd.z),position:carPos},others);}
}
// The car's lamps: brake lamps with the pedal, reversing lights in reverse,
// the indicator (and its relay ticking), the dash arrows.
function carLights(input){
 if(!started)turnSignal.side=0;else turnSignal.update({x:car.x,psi:car.psi,hand:car.hand});
 braking=started&&input.brake>.05;const side=turnSignal.side,flash=side?blink(traffic.clock,turnSignal.start).on:false;
 if(carLamps){carLamps.geometry.attributes.aLampState.setXYZW(0,braking?1:0,side,turnSignal.start,1+(car.reverse&&started?2:0));carLamps.geometry.attributes.aLampState.needsUpdate=true;
  // Never seen from the driver's seat in the Low cockpit.
  carLamps.visible=!(cam===0&&quality.lowCar);}
 if(flash!==ticking){ticking=flash;if(side||!flash)audio.tick(flash);}
 for(const [id,s] of [['turn-left',-1],['turn-right',1]]){const on=flash&&side===s,el=$(id);if(el.classList.contains('on')!==on)el.classList.toggle('on',on);}
}
function hud(){
 const gear=!started||paused?'P':car.reverse?'R':Math.abs(car.u)<.5?'N':'D',mph=Math.round(Math.abs(car.u)*2.23694);
 hudText('performance',Math.round(fps)+' FPS');
 // Dynamic resolution's current scale: in the FPS tooltip and the pause menu.
 const scaled=quality.dynamic&&!quality.post&&dynamicResolution.scale<1?Math.round(dynamicResolution.scale*100):100;
 if(hudCache.get('resolution')!==scaled){hudCache.set('resolution',scaled);$('performance').title=`Resolution ${scaled}%`;const o=$('pause-quality').querySelector('option[value="low"]');o.textContent=scaled<100?`Low · ${scaled}% resolution`:'Low';}hudText('speed',mph);if(dash.dataset.gear!==gear)dash.dataset.gear=gear;hudText('gear',gear==='D'?car.gear:'');
 $('rpm').style.transform=`scaleX(${(1-clamp((car.rpm-900)/6300,0,1)).toFixed(3)})`;
 hudText('score',Math.floor(score).toLocaleString());hudText('distance',(travelled/MILE).toFixed(2));hudText('combo',combo>1?`${combo.toFixed(1)}×`:'');hudText('camera-label',cam===0?'BMW COCKPIT':cam===1?'BONNET CAMERA':'CHASE CAMERA');
 // The dash clock tells the time in the scene: Chicago's clock when the sky is
 // live, the fixed sky's own hour for Day, Sunset and Night.
 const st=sky.state,live=st.mode==='live'&&st.clock,minutes=live?st.clock.hour*60+st.clock.minute:Math.round(st.hour*60)%1440;
 if(live||Number.isFinite(st.hour)){const hh=Math.floor(minutes/60),h=hh%12||12;hudText('dash-clock',`${h}:${String(minutes%60).padStart(2,'0')} ${hh<12?'AM':'PM'}`);}
}
function frameLoop(now){
 requestAnimationFrame(frameLoop);const raw=(now-last)/1000,dt=Math.min(raw,.05);last=now;fps=THREE.MathUtils.damp(fps,1/Math.max(raw,.001),2,dt);
 if(quality.dynamic&&!quality.post&&started&&!paused&&dynamicResolution.update(raw))renderer.setPixelRatio(pixelRatio());
 update(dt,now/1000);city.skyline.renderProbe(renderer,scene,camera.position);post.render(dt);
 if(frameCount%30===0){const d=renderer.domElement.dataset,info=renderer.info.render;Object.assign(d,{trafficCount:visible.length,drawCalls:info.calls,triangles:info.triangles,renderRatio:renderer.getPixelRatio(),speed:car.u.toFixed(2),distance:car.s.toFixed(1),x:car.x.toFixed(2),quality:qualityName,peers:convoy.players.size,trafficModels:[...new Set(visible.map(t=>t.kind))].join(','),brakingCars:visible.filter(t=>t.braking).length});}
}
requestAnimationFrame(frameLoop);
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);post.setSize(innerWidth,innerHeight);});
window.gameDiagnostics=()=>({started,paused,speed:car.u,distance:car.s,x:car.x,psi:car.psi,gear:car.gear,rpm:car.rpm,score,combo,modelReady,trafficReady,trafficCount:visible.length,camera:cam,fps:Math.round(fps),peers:convoy.players.size,room:convoy.code,quality:qualityName,race:race.status()});
window.gameDebug={car:()=>car,fleet:()=>fleet,visible:()=>visible,traffic,turnSignal,setCar:(s,x,u=0)=>{car.s=wrapS(s);car.x=x;car.u=u;car.v=car.r=car.psi=0;lastS=car.s;chaseInit=false;},keys,start,race,camera,renderer,scene,setCam:c=>{cam=c;},orbit,post,sky,city,setTime:applyTime};
