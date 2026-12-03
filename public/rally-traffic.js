import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
export class RallyTraffic {
  constructor(scene,count){this.scene=scene;this.count=count;this.palette=['#d3d7d8','#35658b','#bd4334','#31363d','#b5a68a','#56816c','#867199','#d7a547'].map(c=>new THREE.Color(c));this.range=1000;this.parts=[];this.ready=false;this.matrix=new THREE.Matrix4();this.rot=new THREE.Matrix4();this.hubMatrix=new THREE.Matrix4();this.steerMatrix=new THREE.Matrix4();this.lampDummy=new THREE.Object3D();this.hidden=new THREE.Matrix4().makeScale(0,0,0);}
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
      this.parts.push({mesh,wheelCenter,front,body});this.scene.add(mesh);
    });
    this.tailLights=new THREE.InstancedMesh(new THREE.BoxGeometry(.32,.085,.035),new THREE.MeshBasicMaterial({color:'#ffffff'}),this.count*2);this.tailLights.frustumCulled=false;this.scene.add(this.tailLights);this.brakeColor=new THREE.Color('#ff3322');this.tailColor=new THREE.Color('#6d0905');this.template=model;this.ready=true;return this;
  }
  update(traffic,dt){if(!this.ready)return;for(let i=0;i<this.count;i++){const t=traffic[i];t.wheelAngle=((t.wheelAngle||0)+Math.max(0,t.speed)*dt/.32)%(Math.PI*2);t.mesh.updateMatrix();for(const part of this.parts){if(!t.mesh.visible||Math.abs(t.z)>this.range){part.mesh.setMatrixAt(i,this.hidden);continue;}if(part.body)part.mesh.setColorAt(i,this.palette[t.color||0]);this.matrix.copy(t.mesh.matrix);if(part.wheelCenter){this.matrix.multiply(this.hubMatrix.makeTranslation(part.wheelCenter.x,part.wheelCenter.y,part.wheelCenter.z));if(part.front)this.matrix.multiply(this.steerMatrix.makeRotationY(t.frontSteer||0));this.rot.makeRotationX(-t.wheelAngle);this.matrix.multiply(this.rot);}part.mesh.setMatrixAt(i,this.matrix);}}
    for(let i=0;i<this.count;i++){const t=traffic[i];for(let side=0;side<2;side++){const id=i*2+side;if(!t.mesh.visible||Math.abs(t.z)>this.range){this.tailLights.setMatrixAt(id,this.hidden);continue;}this.matrix.copy(t.mesh.matrix).multiply(this.hubMatrix.makeTranslation(side?.63:-.63,.72,2.22));this.tailLights.setMatrixAt(id,this.matrix);this.tailLights.setColorAt(id,t.braking?this.brakeColor:this.tailColor);}}this.tailLights.instanceMatrix.needsUpdate=true;if(this.tailLights.instanceColor)this.tailLights.instanceColor.needsUpdate=true;
    for(const part of this.parts){part.mesh.instanceMatrix.needsUpdate=true;if(part.body&&part.mesh.instanceColor)part.mesh.instanceColor.needsUpdate=true;}
  }
  clone(){return this.template?.clone(true)||new THREE.Group();}
}
