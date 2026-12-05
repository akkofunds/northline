import {rallyRoadPaint} from './traffic-paint.js';
import {rallyLampGeometry,lampColor} from './traffic-lights.js';
import {bmwTrafficParts,distantBMWParts} from './bmw-traffic.js';
import {clusterGeometry,coarseGeometry} from './geometry-lod.js';
import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
function lowGeometry(part){
  const g=part.normal,smooth=!part.glass;
  if(part.kind===0)return [g[1],coarseGeometry(part.source,.08,smooth),g[2],g[3]];
  if(part.farOnly)return g;
  if(part.lamp)return [g[1],g[1],g[2],g[3]];
  return [coarseGeometry(part.source,.03,smooth),coarseGeometry(part.source,.06,smooth),g[2],g[3]];
}
export class RallyTraffic {
  constructor(scene,count){this.scene=scene;this.count=count;this.palette=['#b9bdbf','#e3e2dc','#272c30','#5d6266','#2e4355','#713a36','#aaa397','#3f4a43'].map(c=>new THREE.Color(c));this.range=1000;this.frustum=new THREE.Frustum();this.viewMatrix=new THREE.Matrix4();this.sphere=new THREE.Sphere(new THREE.Vector3(),5);this.parts=[];this.ready=false;this.matrix=new THREE.Matrix4();this.rot=new THREE.Matrix4();this.hubMatrix=new THREE.Matrix4();this.steerMatrix=new THREE.Matrix4();this.lampDummy=new THREE.Object3D();this.hidden=new THREE.Matrix4().makeScale(0,0,0);this.low=false;this.appliedLow=false;}
  async load(){
    const {scene:model}=await new GLTFLoader().loadAsync('./assets/rally.glb');
    const collision=[];model.traverse(o=>{if(/^Collision/.test(o.name))collision.push(o);});collision.forEach(o=>o.removeFromParent());
    // Wheel names in the source confirm that the original front points along +Z.
    model.rotation.y=Math.PI;model.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3());model.scale.multiplyScalar(4.5/size.z);model.updateMatrixWorld(true);
    bounds.setFromObject(model);const center=bounds.getCenter(new THREE.Vector3());model.position.set(-center.x,-bounds.min.y,-center.z);model.updateMatrixWorld(true);
    this.size=new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
    const wheelGroups=new Map();model.traverse(o=>{if(/^(FL|FR|BL|BR)_\d+$/.test(o.name))wheelGroups.set(o,new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()));});
    model.traverse(o=>{if(!o.isMesh)return;const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld);let ancestor=o,wheelCenter=null,front=false;while(ancestor){if(wheelGroups.has(ancestor)){wheelCenter=wheelGroups.get(ancestor);front=/^(FL|FR)_/.test(ancestor.name);break;}ancestor=ancestor.parent;}
      if(wheelCenter)geometry.translate(-wheelCenter.x,-wheelCenter.y,-wheelCenter.z);
      const body=o.material.name==='Body';if(body){const lamps=rallyLampGeometry(geometry);if(lamps){this.tailLights=new THREE.InstancedMesh(lamps,new THREE.MeshBasicMaterial({map:o.material.map,color:'#ffffff',toneMapped:false,side:THREE.DoubleSide}),this.count);this.tailLights.frustumCulled=false;this.scene.add(this.tailLights);}}const material=body?o.material.clone():o.material;if(material.name==='Glass'){material.transparent=true;material.depthWrite=false;material.opacity=.6;material.side=THREE.DoubleSide;}if(material.name!=='Glass'){material.transparent=false;material.opacity=1;material.depthWrite=true;}if(body){rallyRoadPaint(material);material.color.set('#ffffff');material.alphaTest=0;material.metalness=.28;material.roughness=.42;}const mesh=new THREE.InstancedMesh(geometry,material,this.count);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
      for(let i=0;i<this.count;i++)mesh.setMatrixAt(i,this.hidden);
      const medium=new THREE.InstancedMesh(clusterGeometry(geometry,.045),material,this.count),far=new THREE.InstancedMesh(clusterGeometry(geometry,.19,true),new THREE.MeshLambertMaterial({map:material.map,color:material.color,transparent:material.transparent,opacity:material.opacity,side:material.side,depthWrite:material.depthWrite}),this.count);
      if(body)rallyRoadPaint(far.material);const ultra=new THREE.InstancedMesh(clusterGeometry(geometry,.42,true),far.material,this.count);const levels=[mesh,medium,far,ultra];for(const level of levels){level.count=0;level.frustumCulled=false;level.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(level);}this.parts.push({mesh,levels,wheelCenter,front,body,kind:0,source:geometry,lamp:false,glass:material.transparent});
    });
    if(!this.tailLights)throw Error('Rally rear lamp geometry not found');this.brakeColor=lampColor(true);this.tailColor=lampColor(false);this.template=model;this.ready=true;return this;
  }
  addBMW(player){if(this.bmwReady)return;const originals=bmwTrafficParts(player);for(const part of [...originals,...distantBMWParts(originals)]){const levels=[part.geometry,clusterGeometry(part.geometry,.06),part.farOnly?part.geometry:clusterGeometry(part.geometry,.19,true),part.farOnly?clusterGeometry(part.geometry,.42,true):null].map(geometry=>{if(!geometry)return null;const material=part.lamp?new THREE.MeshBasicMaterial({map:part.material.map,color:'#ffffff',toneMapped:false}):part.material;const mesh=new THREE.InstancedMesh(geometry,material,this.count);mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(mesh);return mesh;});this.parts.push({...part,levels,mesh:levels[0],source:part.geometry,glass:!!part.material.transparent});}this.bmwReady=true;this.appliedLow=!this.low;}

  update(traffic,dt){
    if(!this.ready)return;if(this.camera){this.camera.updateMatrixWorld();this.frustum.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse));}const slots=[[],[],[],[]],[near,mid,far]=this.low?[12,45,150]:[65,210,Infinity];if(this.low!==this.appliedLow)this.applyLow();
    for(const t of traffic){if(!t.mesh.visible||Math.abs(t.z)>this.range)continue;this.sphere.center.copy(t.mesh.position).y+=1;if(this.camera&&!this.frustum.intersectsSphere(this.sphere))continue;t.wheelAngle=((t.wheelAngle||0)+Math.max(0,t.speed)*dt/.32)%(Math.PI*2);t.mesh.updateMatrix();const distance=Math.hypot(t.mesh.position.x,t.mesh.position.z);const level=distance<near?0:distance<mid?1:distance<far?2:3;slots[level].push(t);}
    const modelSlots=slots.map(list=>[list.filter(t=>!this.bmwReady||t.model!==1),list.filter(t=>this.bmwReady&&t.model===1)]);
    for(const part of this.parts)for(let level=0;level<4;level++){
      const mesh=part.levels[level];if(!mesh)continue;const list=modelSlots[level][part.kind];mesh.count=(part.kind===1&&(part.farOnly?level<2:level>=2))?0:list.length;if(!mesh.count)continue;
      for(let i=0;i<list.length;i++){const t=list[i];if(part.body)mesh.setColorAt(i,this.palette[t.color||0]);if(part.lamp)mesh.setColorAt(i,t.braking?this.brakeColor:this.tailColor);this.matrix.copy(t.mesh.matrix);if(part.wheelCenter){this.matrix.multiply(this.hubMatrix.makeTranslation(part.wheelCenter.x,part.wheelCenter.y,part.wheelCenter.z));if(part.front)this.matrix.multiply(this.steerMatrix.makeRotationY(t.frontSteer||0));this.matrix.multiply(this.rot.makeRotationX(-t.wheelAngle));}mesh.setMatrixAt(i,this.matrix);}
      if(list.length){mesh.instanceMatrix.needsUpdate=true;if((part.body||part.lamp)&&mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
    }
    let lamp=0;for(const list of slots)for(const t of list){if(this.bmwReady&&t.model===1)continue;this.tailLights.setMatrixAt(lamp,t.mesh.matrix);this.tailLights.setColorAt(lamp++,t.braking?this.brakeColor:this.tailColor);}this.tailLights.count=lamp;this.tailLights.instanceMatrix.needsUpdate=true;if(this.tailLights.instanceColor)this.tailLights.instanceColor.needsUpdate=true;

  }
  // Low preset: lighter geometry for near and mid range (rendering only).
  applyLow(){
    this.appliedLow=this.low;
    for(const part of this.parts){
      part.normal??=part.levels.map(m=>m?.geometry||null);
      if(this.low&&!part.reduced)part.reduced=lowGeometry(part);
      part.levels.forEach((m,i)=>{if(m)m.geometry=(this.low&&part.reduced[i])||part.normal[i];});
    }
  }
  clone(){return this.template?.clone(true)||new THREE.Group();}
}
