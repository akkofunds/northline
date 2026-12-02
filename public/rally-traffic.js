import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
export class RallyTraffic {
  constructor(scene,count){this.scene=scene;this.count=count;this.parts=[];this.ready=false;this.matrix=new THREE.Matrix4();this.rot=new THREE.Matrix4();this.hidden=new THREE.Matrix4().makeScale(0,0,0);}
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
      const mesh=new THREE.InstancedMesh(geometry,o.material,this.count);mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
      for(let i=0;i<this.count;i++)mesh.setMatrixAt(i,this.hidden);
      this.parts.push({mesh,wheelCenter,front});this.scene.add(mesh);
    });
    this.template=model;this.ready=true;return this;
  }
  update(traffic,dt){if(!this.ready)return;for(let i=0;i<this.count;i++){const t=traffic[i];t.wheelAngle=((t.wheelAngle||0)+Math.max(0,t.speed)*dt/.32)%(Math.PI*2);t.mesh.updateMatrix();for(const part of this.parts){if(!t.mesh.visible||Math.abs(t.z)>1000){part.mesh.setMatrixAt(i,this.hidden);continue;}this.matrix.copy(t.mesh.matrix);if(part.wheelCenter){this.matrix.multiply(new THREE.Matrix4().makeTranslation(part.wheelCenter.x,part.wheelCenter.y,part.wheelCenter.z));if(part.front)this.matrix.multiply(new THREE.Matrix4().makeRotationY(t.mesh.rotation.y*2));this.rot.makeRotationX(-t.wheelAngle);this.matrix.multiply(this.rot);}part.mesh.setMatrixAt(i,this.matrix);}}
    for(const part of this.parts)part.mesh.instanceMatrix.needsUpdate=true;
  }
  clone(){return this.template?.clone(true)||new THREE.Group();}
}
