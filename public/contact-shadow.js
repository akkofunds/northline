import * as T from 'three';
import {uploadInstances} from './render-budget.js';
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
    float cabin=1.-smoothstep(.18,.89,r);
    float tyre=1.-smoothstep(.03,.19,length(d-vec2(.56,.43)));
    gl_FragColor=vec4(.002,.004,.006,min(.9,.71*cabin+.36*tyre));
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
  finish(){mesh.visible=mesh.count>0;if(mesh.visible)uploadInstances(mesh.instanceMatrix,mesh.count);}
 };
}

// The chassis sits in the road frame; pitching the sprung body shouldn't
// pull the light off the pavement. Premultiplied blending combines contact
// occlusion and the additive spill in one transparent draw.
export function chassisLight(parent){
 const light={value:new T.Vector3()};
 const material=new T.ShaderMaterial({
  transparent:true,depthWrite:false,premultipliedAlpha:true,polygonOffset:true,
  polygonOffsetFactor:-2,polygonOffsetUnits:-2,uniforms:{light},
  vertexShader:`varying vec2 ground;
   void main(){
    ground=vec2((uv.x-.5)*2.3,uv.y*2.1-1.29);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
  fragmentShader:`varying vec2 ground;uniform vec3 light;
   void main(){
    vec2 d=abs(ground);
    vec2 body=vec2(1.5,1.64)*d;
    float base=1.-smoothstep(.29,1.23,length(body*body));
    float wheels=1.-smoothstep(.015,.19,length((d-vec2(.43,.292))*vec2(1.,2.)));
    float shadow=min(.96,.77*base+.44*wheels);
    vec2 tail=vec2((d.x-.36)*5.4,(ground.y+.56)*5.);
    float spot=exp(-dot(tail,tail));
    tail*=vec2(.55,.41);
    float bounce=.74*spot+.26*exp(-dot(tail,tail));
    float hot=exp(-29.*ground.x*ground.x-22.*pow(abs(ground.y+.63),2.));
    vec3 emission=bounce*(vec3(.92,.012,.004)*light.x+vec3(.62,.72,.81)*light.y)
                 +vec3(1.,.29,.052)*hot*light.z;
    gl_FragColor=vec4(emission,shadow);
   }`
 });
 const patch=new T.Mesh(new T.PlaneGeometry(1,1),material);
 patch.userData.playerEffect=true;patch.name='Chassis shadow and lamp spill';
 patch.rotation.x=-Math.PI/2;parent.add(patch);
 return (spec,night,brake,reverse,flame)=>{
  patch.scale.set(spec.width*2.3,spec.length*2.1,1);
  patch.position.set(0,.033,.24*spec.length);
  light.value.set((.026+(brake?.31:0))*(.16+.84*night),reverse?.21*night:0,flame*.24*(.24+.76*night));
 };
}
