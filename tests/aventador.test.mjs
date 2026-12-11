import assert from 'node:assert/strict';
import fs from 'node:fs';
import {register} from 'node:module';
import * as THREE from '../public/assets/three.module.js';
import {modelGeometry} from './model-fixture.mjs';
import {LAMP,modelLamps,AVENTADOR_LAMPS} from '../public/vehicle-lamps.js';
import {CARS,CAR_IDS,TOP_SPEED,cleanCarId,checkAdmin,isAdmin,unlockAdmin,lockAdmin,mayDrive,loadCar,saveCar} from '../public/cars.js';
import {GARAGE_DEFAULTS,DEFAULT_GARAGE,loadGarage,saveGarage} from '../public/garage.js';
import {SPECS,AVENTADOR,CAR,createCar,swapCar} from '../public/car-physics.js';
import {KIND,LENGTHS,WIDTHS,MASSES} from '../public/traffic-config.js';
import {CABIN_BOX} from '../public/car-materials.js';
import {carLighting,streetLitVehicle} from '../public/night-materials.js';
register('./three-hooks.mjs',import.meta.url);
const {SVJ,rigAventador,aventadorLampParts,aventadorTrafficParts}=await import('../public/aventador.js');

const url=new URL('../public/assets/aventador.glb',import.meta.url);

// The model as prepared for the game: the real car's size (4,943 mm long,
// 2,273 mm across the mirrors, 1,136 mm tall), nose to -z, on the ground,
// centred; the wheels, calipers and steering wheel on nodes of their own.
{const model=modelGeometry(url);model.updateMatrixWorld(true);
 const box=new THREE.Box3().setFromObject(model),size=box.getSize(new THREE.Vector3());
 assert(Math.abs(size.z-4.943)<.01,`length ${size.z.toFixed(3)} m`);assert(Math.abs(size.x-2.273)<.03,`width ${size.x.toFixed(3)} m`);assert(size.y>1.08&&size.y<1.16,`height ${size.y.toFixed(3)} m`);
 assert(Math.abs(box.min.y)<.005&&Math.abs(box.min.z+box.max.z)<.01&&Math.abs(box.min.x+box.max.x)<.01,'on the ground, centred');
 for(const corner of ['FL','FR','RL','RR']){assert(model.getObjectByName('Wheel_'+corner),'wheel '+corner);assert(model.getObjectByName('Caliper_'+corner),'caliper '+corner);}
 const steering=model.getObjectByName('SteeringWheel');assert(steering,'the steering wheel');
 const axis=new THREE.Vector3().fromArray(steering.userData.axis);assert(Math.abs(axis.length()-1)<.01&&axis.z>.9&&axis.y>.15,'the column points back at the driver, rising');
 assert(Math.abs(steering.position.x-SVJ.eye[0])<.01&&steering.position.z<SVJ.eye[2]-.4,'the wheel is in front of the driver\'s eyes');
 const plate=[];model.traverse(o=>{if(o.isMesh&&o.material.name==='ManufacturerPlateA')plate.push(o);});assert(plate.length,'the rear number plate');}

