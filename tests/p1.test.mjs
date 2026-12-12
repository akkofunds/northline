import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';
import * as THREE from '../public/assets/three.module.js';
import {modelGeometry} from './model-fixture.mjs';
import {LAMP,modelLamps,lampMaterial,flashes,P1_LAMPS} from '../public/vehicle-lamps.js';
import {CARS,CAR_IDS,TOP_SPEED,cleanCarId,mayDrive,unlockAdmin,lockAdmin,loadCar,saveCar} from '../public/cars.js';
import {GARAGE_DEFAULTS,loadGarage,saveGarage,garageRig,P1_INTERIORS} from '../public/garage.js';
import {SPECS,P1,AVENTADOR,createCar,stepCar,maxCornering} from '../public/car-physics.js';
import {KIND,LENGTHS,WIDTHS,MASSES} from '../public/traffic-config.js';
import {PLATE_MOUNTS} from '../public/plates.js';
register('./three-hooks.mjs',import.meta.url);
const {P1_MODEL,rigP1,p1LampParts,p1TrafficParts}=await import('../public/p1.js');

const url=new URL('../public/assets/p1.glb',import.meta.url);

// Both the driver and other players see the raised MSO wing, including
// the carbon airfoil and the struts attaching it to the rear deck.
function checkWing(model){
 const wing=model.getObjectByName('RearWing');
 assert(wing,'the raised MSO wing');
 const foil=wing.children.find(o=>o.material?.name==='Carbon');
 assert(foil,'carbon airfoil');
 const {min,max}=new THREE.Box3().setFromObject(foil,true);
 assert(max.x-min.x>1.3&&min.y>.85&&max.y>1&&min.z>1.8&&max.z>2.2,'full width wing above the rear deck');
 const supports=wing.children.find(o=>o.material?.name==='Glossy');
 assert(supports&&new THREE.Box3().setFromObject(supports,true).min.y<.65,'wing supports');
}

// The model as prepared for the game: the real car's size (4,588 mm long,
// 2,144 mm across the mirrors, 1,188 mm tall), nose to -z, on the ground,
// centred; the wheels, calipers and steering wheel on nodes of their own.
{const model=modelGeometry(url);model.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3());
 assert(Math.abs(size.z-4.588)<.01,`length ${size.z.toFixed(3)} m`);assert(Math.abs(size.x-2.144)<.02,`width ${size.x.toFixed(3)} m`);assert(Math.abs(size.y-1.188)<.02,`height ${size.y.toFixed(3)} m`);
 assert(Math.abs(box.min.y)<.005&&Math.abs(box.min.z+box.max.z)<.01&&Math.abs(box.min.x+box.max.x)<.01,'on the ground, centred');
 for(const corner of ['FL','FR','RL','RR']){assert(model.getObjectByName('Wheel_'+corner),'wheel '+corner);assert(model.getObjectByName('Caliper_'+corner),'caliper '+corner);}
 checkWing(model);
 const steering=model.getObjectByName('SteeringWheel');assert(steering,'the steering wheel');
 const axis=new THREE.Vector3().fromArray(steering.userData.axis);assert(Math.abs(axis.length()-1)<.01&&axis.z>.9&&axis.y>.15,'the column points back at the driver, rising');
 assert(Math.abs(steering.position.x-P1_MODEL.eye[0])<.01&&steering.position.z<P1_MODEL.eye[2]-.4,'the wheel is in front of the driver\'s eyes (left-hand drive)');
 const materials=new Set();model.traverse(o=>{if(o.isMesh)materials.add(o.material.name);});
 for(const lamp of ['HeadLamp','Eyebrow','TailLamp','StopLamp','ReverseLamp'])assert(materials.has(lamp),'its own lamp faces: '+lamp);
 assert(![...materials].some(n=>/plate/i.test(n)),'no plate of its own: the game mounts them');}

