import * as T from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {weatherRoadParts} from './asphalt.js';
import {GRAND,EDGE,frame} from './track.js';
import {forestPass,GP_EDGE} from './gp-path.js';
import {uploadInstances} from './render-budget.js';

// Author one module at real scale in Blender. Fit its ends to the same
// stations used to sweep the pavement. The underlying asphalt is continuous
// and the suspension still samples the original physical road surface.
export async function roadKit(root,course=null){
 const {assetURL}=await import('./load-screen.js');
 const file=await new GLTFLoader().loadAsync(assetURL('./assets/road-kit.glb'));
 return fitRoadKit(root,course,file.scene);
}

export function fitRoadKit(root,course,source){
 source.updateMatrixWorld(true);
 const count=Math.ceil((course||GRAND).length/3);
 const step=(course||GRAND).length/count;
 const parts=[],color=new T.Color(),white=0xffffff,red=0xe43926;
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.76,metalness:.12});
 weatherRoadParts(mat);
 function pool(name,capacity){
  const part=source.getObjectByName(name);
  const geo=part.geometry.applyMatrix4(part.matrixWorld);
  const mesh=new T.InstancedMesh(geo,mat,capacity);
  mesh.name=name;mesh.receiveShadow=true;mesh.userData.closeDetail=true;
  mesh.count=0;mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.setColorAt(0,color);mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  root.add(mesh);parts.push(mesh);
  return mesh;
 }
 const grate=pool('StormDrain',48);
 const ribs=course&&pool('KerbRibs',204);
 const shoe=!course&&pool('RailShoe',204);
 const stud=!course&&pool('RoadStud',72);
 const x=new T.Vector3(),y=new T.Vector3(),z=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3();
 const matrix=new T.Matrix4(),p={},q={};
 function place(mesh,p,q,side,d,h,nominal,paint=white){
  // Measure the chord on the outside/inside of the corner separately.
  a.set(p.x+p.rx*d,p.y+h,p.z+p.rz*d);
  b.set(q.x+q.rx*d,q.y+h,q.z+q.rz*d);
  z.subVectors(a,b);
  const scale=nominal?z.length()/nominal:1;
  z.normalize().multiplyScalar(side);
  x.set(z.z,0,-z.x).normalize();
  y.crossVectors(z,x);
  matrix.makeBasis(x,y,z.multiplyScalar(scale)).setPosition(a.lerp(b,.5));
  mesh.setMatrixAt(mesh.count,matrix);
  mesh.setColorAt(mesh.count++,color.set(paint));
 }
 function sample(j,out){
  if(course){
   course.section(j*step,out);out.rx=-out.uz;out.rz=out.ux;
  }else{
   frame(GRAND.start+(j%count)*step,out);out.rx=Math.cos(out.h);out.rz=Math.sin(out.h);
  }
 }
 let last=-1,lightweight;
 return (distance,lean)=>{
  const cell=Math.floor(distance/step/4)*4;
  if(cell===last&&lean===lightweight)return;
  last=cell;lightweight=lean;
  for(const m of parts)m.count=0;
  const span=lean?22:48;
  for(let k=-span;k<=span;k++){
   const j=((cell+k)%count+count)%count;
   sample(j,p);sample(j+1,q);
   if(course&&forestPass(j*step))continue;
   for(let side=-1;side<=1;side+=2){
    if(course){
     place(ribs,p,q,side,side*GP_EDGE,.002,3,j%2?red:white);
     if(j%6===0)place(grate,p,q,side,side*13.83,.05);
    }else{
     const edge=side>0?EDGE.right:EDGE.left;
     place(shoe,p,q,side,edge,0);
     if(j%6===0)place(grate,p,q,side,edge-.342*side,.001);
     if(j%3===0)place(stud,p,q,side,side*5.81,.001);
    }
   }
  }
  for(const m of parts){
   m.visible=m.count>0;
   uploadInstances(m.instanceMatrix,m.count);
   uploadInstances(m.instanceColor,m.count);
  }
 };
}
