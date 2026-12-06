import {rallyRoadPaint} from './traffic-paint.js';
import {rallyLampGeometry,lampColor,indicatorCorners} from './traffic-lights.js';
import {bmwTrafficParts} from './bmw-traffic.js';
import {clusterGeometry} from './geometry-lod.js';
import {bakedGeometry,bakedMaterial} from './traffic-lod.js';
import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';

// Detail per quality: the set drawn in each distance band (metres from the
// player), for [rally, BMW]. Textured sets near; baked sets (colours baked
// from the textures before welding, so nothing smears) further out. Every set
// is built at load, so switching presets or bands never waits for geometry.
export const TRAFFIC_LOD=Object.freeze({
 low:Object.freeze({bands:Object.freeze([35,100,240]),sets:Object.freeze([['medium','fine','mid','far'],['near','fine','mid','far']])}),
 high:Object.freeze({bands:Object.freeze([65,210,480]),sets:Object.freeze([['full','fine','mid','far'],['full','fine','mid','far']])})
});
// Baked set resolution: weld cell in metres.
const BAKED={near:.024,fine:.06,mid:.14,far:.32};

export class RallyTraffic {
 constructor(scene,count){this.scene=scene;this.count=count;this.palette=['#b9bdbf','#e3e2dc','#272c30','#5d6266','#2e4355','#713a36','#aaa397','#3f4a43'].map(c=>new THREE.Color(c));this.range=1000;this.frustum=new THREE.Frustum();this.viewMatrix=new THREE.Matrix4();this.sphere=new THREE.Sphere(new THREE.Vector3(),5);this.models=[];this.meshes=[];this.ready=false;this.bmwReady=false;this.low=false;this.matrix=new THREE.Matrix4();this.rot=new THREE.Matrix4();this.hubMatrix=new THREE.Matrix4();this.steerMatrix=new THREE.Matrix4();this.white=new THREE.Color(1,1,1);this.bakedMaterial=bakedMaterial();this.brakeColor=lampColor(true);this.tailColor=lampColor(false);this.time=0;this.corners=[];
  // Indicators: one small amber light at the front and rear corner of the side a car is moving to.
  this.blinkers=new THREE.InstancedMesh(new THREE.BoxGeometry(.16,.09,.08),new THREE.MeshBasicMaterial({color:'#ffa01c',toneMapped:false}),count*2);this.blinkers.count=0;this.blinkers.visible=false;this.blinkers.frustumCulled=false;this.blinkers.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(this.blinkers);this.blink=new THREE.Matrix4();}
 instanced(geometry,material,{shadows=false,colors=false}={}){const mesh=new THREE.InstancedMesh(geometry,material,this.count);mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=shadows;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);if(colors)mesh.setColorAt(0,this.white);this.scene.add(mesh);this.meshes.push(mesh);return mesh;}
 baked(parts){const sets={};for(const [name,cell] of Object.entries(BAKED))sets[name]=[{mesh:this.instanced(bakedGeometry(parts,cell),this.bakedMaterial,{colors:true}),paint:true}];return sets;}
 async load(){
  const {scene:model}=await new GLTFLoader().loadAsync('./assets/rally.glb');
  const collision=[];model.traverse(o=>{if(/^Collision/.test(o.name))collision.push(o);});collision.forEach(o=>o.removeFromParent());
  // Wheel names in the source confirm that the original front points along +Z.
  model.rotation.y=Math.PI;model.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());model.scale.multiplyScalar(4.5/size.z);model.updateMatrixWorld(true);
  bounds.setFromObject(model);const center=bounds.getCenter(new THREE.Vector3());model.position.set(-center.x,-bounds.min.y,-center.z);model.updateMatrixWorld(true);
  this.size=new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
  const wheelGroups=new Map();model.traverse(o=>{if(/^(FL|FR|BL|BR)_\d+$/.test(o.name))wheelGroups.set(o,new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));});
  const full=[],medium=[],bake=[],surface=[];
  model.traverse(o=>{if(!o.isMesh)return;const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld);let ancestor=o,wheelCenter=null,front=false;while(ancestor){if(wheelGroups.has(ancestor)){wheelCenter=wheelGroups.get(ancestor);front=/^(FL|FR)_/.test(ancestor.name);break;}ancestor=ancestor.parent;}
   if(wheelCenter)geometry.translate(-wheelCenter.x,-wheelCenter.y,-wheelCenter.z);
   const body=o.material.name==='Body';if(body){const lamps=rallyLampGeometry(geometry);if(lamps)this.tailLights=this.instanced(lamps,new THREE.MeshBasicMaterial({map:o.material.map,color:'#ffffff',toneMapped:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4}),{colors:true});}
   const material=body?o.material.clone():o.material;if(material.name==='Glass'){material.transparent=true;material.depthWrite=false;material.opacity=.6;material.side=THREE.DoubleSide;}if(material.name!=='Glass'){material.transparent=false;material.opacity=1;material.depthWrite=true;}if(body){rallyRoadPaint(material);material.color.set('#ffffff');material.alphaTest=0;material.metalness=.28;material.roughness=.42;}
   if(!wheelCenter&&!/^(Glass|Inside)$/.test(material.name))surface.push(geometry.attributes.position);
   full.push({mesh:this.instanced(geometry,material,{shadows:true,colors:body}),wheelCenter,front,paint:body});
   medium.push({mesh:this.instanced(clusterGeometry(geometry,.045),material,{colors:body}),wheelCenter,front,paint:body});
   // The cabin is hidden behind tinted glass beyond the textured range.
   if(material.name!=='Inside')bake.push({geometry,material,wheelCenter,paint:body?'mask':null,glass:material.name==='Glass'});
  });
  if(!this.tailLights)throw Error('Rally rear lamp geometry not found');
  this.models[0]={sets:{full,medium,...this.baked(bake)},lamps:[{mesh:this.tailLights,lamp:true}]};this.corners[0]=indicatorCorners(surface);
  this.template=model;this.ready=true;return this;
 }
 addBMW(player){
  if(this.bmwReady)return;const full=[],lamps=[],bake=[],surface=[];
  for(const part of bmwTrafficParts(player)){
   if(!part.wheelCenter&&!(part.material.transparent&&!part.material.map))surface.push(part.geometry.attributes.position);
   const material=part.lamp?new THREE.MeshBasicMaterial({map:part.material.map,color:'#ffffff',toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4}):part.material;
   const entry={mesh:this.instanced(part.geometry,material,{shadows:!part.lamp,colors:part.body||part.lamp}),wheelCenter:part.wheelCenter,front:part.front,paint:part.body,lamp:part.lamp};
   // Lamps are drawn at every distance so brake lights always show.
   if(part.lamp){lamps.push(entry);continue;}full.push(entry);
   if(!/InteriorA|BadgeA/.test(part.material.name))bake.push({geometry:part.geometry,material:part.material,wheelCenter:part.wheelCenter,paint:part.body?'all':null,glass:part.material.transparent&&!part.material.map,cellScale:/Material\.002|disk\.001/.test(part.material.name)?3:part.wheelCenter?1.6:1});
  }
  this.models[1]={sets:{full,...this.baked(bake)},lamps};this.corners[1]=indicatorCorners(surface);this.bmwReady=true;
 }
 write(entry,list){
  const mesh=entry.mesh;let i=mesh.count;
  for(const t of list){
   if(entry.paint)mesh.setColorAt(i,this.palette[t.color||0]);else if(entry.lamp)mesh.setColorAt(i,t.braking?this.brakeColor:this.tailColor);
   this.matrix.copy(t.mesh.matrix);
   if(entry.wheelCenter){const c=entry.wheelCenter;this.matrix.multiply(this.hubMatrix.makeTranslation(c.x,c.y,c.z));if(entry.front)this.matrix.multiply(this.steerMatrix.makeRotationY(t.frontSteer||0));this.matrix.multiply(this.rot.makeRotationX(-(t.wheelAngle||0)));}
   mesh.setMatrixAt(i++,this.matrix);
  }
  mesh.count=i;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor&&(entry.paint||entry.lamp))mesh.instanceColor.needsUpdate=true;
 }
 update(traffic,dt){
  if(!this.ready)return;if(this.camera){this.camera.updateMatrixWorld();this.frustum.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse));}
  const lod=this.low?TRAFFIC_LOD.low:TRAFFIC_LOD.high,[near,mid,far]=lod.bands,lists=this.models.map(()=>[[],[],[],[]]);
  for(const t of traffic){if(!t.mesh.visible||Math.abs(t.z)>this.range)continue;this.sphere.center.copy(t.mesh.position).y+=1;if(this.camera&&!this.frustum.intersectsSphere(this.sphere))continue;t.wheelAngle=((t.wheelAngle||0)+Math.max(0,t.speed)*dt/.32)%(Math.PI*2);t.mesh.updateMatrix();const distance=Math.hypot(t.mesh.position.x,t.mesh.position.z);lists[t.model===1&&this.bmwReady?1:0][distance<near?0:distance<mid?1:distance<far?2:3].push(t);}
  for(const mesh of this.meshes)mesh.count=0;this.blinkers.count=0;this.time+=dt;
  this.models.forEach((model,m)=>{
   for(let level=0;level<4;level++){const list=lists[m][level];if(list.length)for(const entry of model.sets[lod.sets[m][level]])this.write(entry,list);}
   const all=lists[m].flat();if(all.length)for(const entry of model.lamps)this.write(entry,all);
   // Indicators flash at about 1.5 Hz, each car on its own beat.
   const c=this.corners[m];if(c)for(const t of all){if(!t.signal||((this.time*1.5+t.id*.37)%1)>.55)continue;for(const [x,y,z] of c){this.blink.copy(t.mesh.matrix).multiply(this.matrix.makeTranslation(t.signal*x,y,z));this.blinkers.setMatrixAt(this.blinkers.count++,this.blink);}}
  });
  // Empty instanced meshes are skipped entirely instead of issuing empty draws.
  for(const mesh of this.meshes)mesh.visible=mesh.count>0;
  this.blinkers.visible=this.blinkers.count>0;if(this.blinkers.count)this.blinkers.instanceMatrix.needsUpdate=true;
 }
 clone(){return this.template?.clone(true)||new THREE.Group();}
}