// Rigged: four hubs at the real wheelbase (2,700 mm) and tracks, the real
// tyre sizes (255/30 ZR20 front, 355/25 ZR21 rear), the front wheels steer
// with the inside one turning more, every wheel rolls with the distance;
// the steering wheel turns about its column, clockwise to the right.
const rig=rigAventador(modelGeometry(url));
{const hubs=Object.fromEntries(rig.hubs.children.map(h=>[h.name.slice(-2),h.userData.wheelHub]));
 assert.deepEqual(Object.keys(hubs).sort(),['FL','FR','RL','RR']);
 assert(Math.abs(hubs.RL.z-hubs.FL.z-2.7)<.01,'wheelbase '+(hubs.RL.z-hubs.FL.z).toFixed(3));
 assert(Math.abs(hubs.FR.x-hubs.FL.x-1.72)<.04&&Math.abs(hubs.RR.x-hubs.RL.x-1.68)<.04,'tracks');
 assert(Math.abs(hubs.FL.radius-.331)<.01&&Math.abs(hubs.RL.radius-.355)<.01,`tyres: ${hubs.FL.radius.toFixed(3)} m front, ${hubs.RL.radius.toFixed(3)} m rear`);
 assert(hubs.FL.front&&hubs.FR.front&&!hubs.RL.front&&!hubs.RR.front);
 const [fl,fr,rl]=['FL','FR','RL'].map(c=>rig.wheels.wheels.find(w=>w.steer.name.endsWith(c)));
 rig.wheels.update(1,.2);assert(fr.steer.rotation.y<0&&fl.steer.rotation.y<0&&Math.abs(fr.steer.rotation.y)>Math.abs(fl.steer.rotation.y),'steers right, the inside wheel more');
 assert.equal(rl.steer.rotation.y,0,'the rears do not steer');assert(Math.abs(rl.spin.rotation.x+1/rl.radius)<1e-9&&Math.abs(fl.spin.rotation.x+1/fl.radius)<1e-9,'they roll');
 rig.wheels.update(0,0);assert.equal(fl.steer.rotation.y,0);
 // The calipers steer with the wheel and do not spin.
 for(const w of rig.wheels.wheels){const caliper=w.steer.children.find(o=>o.userData.caliper);assert(caliper&&!w.spin.children.includes(caliper),'caliper on '+w.steer.name);}
 const wheel=rig.cabin.wheel;rig.model.updateMatrixWorld(true);
 let top=null,topY=-Infinity;wheel.traverse(o=>{if(!o.isMesh)return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++)if(p.getY(i)>topY){topY=p.getY(i);top=new THREE.Vector3(p.getX(i),p.getY(i),p.getZ(i)).applyMatrix4(o.matrixWorld);}});
 const local=wheel.worldToLocal(top.clone()),hub=wheel.getWorldPosition(new THREE.Vector3());
 rig.cabin.update(.05);rig.model.updateMatrixWorld(true);const turned=wheel.localToWorld(local.clone());
 assert(turned.x>top.x+.05,'the top of the rim goes right');assert(wheel.getWorldPosition(new THREE.Vector3()).distanceTo(hub)<1e-6,'about its hub');
 const angle=top.clone().sub(hub).projectOnPlane(rig.axis).angleTo(turned.clone().sub(hub).projectOnPlane(rig.axis));assert(Math.abs(angle-.05*SVJ.steeringRatio)<.01,'11 turns of the wheel per turn of the road wheels');
 rig.cabin.update(0);
 // From the seat the windscreen is seen from inside.
 assert(rig.cabin.glazing.length);rig.cabin.setView(true);assert(rig.cabin.glazing.every(g=>g.mesh.material===g.inside));rig.cabin.setView(true,true);assert(rig.cabin.glazing.every(g=>g.mesh.material===g.plain));rig.cabin.setView(false);assert(rig.cabin.glazing.every(g=>g.mesh.material===g.outside));
 assert.equal(rig.paints.length,1);assert.equal(rig.plates.length,1);}

// Its own lamps: the tail lamps and the centre brake lamp, the indicators
// front and rear, and the headlights, on both sides.
const layout=geometry=>{const p=geometry.attributes.position,part=geometry.attributes.aLampPart,out={};
 for(let i=0;i<p.count;i++){const k=part.getX(i)+':'+part.getY(i);const b=out[k]||(out[k]={n:0,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]});
  b.n++;for(let a=0;a<3;a++){const v=[p.getX(i),p.getY(i),p.getZ(i)][a];b.min[a]=Math.min(b.min[a],v);b.max[a]=Math.max(b.max[a],v);}}
 return out;};
{const {parts}=aventadorLampParts(rig.model,rig.model),{geometry,glows}=modelLamps(parts,AVENTADOR_LAMPS),L=layout(geometry);
 for(const side of [-1,1]){
  const tail=L[`${LAMP.tail}:${side}`],signal=L[`${LAMP.signal}:${side}`],head=L[`${LAMP.head}:${side}`];
  assert(tail&&tail.min[2]>1.9&&tail.min[1]>.6&&Math.sign(tail.min[0])===side,'the Y tail lamps');
  assert(signal&&signal.min[2]<-1.6&&signal.max[2]>2,'indicators front and rear');
  assert(head&&head.max[2]<-1.6&&Math.abs(head.max[0])<.9&&Math.sign(head.min[0])===side,'the headlights, without the side markers');
 }
 assert(L[`${LAMP.stop}:0`]&&L[`${LAMP.stop}:0`].min[1]>.8&&L[`${LAMP.stop}:0`].min[2]>2.3,'the centre brake lamp, under the wing');
 assert.equal(glows.filter(g=>g.role===LAMP.signal).length,4,'four indicator glows');}

