import {clusterGeometry} from './geometry-lod.js';
import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
export class RallyTraffic {
  constructor(scene,count){this.scene=scene;this.count=count;this.palette=['#d3d7d8','#35658b','#bd4334','#31363d','#b5a68a','#56816c','#867199','#d7a547'].map(c=>new THREE.Color(c));this.range=1000;this.frustum=new THREE.Frustum();this.viewMatrix=new THREE.Matrix4();this.sphere=new THREE.Sphere(new THREE.Vector3(),5);this.parts=[];this.ready=false;this.matrix=new THREE.Matrix4();this.rot=new THREE.Matrix4();this.hubMatrix=new THREE.Matrix4();this.steerMatrix=new THREE.Matrix4();this.lampDummy=new THREE.Object3D();this.hidden=new THREE.Matrix4().makeScale(0,0,0);}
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
      const body=o.material.name==='Body';const material=body?o.material.clone():o.material;if(material.name==='Glass'){material.transparent=true;material.depthWrite=false;material.opacity=.45;material.side=THREE.DoubleSide;}if(body){material.map=null;material.color.set('#ffffff');material.metalness=.5;material.roughness=.25;}const mesh=new THREE.InstancedMesh(geometry,material,this.count);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
      for(let i=0;i<this.count;i++)mesh.setMatrixAt(i,this.hidden);
      const medium=new THREE.InstancedMesh(clusterGeometry(geometry,.045),material,this.count),far=new THREE.InstancedMesh(clusterGeometry(geometry,.19,true),new THREE.MeshLambertMaterial({map:material.map,color:material.color,transparent:material.transparent,opacity:material.opacity,side:material.side,depthWrite:material.depthWrite}),this.count);
      const levels=[mesh,medium,far];for(const level of levels){level.count=0;level.frustumCulled=false;level.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.scene.add(level);}this.parts.push({mesh,levels,wheelCenter,front,body});
    });
    this.tailLights=new THREE.InstancedMesh(new THREE.BoxGeometry(.32,.085,.035),new THREE.MeshBasicMaterial({color:'#ffffff'}),this.count*2);this.tailLights.frustumCulled=false;this.scene.add(this.tailLights);this.brakeColor=new THREE.Color('#ff3322');this.tailColor=new THREE.Color('#6d0905');this.template=model;this.ready=true;return this;
  }
  update(traffic,dt){
    if(!this.ready)return;if(this.camera){this.camera.updateMatrixWorld();this.frustum.setFromProjectionMatrix(this.viewMatrix.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse));}const slots=[[],[],[]];
    for(const t of traffic){if(!t.mesh.visible||Math.abs(t.z)>this.range)continue;this.sphere.center.copy(t.mesh.position).y+=1;if(this.camera&&!this.frustum.intersectsSphere(this.sphere))continue;t.wheelAngle=((t.wheelAngle||0)+Math.max(0,t.speed)*dt/.32)%(Math.PI*2);t.mesh.updateMatrix();const distance=Math.hypot(t.mesh.position.x,t.mesh.position.z);const level=distance<(this.low?24:65)?0:distance<(this.low?95:210)?1:2;slots[level].push(t);}
    for(const part of this.parts)for(let level=0;level<3;level++){
      const mesh=part.levels[level],list=slots[level];mesh.count=list.length;
      for(let i=0;i<list.length;i++){const t=list[i];if(part.body)mesh.setColorAt(i,this.palette[t.color||0]);this.matrix.copy(t.mesh.matrix);if(part.wheelCenter){this.matrix.multiply(this.hubMatrix.makeTranslation(part.wheelCenter.x,part.wheelCenter.y,part.wheelCenter.z));if(part.front)this.matrix.multiply(this.steerMatrix.makeRotationY(t.frontSteer||0));this.matrix.multiply(this.rot.makeRotationX(-t.wheelAngle));}mesh.setMatrixAt(i,this.matrix);}
      if(list.length){mesh.instanceMatrix.needsUpdate=true;if(part.body&&mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
    }
    let lamp=0;for(const list of slots)for(const t of list)for(let side=0;side<2;side++){this.matrix.copy(t.mesh.matrix).multiply(this.hubMatrix.makeTranslation(side?.63:-.63,.72,2.22));this.tailLights.setMatrixAt(lamp,this.matrix);this.tailLights.setColorAt(lamp++,t.braking?this.brakeColor:this.tailColor);}this.tailLights.count=lamp;this.tailLights.instanceMatrix.needsUpdate=true;if(this.tailLights.instanceColor)this.tailLights.instanceColor.needsUpdate=true;
  }
  clone(){return this.template?.clone(true)||new THREE.Group();}
}
