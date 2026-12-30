import * as T from 'three';
import {groundLight} from './forest-light.js';
import {GRAND} from './track.js';
import {inside,uphill,BORES,CROSSINGS,GALLERIES,VILLAGES} from './grand-loop.js';
import {point,bank} from './alpine-terrain.js';
import {passBank,forestPass} from './gp-path.js';

// Project local stone onto staggered courses. The cap and catch fencing
// use their own UV bands so the whole cutting can share a single draw.
function masonry(stone){
 const material=new T.MeshLambertMaterial({map:stone,side:T.DoubleSide});
 material.onBeforeCompile=shader=>{
  groundLight(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 p=vMapUv;
   vec2 footprint=fwidth(p);
   if(p.y>=8.){
    float top=p.y-8.;
    vec2 wire=abs(fract(vec2(p.x*3.5+top,p.x*3.5-top)*4.8)-.5);
    float distanceFade=clamp(footprint.x*4.,0.,1.);
    bool frame=abs(p.x)<.012 || abs(p.x)> .988 || top<.032 || top>1.67;
    if(!frame && (footprint.x>.014 || min(wire.x,wire.y)>.047))discard;
    diffuseColor.rgb=vec3(.061,.070,.078)+distanceFade*.022;
   }else{
    vec3 rock=texture2D(map,p*vec2(.167,.23)).rgb;
    vec3 chips=texture2D(map,p*vec2(.41,.52)).rgb;
    vec2 uv=p*vec2(1.09,2.55)+.041*(rock.rg-.24);
    float row=floor(uv.y);
    uv.x+=fract(row*.612)*3.;
    vec2 edge=abs(fract(uv)-.5);
    float grout=smoothstep(.443,.502,max(edge.x+.027,edge.y));
    float shade=fract(sin(dot(floor(uv),vec2(24.73,61.83)))*653.37);
    float fade=1.-smoothstep(.023,.17,max(footprint.x,footprint.y));
    float course=mix(.78,(.71+.29*shade)*(1.-.65*grout),fade);
    vec3 block=(rock*.39+chips*.23)*vec3(.84,1.,1.13)+vec3(.042,.051,.063);
    diffuseColor.rgb=block*course*(.52+.48*smoothstep(.0,1.52,p.y));
    if(p.y>5.)diffuseColor.rgb=vec3(.11,.12,.13)+rock*.30;
   }
  `);
 };
 return material;
}

function profile(s,n,gp){
 if(gp){
  if(!forestPass(s))return 0;
  return T.MathUtils.clamp((passBank(s,n).base-2.1)*.75,0,3.1);
 }
 if(s<90||s>GRAND.length-90||uphill(s)*n<.64||inside(s,BORES)>-52||inside(s,CROSSINGS)>-155||
    inside(s,GALLERIES)>-36||VILLAGES.some(c=>s>c-80&&s<c+330))return 0;
 const p=point(s);
 return T.MathUtils.clamp((bank(s,p,n,15)-p.y-2.55)*.87,0,3.4);
}

// Use the same longitudinal samples as the underlying cut. A short
// moving average settles the coping across small ridges in the terrain.
export function passWalls(root,stone,gp=null){
 const material=masonry(stone),chunks=[],length=gp?gp.length:GRAND.length;
 const count=Math.ceil(length/(gp?3:4)),step=length/count;
 for(const n of [-1,1]){
  const height=new Float32Array(count+1);
  for(let i=0;i<=count;i++)height[i]=profile(i*step,n,gp);
  const section=i=>{
   const s=i*step,p=gp?gp.section(s):point(s);
   const h=height[i]===0?-.39:(height[i-1]+height[i]*2+height[i+1])*.25;
   const dx=n*(gp?-p.uz:Math.cos(p.h)),dz=n*(gp?p.ux:Math.sin(p.h));
   const d=(gp?19.3:10.45)+h*.15;
   const at=(r,y)=>[p.x+dx*r,p.y+y,p.z+dz*r];
   return {foot:at(d-.15*h,-.82),lip:at(d,h-.14),cap:at(d,h),
    back:at(d+(gp?2.5:3.8),h),post:at(d+.18,h),tip:at(d+.55,h+1.7),h};
  };
  for(let a=0;a<count;a+=100){
   const xyz=[],uv=[],idx=[];
   const strip=(p,q,r,t,u,v,y,z,w=y,f=z)=>{
    const k=xyz.length/3;
    xyz.push(...p,...q,...r,...t);
    idx.push(k,k+1,k+2,k+2,k+1,k+3);
    uv.push(u,y,u,z,v,w,v,f);
   };
   let left;
   for(let i=a;i<Math.min(a+100,count);i++){
    if(!height[i]&&!height[i+1]){left=null;continue;}
    const l=left||section(i),r=section(i+1),u=i*step,v=u+step;
    strip(l.foot,l.lip,r.foot,r.lip,u,v,-.82,l.h-.14,-.82,r.h-.14);
    strip(l.lip,l.cap,r.lip,r.cap,u,v,5.2,5.34);
    strip(l.cap,l.back,r.cap,r.back,u,v,5.34,6.96);
    if(Math.min(l.h,r.h)>1.48)strip(l.post,l.tip,r.post,r.tip,0,1,8,9.7);
    left=r;
   }
   if(!idx.length)continue;
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   g.setIndex(idx);g.computeVertexNormals();g.computeBoundingSphere();
   const mesh=new T.Mesh(g,material);mesh.receiveShadow=true;
   root.add(mesh);chunks.push(mesh);
  }
 }
 return chunks;
}