// Rigged: four hubs at the real wheelbase (2,670 mm), the real tyre sizes
// (245/35 R19 front, 315/30 R20 rear), the front wheels steer with the
// inside one turning more, every wheel rolls with the distance; the
// calipers steer and do not spin; the steering wheel turns about its column,
// clockwise to the right; the glazing seen from inside; a rear plate only.
const rig=rigP1(modelGeometry(url));
{const hubs=Object.fromEntries(rig.hubs.children.map(h=>[h.name.slice(-2),h.userData.wheelHub]));
 assert.deepEqual(Object.keys(hubs).sort(),['FL','FR','RL','RR']);
 assert(Math.abs(hubs.RL.z-hubs.FL.z-2.67)<.01,'wheelbase '+(hubs.RL.z-hubs.FL.z).toFixed(3));
 // McLaren: 1,658 mm front, 1,525 mm rear (the model's rear wheels sit about 3 cm further out each side).
 assert(Math.abs(hubs.FR.x-hubs.FL.x-1.658)<.03&&Math.abs(hubs.RR.x-hubs.RL.x-1.525)<.07,'tracks');
 assert(Math.abs(hubs.FL.radius-.327)<.01&&Math.abs(hubs.RL.radius-.3485)<.01,`tyres: ${hubs.FL.radius.toFixed(3)} m front, ${hubs.RL.radius.toFixed(3)} m rear`);
 const [fl,fr,rl]=['FL','FR','RL'].map(c=>rig.wheels.wheels.find(w=>w.steer.name.endsWith(c)));
 rig.wheels.update(1,.2);assert(fr.steer.rotation.y<0&&fl.steer.rotation.y<0&&Math.abs(fr.steer.rotation.y)>Math.abs(fl.steer.rotation.y),'steers right, the inside wheel more');
 assert.equal(rl.steer.rotation.y,0,'the rears do not steer');assert(Math.abs(rl.spin.rotation.x+1/rl.radius)<1e-9&&Math.abs(fl.spin.rotation.x+1/fl.radius)<1e-9,'they roll');
 rig.wheels.update(0,0);
 for(const w of rig.wheels.wheels){const caliper=w.steer.children.find(o=>o.userData.caliper);assert(caliper&&!w.spin.children.includes(caliper),'caliper on '+w.steer.name);}
 const wheel=rig.cabin.wheel;rig.model.updateMatrixWorld(true);
 let top=null,topY=-Infinity;wheel.traverse(o=>{if(!o.isMesh)return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++)if(p.getY(i)>topY){topY=p.getY(i);top=new THREE.Vector3(p.getX(i),p.getY(i),p.getZ(i)).applyMatrix4(o.matrixWorld);}});
 const local=wheel.worldToLocal(top.clone()),hub=wheel.getWorldPosition(new THREE.Vector3());
 rig.cabin.update(.05);rig.model.updateMatrixWorld(true);const turned=wheel.localToWorld(local.clone());
 assert(turned.x>top.x+.04,'the top of the rim goes right');assert(wheel.getWorldPosition(new THREE.Vector3()).distanceTo(hub)<1e-6,'about its hub');
 const angle=top.clone().sub(hub).projectOnPlane(rig.axis).angleTo(turned.clone().sub(hub).projectOnPlane(rig.axis));assert(Math.abs(angle-.05*P1_MODEL.steeringRatio)<.01,'the steering ratio');
 rig.cabin.update(0);
 assert(rig.cabin.glazing.length);rig.cabin.setView(true);assert(rig.cabin.glazing.every(g=>g.mesh.material===g.inside));rig.cabin.setView(true,true);assert(rig.cabin.glazing.every(g=>g.mesh.material===g.plain));rig.cabin.setView(false);assert(rig.cabin.glazing.every(g=>g.mesh.material===g.outside));
 assert.equal(rig.paints.length,1);assert.equal(rig.plates.length,1,'one plate material for the garage');
 const plates=[];rig.model.traverse(o=>{if(o.isMesh&&o.material.name==='Number plate')plates.push(o);});
 assert.deepEqual(plates.map(p=>p.name),['Number plate (rear)']);assert.equal(plates.length,PLATE_MOUNTS.p1.length);}

// Recolour the wheel and upholstery without touching the body, carbon or blue hardware.
{const apply=garageRig({paints:rig.paints,interior:rig.interior,plates:[],defaults:GARAGE_DEFAULTS.p1});
 const trim=[],other=[];
 rig.frame.traverse(o=>{
  if(!o.isMesh)return;
  if(o.material.name==='CabinTrim')trim.push(o);
  else if(!rig.paints.includes(o.material))other.push([o.material,o.material.color.getHexString()]);
 });
 assert.deepEqual(trim.map(o=>o.parent.name).sort(),['Body','SteeringWheel']);
 for(const hex of [...P1_INTERIORS.map(([hex])=>hex),'#7821da']){
  apply({paint:'#aabbcc',interior:hex});
  assert(trim.every(o=>o.material.color.getHexString()===hex.slice(1)));
  assert.equal(rig.paints[0].color.getHexString(),'aabbcc');
  assert(other.every(([m,initial])=>m.color.getHexString()===initial));
 }}