// The cockpit's cabin light: each car's box holds the driver's eyes, the
// steering wheel and the dashboard, and leaves out the door mirrors and the
// bonnet seen through the windscreen. The shader lifts only opaque surfaces
// in the box, the darker the more, and only while cabinFill is on.
{const inside=(box,[x,y,z],margin=0)=>Math.abs(x-box.center[0])<box.half[0]-margin&&Math.abs(y-box.center[1])<box.half[1]-margin&&Math.abs(z-box.center[2])<box.half[2]-margin;
 const svj=SVJ.cabinBox,wheel=rig.cabin.wheel.getWorldPosition(new THREE.Vector3()).toArray();
 assert(inside(svj,SVJ.eye,.05)&&inside(svj,wheel,.05),'the SVJ\'s seat and wheel');assert(inside(svj,[-.375,.81,-.65],.02)&&inside(svj,[.3,.85,-1],.02),'its instrument hood and dashboard');
 assert(!inside(svj,[-1,.9,-.6])&&!inside(svj,[.98,.9,-.6]),'not its door mirrors');assert(!inside(svj,[0,.75,-1.4])&&!inside(svj,[0,1.2,0]),'not its bonnet or roof');
 assert(inside(CABIN_BOX,[-.355,1.045,.16],.05)&&inside(CABIN_BOX,[-.355,.828,-.298],.05),'the M4\'s seat and wheel');assert(!inside(CABIN_BOX,[-.98,1,-.7])&&!inside(CABIN_BOX,[0,.9,-1.3]),'not the M4\'s mirrors or bonnet');
 assert(carLighting.cabinFill.value===0,'off until the cockpit view');
 const material=streetLitVehicle(new THREE.MeshStandardMaterial()),shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};material.onBeforeCompile(shader,{});
 assert(shader.uniforms.cabinFill===carLighting.cabinFill&&shader.uniforms.cabinInverse===carLighting.cabinInverse,'shared with the game');
 assert(/#ifdef OPAQUE[\s\S]*cabinFill>0\.[\s\S]*1\.\+cabinFill\*inCabin\/\(1\.\+10\.\*dot\(total/.test(shader.fragmentShader),'opaque surfaces only, the darker the more');
 assert(shader.fragmentShader.indexOf('cabinFill>0.')<shader.fragmentShader.indexOf('min(reflectedLight.directSpecular'),'before the glint cap');
 assert(/vCarLocal=vec3\(1e4\)/.test(shader.vertexShader),'never on other drivers\' cars');}

// Other drivers' SVJs: one part per material and wheel, wheels about their
// hubs, the paint white (tinted per car), and the traffic tables know it.
{const parts=aventadorTrafficParts(rig.frame);
 assert(parts.every(p=>p.kind===KIND.aventador));
 const wheels=parts.filter(p=>p.wheelCenter);assert.equal(wheels.length,4);assert.equal(wheels.filter(p=>p.front).length,2);
 for(const w of wheels){w.geometry.computeBoundingSphere();assert(w.geometry.boundingSphere.center.length()<.06,'a wheel part sits about its hub');}
 const paint=parts.filter(p=>p.body);assert.equal(paint.length,1);assert.equal(paint[0].material.color.getHexString(),'ffffff');
 assert(Math.abs(LENGTHS[KIND.aventador]-4.94)<.01&&Math.abs(WIDTHS[KIND.aventador]-2.1)<.01&&MASSES[KIND.aventador]===AVENTADOR.mass);
 const triangles=parts.reduce((n,p)=>n+p.geometry.attributes.position.count/3,0);assert(triangles<60000,`${triangles} triangles for each other SVJ`);}

// The garage's cars match the physics, and the SVJ is better than the M4.
assert.deepEqual([...CAR_IDS].sort(),Object.keys(SPECS).sort());assert.deepEqual([...CAR_IDS].sort(),Object.keys(GARAGE_DEFAULTS).sort());
assert.equal(CARS.aventador.admin,true);assert.equal(CARS.bmw.admin,false);assert(TOP_SPEED*3.6>354,'other drivers may report the SVJ\'s top speed');
assert(AVENTADOR.cylinders===12&&CAR.cylinders===6,'the engine sound fires twelve cylinders, or six');
assert.equal(cleanCarId('aventador'),'aventador');for(const bad of ['__proto__','toString','Aventador',null,undefined,7,{}])assert.equal(cleanCarId(bad),'bmw',String(bad));

