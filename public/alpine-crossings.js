import * as T from 'three';
import {GRAND,deckPoint} from './track.js';
import {uphill,GALLERIES,LAKE_SPAN,ICE_SPAN} from './grand-loop.js';
import {noise} from './night-materials.js';
import {bloomSource} from './material-patch.js';

// All distances are measured along the existing carriageway. Sample the
// deck for each footing, even on the curved approaches and the snow sheds.
function at(s,x,h){
 const p=deckPoint(GRAND.start+s,x);
 return new T.Vector3(p.x,p.y+h,p.z);
}

export function crossings(root){
 const steel=new T.MeshStandardMaterial({roughness:.48,metalness:.34});
 // World-space aggregate and weather streaks continue over the joints
 // between adjacent instances, including curved gallery walls.
 steel.onBeforeCompile=shader=>{
  shader.uniforms.aggregate={value:noise()};
  shader.vertexShader='varying vec3 vSpan;\n'+shader.vertexShader.replace('#include <project_vertex>',
   '#include <project_vertex>\nvSpan=(instanceMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='varying vec3 vSpan;uniform sampler2D aggregate;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 axis=vec2(vSpan.x+vSpan.z*.79,vSpan.y+vSpan.z*.16);
   vec4 coarse=texture2D(aggregate,axis*vec2(.092,.017));
   vec4 grit=texture2D(aggregate,axis*.53);
   float joints=abs(fract(vSpan.y*.34+coarse.r*.002)-.5);
   float cement=smoothstep(.15,.33,diffuseColor.g);
   float stain=1.-.36*smoothstep(.6,.83,coarse.b*.5+.5*coarse.a);
   float seam=1.-smoothstep(.001,.006+fwidth(vSpan.y)*.25,joints);
   diffuseColor.rgb*=mix(.84+.31*grit.g,stain*(.42+.46*grit.r+.46*coarse.g-.16*seam),cement);
  `)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor+=.28*cement;');
 };
 const beacon=new T.MeshBasicMaterial({toneMapped:false});bloomSource(beacon);
 const cube=new T.BoxGeometry(),wire=new T.CylinderGeometry(1,1,1,7,1,true);
 const beams=[],cables=[],lights=[],batches=[];
 const up=new T.Vector3(0,1,0),north=new T.Vector3(0,0,1);
 function beam(a,b,w,d,color,list=beams,axis=north){
  const y=b.clone().sub(a),h=y.length();
  if(h<.0001)return;
  y.normalize();
  const x=new T.Vector3().crossVectors(y,axis);
  if(x.lengthSq()<.001)x.crossVectors(y,up);
  x.normalize();
  const z=new T.Vector3().crossVectors(x,y);
  const matrix=new T.Matrix4().makeBasis(x,y,z);
  matrix.scale(new T.Vector3(w,h,d)).setPosition(a.clone().lerp(b,.5));
  list.push({matrix,color});
 }
 const cable=(a,b,r,c)=>beam(a,b,r,r,c,cables);
 function finish(name,range){
  for(const list of [beams,cables,lights]){
   if(!list.length)continue;
   const lit=list===lights;
   const mesh=new T.InstancedMesh(list===cables?wire:cube,lit?beacon:steel,list.length);
   const tint=new T.Color();
   list.forEach(({matrix,color},i)=>{
    mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint.set(color));
   });
   mesh.name=name;mesh.layers.enable(1);
   mesh.castShadow=list===beams;mesh.receiveShadow=!lit;
   mesh.computeBoundingSphere();root.add(mesh);
   batches.push({mesh,range});list.length=0;
  }
 }
 // Twin limestone pylons and a continuous catenary over Grünsee.
 const chalk=0xd0ccc0,lead=0x344957,red=0xc63622;
 for(const s of [LAKE_SPAN-144,LAKE_SPAN+144]){
  const axis=at(s+1,0,0).sub(at(s,0,0)).normalize();
  for(const n of [-1,1]){
   const x=.75+12.1*n;
   beam(at(s,x,-53),at(s,x,50),3.4,4.6,chalk,beams,axis);
   beam(at(s,x,-5),at(s,x,1.4),5.1,6,lead,beams,axis);
   beam(at(s,x,47.1),at(s,x,50.6),3.76,4.98,lead,beams,axis);
   beam(at(s,x,50.6),at(s,x,51.2),.54,.58,0xff3615,lights);
   for(const face of [-1,1]){
    beam(at(s+face*2.34,x,1),at(s+face*2.34,x,46.9),.65,.14,0x89959a,beams,axis);
    beam(at(s+face*2.435,x,4),at(s+face*2.435,x,44),.13,.075,0xffe6b8,lights,axis);
   }
  }
  // Steel wind bracing and a service catwalk across the upper bays.
  for(const n of [-1,1]){
   beam(at(s,.75+11*n,26.3),at(s,.75-11*n,43.5),.79,1.1,red,beams,axis);
   for(const y of [12,24,40]){
    const x=.75+12.1*n;
    beam(at(s,x,y),at(s,x,y+.47),3.63,4.96,lead,beams,axis);
   }
  }
  for(let k=-10;k<=10;k+=2)beam(at(s,k+.75,44.6),at(s,k+.75,46.7),.08,.1,lead);
  for(const y of [46.05,46.68])beam(at(s,-10,y),at(s,11.5,y),.09,.11,lead);
  for(const y of [-3,26,44]){
   beam(at(s,-11.4,y),at(s,12.9,y),y<0?4:2.3,3.3,chalk,beams,axis);
   for(const n of [-1,1])if(y>0){
    beam(at(s,.75+11*n,y-5),at(s,.75+5*n,y),1,2.8,chalk,beams,axis);
   }
  }
 }
 for(const side of [-1,1]){
  const x=.75+10.03*side,foot=.75+8.93*side;
  let last;
  for(let j=-32;j<=32;j++){
   const t=Math.abs(j)/16,s=LAKE_SPAN+j*9;
   const h=t<=1?5+44*t*t:49*(2-t)**1.42+.43;
   const top=at(s,x,h);
   if(last){
    cable(last,top,.225,red);
    const join=top.clone();join.y+=.35;
    cable(top,join,.315,lead);
   }
   if(Math.abs(j)!==16){
    cable(at(s,foot,-.75),top,.056,0x637987);
    beam(at(s,foot,-1),at(s,foot,.6),.5,.55,lead);
    beam(at(s,foot,.59),at(s,foot,.81),.32,.31,0x9aecff,lights);
   }
   if(j>-32)beam(at(s-9,foot,-.52),at(s,foot,-.52),1.12,1.16,lead);
   last=top;
  }
 }
 finish('Grünsee suspension bridge',2250);

 // Twin through arches with a triangulated web and transverse bracing.
 const rib=(i,n,top)=>at(ICE_SPAN+i*7,.75+n*10.75,(top?38:34)*(1-i*i/256)-.66);
 for(let i=-16;i<16;i++){
  for(const n of [-1,1]){
   for(const tier of [0,1]){
    beam(rib(i,n,tier),rib(i+1,n,tier),.84,.91,red);
   }
   beam(rib(i,n,i&1),rib(i+1,n,(i+1)&1),.49,.49,0x983222);
   if(Math.abs(i)<16){
    cable(rib(i,n,0),at(ICE_SPAN+i*7,.75+n*9.18,-.5),.096,lead);
    if(i%2===0)beam(rib(i,n,0),rib(i,n,1),.51,.58,red);
   }
   if(Math.abs(i)===16||i===15){
    const s=ICE_SPAN+Math.sign(i)*112,x=.75+n*10.75;
    beam(at(s,x,-97),at(s,x,.42),4.2,5.7,0x938d84);
   }
  }
  if(Math.abs(i)<=12&&i%2===0){
   beam(rib(i,-1,1),rib(i,1,1),.72,.84,red);
   if(i<12)for(const side of [-1,1])beam(rib(i,side,1),rib(i+2,-side,1),.35,.38,red);
  }
 }
 finish('Weissgrat steel arch',1800);

 // Open galleries on the mountain side. Narrow rafters cast bands of
 // sunlight on the deck. A continuous beam ties the uprights together.
 for(const [a,b] of GALLERIES){
  const n=Math.sign(uphill((a+b)/2)),high=.75+n*10.35,low=.75-n*9.9;
  for(let s=a;s<=b;s+=8){
   const axis=at(s+1,0,0).sub(at(s,0,0)).normalize();
   for(const x of [low,high]){
    beam(at(s,x,-12),at(s,x,7.9),1.12,1.12,0x999487,beams,axis);
    beam(at(s,x,4.44),at(s,x*.72,7.39),.86,1,0xaaa697,beams,axis);
    if(s>a)beam(at(s-8,x,7.7),at(s,x,7.7),1.25,1.28,0x918c81);
   }
   beam(at(s,low-n,7.86),at(s,high+6*n,8.54),.85,1.62,0xb5ad9c,beams,axis);
   if(s>a){
    const x=high+.87*n;
    beam(at(s-8,x,1),at(s,x,1),1.32,14,0x74746d,beams,up);
    beam(at(s-8,high,1),at(s,high,1),.52,1.2,0x343a3f,beams,up);
    beam(at(s-8,high,5.75),at(s,high,5.75),.46,.32,0x3c454c,beams,up);
    beam(at(s-6,high-.28*n,5.74),at(s-2,high-.28*n,5.74),.12,.16,0xffe2b5,lights,up);
    beam(at(s-8,high-.09*n,1.86),at(s,high-.09*n,1.86),.38,.14,0xe9b04b,beams,up);
    // Roof panels sit above the rafters. Keep a skylight along the valley.
    const z=at(s-4,high,0).sub(at(s-4,low,0)).normalize();
    beam(at(s-8.36,.75+3*n,8.94),at(s+.36,.75+3*n,8.94),.68,20,0x8b8c82,beams,z);
   }
  }
  finish('Avalanche gallery',1050);
 }
 return (camera,lamps,lean)=>{
  beacon.color.setScalar(.21+lamps*2.2);
  for(const {mesh,range} of batches){
   const b=mesh.boundingSphere;
   mesh.visible=camera.position.distanceToSquared(b.center)<(b.radius+range*(lean?.7:1))**2;
  }
 };
}