// Its own lamps (the US car): the C-shaped LED strips are the tail lamps,
// brake lamps and indicators; the centre brake lamp on the roof scoop; the
// reversing lamp low in the middle; the headlamps; and the eyebrow blades
// over them, white running lights that flash amber as the indicators.
const layout=geometry=>{const p=geometry.attributes.position,part=geometry.attributes.aLampPart,out={};
 for(let i=0;i<p.count;i++){const k=part.getX(i)+':'+part.getY(i);const b=out[k]||(out[k]={n:0,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]});
  b.n++;for(let a=0;a<3;a++){const v=[p.getX(i),p.getY(i),p.getZ(i)][a];b.min[a]=Math.min(b.min[a],v);b.max[a]=Math.max(b.max[a],v);}}
 return out;};
{const {parts}=p1LampParts(rig.model,rig.model),{geometry,glows}=modelLamps(parts,P1_LAMPS),L=layout(geometry);
 for(const side of [-1,1]){
  const tail=L[`${LAMP.stopTurn}:${side}`],head=L[`${LAMP.head}:${side}`],blade=L[`${LAMP.blade}:${side}`];
  assert(tail&&tail.min[2]>1.8&&tail.max[1]>.7&&Math.sign(tail.min[0])===side&&Math.abs(tail.min[0])>.15,'the C-shaped tail strips');
  assert(head&&head.max[2]<-1.6&&Math.sign(head.min[0])===side,'the headlamps');
  assert(blade&&blade.max[2]<-1.6&&blade.max[1]>head.max[1]&&Math.sign(blade.min[0])===side,'the eyebrows over them');
 }
 const stop=L[`${LAMP.stop}:0`];assert(stop&&stop.min[1]>1&&stop.min[2]>.5&&stop.max[2]<.7,'the centre brake lamp on the roof scoop');
 const reverse=Object.entries(L).filter(([k])=>Number(k.split(':')[0])===LAMP.reverse).map(([,b])=>b);
 assert(reverse.length&&reverse.every(b=>Math.abs(b.min[0])<.2&&Math.abs(b.max[0])<.2&&b.min[2]>2.1&&b.max[1]<.35),'the reversing lamp, low in the middle');
 const count=role=>glows.filter(g=>g.role===role).length;
 assert(count(LAMP.stopTurn)===2&&count(LAMP.stop)===1&&count(LAMP.head)===2&&count(LAMP.blade)===2,'their glows');
 assert(flashes(LAMP.blade)&&flashes(LAMP.stopTurn)&&!flashes(LAMP.head)&&!flashes(LAMP.stop),'the blades and the tail strips flash');
 const material=lampMaterial(null),shader={uniforms:{},vertexShader:THREE.ShaderLib.basic.vertexShader,fragmentShader:THREE.ShaderLib.basic.fragmentShader};material.onBeforeCompile(shader,{});
 assert(/role>7\.5\)c=sideOn>\.5\?lampAmber[^:]*:lampHead/.test(shader.vertexShader),'a blade is white, or amber while its side flashes');}

// The cockpit's cabin light box holds the driver's eyes, the steering
// wheel, the instruments and the dashboard; not the door mirrors, the
// bonnet seen through the windscreen or the roof.
{const inside=(box,[x,y,z],margin=0)=>Math.abs(x-box.center[0])<box.half[0]-margin&&Math.abs(y-box.center[1])<box.half[1]-margin&&Math.abs(z-box.center[2])<box.half[2]-margin;
 const box=P1_MODEL.cabinBox,wheel=rig.cabin.wheel.getWorldPosition(new THREE.Vector3()).toArray();
 assert(inside(box,P1_MODEL.eye,.05)&&inside(box,wheel,.05),'the seat and the wheel');assert(inside(box,[-.25,.8,-.5],.02)&&inside(box,[.3,.7,-.8],.02),'the instruments and the dashboard');
 assert(!inside(box,[-.99,.9,-.5])&&!inside(box,[.99,.9,-.5]),'not the door mirrors');assert(!inside(box,[0,.75,-1.5])&&!inside(box,[0,1.18,0]),'not the bonnet or the roof');
 assert(P1_MODEL.bonnet[2]<P1_MODEL.eye[2]-1&&P1_MODEL.headlamps[2]<-1.6,'the bonnet camera ahead of the seat');}