// The admin lock: the password is kept as base64 (not in the page as typed),
// unlocks the SVJ in this browser, and locks again.
{const source=fs.readFileSync(new URL('../public/cars.js',import.meta.url),'utf8'),stored=/ADMIN_PASSWORD='([^']+)'/.exec(source)[1],password=Buffer.from(stored,'base64').toString();
 assert(!source.includes(password),'the password is only in base64');assert(checkAdmin(password));
 for(const wrong of ['',password.toLowerCase(),password+' ',stored,'é😀',null,undefined])assert(!checkAdmin(wrong),'refuses '+wrong);
 const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 assert(!isAdmin(storage));assert.equal(loadCar(storage),'bmw');assert(mayDrive('bmw',false)&&!mayDrive('aventador',false)&&mayDrive('aventador',true)&&!mayDrive('toString',true));
 assert.equal(unlockAdmin('nope',storage),false);assert.equal(store.size,0,'nothing kept for a wrong password');
 saveCar('aventador',storage);assert.equal(loadCar(storage),'bmw','locked: the SVJ is not driven');
 assert(unlockAdmin(password,storage));assert(isAdmin(storage));assert(![...store.values()].includes(password),'kept in base64');assert.equal(loadCar(storage),'aventador');
 store.set('northline-admin','QWtrbz==');assert(!isAdmin(storage),'a made-up key does not unlock');unlockAdmin(password,storage);
 lockAdmin(storage);assert(!isAdmin(storage));assert.equal(loadCar(storage),'bmw');
 assert.equal(saveCar('<b>',storage),'bmw');assert.equal(loadCar(storage,true),'bmw');
 const broken={getItem(){throw Error('denied');},setItem(){throw Error('denied');},removeItem(){throw Error('denied');}};
 assert(!isAdmin(broken));assert.equal(loadCar(broken),'bmw');assert(unlockAdmin(password,broken),'still unlocks for this visit');lockAdmin(broken);assert.equal(saveCar('aventador',broken),'aventador');
 assert(!isAdmin(null)&&loadCar(null)==='bmw');}

// A garage for each car: the SVJ starts in red gloss with the M4's
// plate, and each keeps its own.
{const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))};
 assert.deepEqual(loadGarage(storage,'aventador'),{...GARAGE_DEFAULTS.aventador});assert.equal(GARAGE_DEFAULTS.aventador.paint,'#a8121a');
 saveGarage({...DEFAULT_GARAGE,plate:'AKKO 1',plateStyle:'black'},storage);
 assert.deepEqual(loadGarage(storage,'aventador'),{...GARAGE_DEFAULTS.aventador,plate:'AKKO 1',plateStyle:'black'},'the M4\'s plate on the new car');
 saveGarage({paint:'#f2b705',finish:'matte',plate:'SVJ',plateStyle:'white'},storage,'aventador');
 assert.deepEqual(loadGarage(storage,'aventador'),{paint:'#f2b705',finish:'matte',plate:'SVJ',plateStyle:'white'});assert.equal(loadGarage(storage).plate,'AKKO 1','the M4 keeps its own');
 assert.deepEqual(loadGarage(storage,'nope'),loadGarage(storage),'an unknown car is the M4');}

// Changing cars on the road keeps the speed, heading and slide, in a gear
// that suits the speed.
{const m4=createCar(1000,2,CAR);Object.assign(m4,{psi:.1,u:50,v:.4,r:.05,gear:5});
 const svj=swapCar(m4,AVENTADOR);assert.equal(svj.spec,AVENTADOR);assert.deepEqual([svj.s,svj.x,svj.psi,svj.u,svj.v,svj.r],[1000,2,.1,50,.4,.05]);
 assert(svj.gear>=3&&svj.gear<=5&&svj.rpm>=AVENTADOR.idle&&svj.rpm<=AVENTADOR.redline,`gear ${svj.gear} at ${Math.round(svj.rpm)} rpm`);
 const back=swapCar(createCar(0,0,AVENTADOR),CAR);assert.equal(back.gear,1);assert.equal(back.u,0);}

console.log('PASS Aventador SVJ: real size and wheels, rig (steering, rolling, calipers, steering wheel, glazing), own lamps, the cockpits\' cabin light, other drivers\' copies, admin lock in base64, a garage for each car, changing cars on the road');
