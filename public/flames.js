import * as THREE from 'three';
import {tips} from './afterfire.js';

// A chain of turbulent, overlapping gas parcels travels out of each tip.
// Build once per exhaust layout and share the geometry across drivers.
const geometries=new Map();
function exhaustGeometry(id){
 if(geometries.has(id))return geometries.get(id);
 const {x,y,z}=tips[id],positions=[],uv=[],flow=[],indices=[];
 for(const offset of x)for(let i=0;i<18;i++){
  const n=positions.length/3;
  for(const [a,b] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
   positions.push(offset,y,z);
   uv.push(a,b);flow.push(i/17,offset*21+i*2.23);
  }
  indices.push(n,n+1,n+2,n,n+2,n+3);
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 g.setAttribute('flow',new THREE.Float32BufferAttribute(flow,2));
 g.setIndex(indices);geometries.set(id,g);return g;
}

const vertexShader=`
attribute vec2 flow;
uniform float age,power,seed,reach,radius;
varying vec2 p;
varying float heat,t;
void main(){
 t=flow.x; p=uv;
 float clock=age*14.+flow.y+seed;
 float envelope=1.-smoothstep(.22,1.,age);
 float travel=t*reach*power*(.56+.44*envelope);
 vec3 q=position;
 q.z+=travel;
 q.x+=travel*(sin(clock*1.27)*.062+position.x*.10);
 q.y+=travel*(.12+.075*sin(clock)+age*.14);
 float width=radius*(1.32+2.8*sin(2.9*t))*(.89+.18*cos(clock*.78));
 vec4 center=modelViewMatrix*vec4(q,1.);
 center.xy+=uv*width*(.36+.64*power)*(.52+.48*envelope);
 gl_Position=projectionMatrix*center;
 heat=(.72+.28*sin(clock))*envelope*power*(1.-smoothstep(.22,1.,t))*
      smoothstep(t*.18,t*.18+.065,age+.035);
}
`;
const fragmentShader=`
uniform float blue,age;
varying vec2 p;
varying float heat,t;
void main(){
 float edge=dot(p,p)+.09*sin(p.x*13.+age*28.)*sin(p.y*10.+t*23.);
 float gas=pow(max(0.,1.-edge),2.3);
 vec3 hot=mix(vec3(.045,.16,1.),vec3(1.,.38,.036),smoothstep(.0,blue,t));
 vec3 color=mix(hot,vec3(1.,.042,.004),smoothstep(.43,.94,t));
 color+=vec3(.42,.46,.49)*gas*(1.-t);
 gl_FragColor=vec4(color*gas*heat*.63,1.);
}
`;
export function exhaust(parent,local=false){
 const root=new THREE.Group();root.name='Exhaust afterfire';parent.add(root);
 const uniforms={};for(const key of ['age','power','seed','reach','blue','radius'])uniforms[key]={value:0};
 const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,
  depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
 const mesh=new THREE.Mesh(exhaustGeometry('bmw'),material);
 mesh.userData.playerEffect=true;mesh.frustumCulled=false;mesh.visible=false;root.add(mesh);
 const light=local?new THREE.PointLight(0xff803b,0,3.4):null;
 if(light)root.add(light);
 else root.matrixAutoUpdate=false;
 let previous=0,kind=null,age=1;
 return {
  update(id,packet,dt,matrix){
   const tip=tips[id];
   if(matrix){root.matrix.copy(matrix);root.matrixWorldNeedsUpdate=true;}
   if(id!==kind||!packet){age=1;kind=id;}
   if(tip&&packet&&packet!==previous){
    age=0;mesh.geometry=exhaustGeometry(id);
    uniforms.reach.value=tip.length;uniforms.blue.value=tip.blue;
    uniforms.radius.value=tip.radius;uniforms.seed.value=packet%37;
    uniforms.power.value=(packet%256)/255;
    if(light)light.position.set(0,tip.y,tip.z+.27);
   }
   previous=packet;
   uniforms.age.value=age;
   mesh.visible=age<1;
   if(light)light.intensity=mesh.visible?3.7*uniforms.power.value*(1-age):0;
   if(mesh.visible)age+=dt/tip.duration;
  },
  dispose(){parent.remove(root);material.dispose();}
 };
}