// Other drivers' P1s: one part per material and wheel (the wheels' parts
// about their hubs), the paint white (tinted per car), and the traffic
// tables know it.
{const scene=modelGeometry(url,'Traffic');
 checkWing(scene);
 const remote=rigP1(scene),parts=p1TrafficParts(remote.frame);
 assert.equal(remote.wheels.wheels.length,4);
 assert.equal(remote.cabin.glazing.length,rig.cabin.glazing.length);
 const {geometry}=modelLamps(p1LampParts(remote.model,remote.model).parts,P1_LAMPS);
 assert.deepEqual(layout(geometry),layout(modelLamps(p1LampParts(rig.model,rig.model).parts,P1_LAMPS).geometry),'both scenes use the same lamps');
 assert(parts.every(p=>p.kind===KIND.p1));
 const wheels=parts.filter(p=>p.wheelCenter),centres=new Set(wheels.map(p=>p.wheelCenter.toArray().map(v=>v.toFixed(3)).join()));
 assert.equal(centres.size,4,'four wheels');assert.equal(wheels.filter(p=>p.front).length,wheels.length/2);
 for(const w of wheels){w.geometry.computeBoundingSphere();const s=w.geometry.boundingSphere;assert(s.center.length()+s.radius<.38,'a wheel part sits about its hub: '+w.material.name);
  if(/^(tires|Rims)$/.test(w.material.name))assert(s.center.length()<.01,'the tyre and the rim centred');}
 const paint=parts.filter(p=>p.body);assert.equal(paint.length,1);assert.equal(paint[0].material.color.getHexString(),'ffffff');
 const plate=parts.filter(p=>p.plate);assert.equal(plate.length,1,'the rear plate, drawn from the atlas');assert.deepEqual(plate[0].plate,{band:[0,0,1,1],wide:false});
 {const box=new THREE.Box3().setFromBufferAttribute(plate[0].geometry.attributes.position);assert(box.min.z>2.2,'only a rear plate on other drivers’ P1s');}
 assert(Math.abs(LENGTHS[KIND.p1]-4.59)<.01&&Math.abs(WIDTHS[KIND.p1]-1.95)<.01&&MASSES[KIND.p1]===P1.mass);
 const triangles=parts.reduce((n,p)=>n+(p.geometry.index?.count??p.geometry.attributes.position.count)/3,0);assert(triangles<60000,`${triangles} triangles for each other P1`);}

// In the garage: for admins (the same lock as the SVJ), its own paint.
assert(CAR_IDS.includes('p1'));assert.equal(CARS.p1.admin,true);assert.equal(CARS.p1.name,'McLaren P1');assert.equal(cleanCarId('p1'),'p1');
assert(mayDrive('p1',true)&&!mayDrive('p1',false));assert(TOP_SPEED*3.6>=349,'other drivers may report its top speed');
assert.deepEqual(GARAGE_DEFAULTS.p1,{...GARAGE_DEFAULTS.p1,paint:'#ff6a13',finish:'gloss'});
{const source=fs.readFileSync(new URL('../public/cars.js',import.meta.url),'utf8'),password=Buffer.from(/ADMIN_PASSWORD='([^']+)'/.exec(source)[1],'base64').toString();
 const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 saveCar('p1',storage);assert.equal(loadCar(storage),'bmw','locked: the P1 is not driven');
 assert(unlockAdmin(password,storage));assert.equal(loadCar(storage),'p1');lockAdmin(storage);assert.equal(loadCar(storage),'bmw');
 assert.deepEqual(loadGarage(storage,'p1'),{...GARAGE_DEFAULTS.p1},'its own garage');
 const existing={plate:'MSO',paint:'#a8121a',finish:'matte',plateStyle:'black'};
 store.set('northline-garage-p1',JSON.stringify(existing));
 assert.deepEqual(loadGarage(storage,'p1'),{...existing,interior:'#202124'},'older P1 saves get graphite trim');
 saveGarage({...existing,interior:'19AB6E'},storage,'p1');
 assert.deepEqual(loadGarage(storage,'p1'),{...existing,interior:'#19ab6e'});
 assert.equal(saveGarage({interior:'invalid'},storage,'p1').interior,'#202124');
 for(const id of ['bmw','aventador'])assert(!('interior' in saveGarage({interior:'#123456'},storage,id)));}

