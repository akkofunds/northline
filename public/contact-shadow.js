import * as T from 'three';
import {LENGTHS,WIDTHS} from './traffic-config.js';

// All traffic and remote players share a single soft, rounded footprint.
// Use the road basis without the sprung body's pitch and roll.
export function contactShadows(scene,capacity){
 const geo=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
  vertexShader:`varying vec2 patchUV;
   void main(){patchUV=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 patchUV;
   void main(){
    vec2 d=abs(patchUV);
    float r=length(d*d);
    gl_FragColor=vec4(.002,.004,.006,(1.-smoothstep(.08,.98,r))*.74);
   }`
 });
 const mesh=new T.InstancedMesh(geo,mat,capacity);
 mesh.name='Traffic contact shadows';mesh.frustumCulled=false;mesh.count=0;
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);scene.add(mesh);
 const m=new T.Matrix4();
 return {
  reset(){mesh.count=0;},
  add(kind,B,yaw,P){
   if(mesh.count>=capacity)return;
   const r=B.r,u=B.u,f=B.f,c=Math.cos(yaw),s=Math.sin(yaw);
   const w=WIDTHS[kind]*1.68,l=LENGTHS[kind]*1.42;
   const e=m.elements;
   for(let i=0;i<3;i++){
    e[i]=(r[i]*c-f[i]*s)*w;e[i+4]=u[i];e[i+8]=-(f[i]*c+r[i]*s)*l;
   }
   m.setPosition(P.x,P.y+.043,P.z);
   mesh.setMatrixAt(mesh.count++,m);
  },
  finish(){mesh.visible=mesh.count>0;if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;}
 };
}