// On the road, McLaren's own numbers: 0-100 km/h in 2.8 s, 0-200 km/h in
// 6.8 s, 0-300 km/h in 16.5 s, 350 km/h (limited), 100-0 km/h in 30 m.
// Rear-drive, it is as quick as the four-wheel-drive SVJ off the line and
// leaves it behind from there; the electric motor fills in below the turbos'
// boost.
{const dt=1/240,flat=(s,o)=>{o.k=0;o.g=0;o.b=0;o.vc=0;};
 const run=(car,input,until,max=60)=>{let t=0;while(t<max){stepCar(car,input,dt,flat);t+=dt;if(until(car,t))break;}return t;};
 const times=spec=>{const c=createCar(0,0,spec),t100=run(c,{throttle:1},c=>c.u>=100/3.6),t200=run(c,{throttle:1},c=>c.u>=200/3.6)+t100,t300=run(c,{throttle:1},c=>c.u>=300/3.6)+t200;return {t100,t200,t300};};
 const p1=times(P1),svj=times(AVENTADOR);
 let c=createCar(0,0,P1);run(c,{throttle:1},(car,t)=>t>60);const top=c.u*3.6;
 c=createCar(0,0,P1);c.u=100/3.6;c.gear=4;run(c,{brake:1},c=>c.u<=.01);const b100=c.s;
 assert(p1.t100>2.65&&p1.t100<2.95,'0-100 km/h '+p1.t100.toFixed(2)+' s (McLaren: 2.8 s)');assert(p1.t200>6.5&&p1.t200<7.1,'0-200 km/h '+p1.t200.toFixed(2)+' s (McLaren: 6.8 s)');
 assert(p1.t300>16&&p1.t300<17,'0-300 km/h '+p1.t300.toFixed(2)+' s (McLaren: 16.5 s)');assert(top>348&&top<351,'top speed '+top.toFixed(1)+' km/h (limited to 350)');
 assert(b100>28.5&&b100<31.5,'100-0 km/h in '+b100.toFixed(1)+' m (McLaren: 30 m)');
 assert(Math.abs(p1.t100-svj.t100)<.15&&p1.t200<svj.t200-1&&p1.t300<svj.t300-3,`against the SVJ: 0-200 ${p1.t200.toFixed(1)} vs ${svj.t200.toFixed(1)} s, 0-300 ${p1.t300.toFixed(1)} vs ${svj.t300.toFixed(1)} s`);
 assert.equal(P1.frontDrive,0,'rear-wheel drive');assert.equal(SPECS.p1,P1);
 for(const kmh of [100,200])assert(maxCornering(kmh/3.6,P1)>=maxCornering(kmh/3.6,AVENTADOR),`grips at least as well as the SVJ at ${kmh} km/h`);
 // The motor at low revs: in sixth at 60 km/h the turbos have no boost yet,
 // and the motor pulls at once (without it, a fraction of the push).
 const pull=spec=>{const car=createCar(0,0,spec);car.u=60/3.6;car.gear=6;run(car,{throttle:1},(x,t)=>t>.25);return car;};
 const hybrid=pull(P1),petrol=pull({...P1,electric:null});
 assert(hybrid.electric>.9&&hybrid.boost<.2,`the motor at full push (${hybrid.electric.toFixed(2)}) before the boost (${hybrid.boost.toFixed(2)})`);assert(hybrid.ax>petrol.ax*1.25,`it pulls ${hybrid.ax.toFixed(2)} m/s2, ${petrol.ax.toFixed(2)} without the motor`);}

console.log('PASS McLaren P1 MSO: raised rear wing, real size and wheels, rig (steering, rolling, calipers, steering wheel, glazing, plates), its own lamps (C-strips, roof brake lamp, eyebrow blades), the cockpit\'s cabin light, other drivers\' copies, admin lock, its garage, McLaren\'s performance figures and the electric motor');
