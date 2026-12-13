import {approaches,SEGMENTS,streetDistance,lanesPerSide} from './streets.js';
import {roadClearance,waterField} from './terrain.js';

export const detailRange={
 post:360,mast:275,zebra:245,straight:210,turn:210,diamond:190,
 box:132,shelter:218,bench:135,bollard:115,drain:96,cover:115,
 grate:118,leaves:190,trunk:190
};
export const flatPaint=new Set(['zebra','turn','straight','diamond','drain','cover']);

// The traffic light mesh has three lenses over the road, with smaller
// pedestrian lights on the pole. Keep each bank on the same clock.
export function signalLenses(material,phase){
 material.onBeforeCompile=shader=>{
  shader.uniforms.phase=phase;
  shader.vertexShader='varying float lens,axis;\n'+shader.vertexShader
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    lens=position.y;axis=abs(instanceMatrix[0].x);`);
  shader.fragmentShader='varying float lens,axis;uniform float phase;\n'+shader.fragmentShader
   .replace('#include <emissivemap_fragment>',`
    float t=mod(phase+step(.5,axis)*16.,32.);
    bool green=t<12.,amber=t>=12.&&t<15.;
    vec3 red=vec3(3.5,.012,.004),go=vec3(.014,2.4,.58);
    vec3 light=lens>5.24?red:lens>4.98?vec3(3.2,1.15,.012):go;
    bool on=lens>5.24?t>=15.:lens>4.98?amber:green;
    if(lens<4.){
     bool lower=lens<2.36||(lens>2.8&&lens<3.24);
     light=lower?go:red;
     on=lower==green;
    }
    diffuseColor.rgb=light*.013;
    totalEmissiveRadiance=on?light:vec3(.006);
   `);
 };
}

function junctions(add){
 for(const {x,z,ux,uz,reach,width,across,turn,through,major} of approaches()){
  const yaw=Math.atan2(-uz,ux),lanes=lanesPerSide(across);
  // The original crosswalk spans local Z. Align it between the shoulders
  // and add a second bank on the signalised approaches.
  for(let i=0;i<(major?2:1);i++){
   const r=width+2.1+i*3.55;
   add('zebra',x+ux*r,z+uz*r,yaw,.95,.023,1,(2*across-1.35)/14.59);
  }
  if(major&&roadClearance(x,z,32)>26){
   const r=width+1.8,s=across+1.6;
   // A driver sees the back of the near mast. Install each signal
   // opposite its incoming lane so the stem of a T also has a light.
   // The far arm can be one lane wider. Try the next curb in that
   // case, and leave the corner clear if another street runs through it.
   for(const span of [s,s+3.5]){
    const a=x-ux*r-uz*span,b=z-uz*r+ux*span;
    if(streetDistance(a,b)<.85)continue;
    add('mast',a,b,yaw+Math.PI,1,.13,1.11,span/10.9);
    break;
   }
  }
  if(reach<42||lanes<2)continue;
  const dist=width+(major?15:12);
  // Include signed on-ramps that continue the street beyond a T.
  const ahead=through||streetDistance(x-ux*(width+15),z-uz*(width+15))<-2;
  for(let j=0;j<lanes;j++){
   const shift=1.75+3.5*j;
   const a=x+ux*dist+uz*shift,b=z+uz*dist-ux*shift;
   const right=j===lanes-1&&turn;
   if(ahead||right)add(right?'turn':'straight',a,b,yaw+Math.PI,1,.022);
  }
  if(major&&reach>75){
   const at=width+36;
   add('diamond',x+ux*at+uz*1.75,z+uz*at-ux*1.75,yaw+Math.PI,1,.022);
  }
 }
}

export function streetKit(add,ground){
 junctions(add);
 for(const e of SEGMENTS){
  const {x,z,dx,dz,l,half,road}=e;
  if(half>15||road.name==='Apron'||l<8)continue;
  const rural=half===4.65,ux=dx/l,uz=dz/l,n=Math.max(1,Math.round(l/(rural?14:17)));
  for(let j=0;j<n;j++){
   const d=(j+.5)*l/n;
   for(const side of [-1,1]){
    const yaw=Math.atan2(ux,uz)+side*Math.PI/2;
    const r=side*(half+(rural?5+(j%6):2.15)),a=x+d*ux-uz*r,b=z+d*uz+ux*r;
    if(streetDistance(a,b)<1.9||streetDistance(a,b,undefined,road)<5||waterField(a,b)>-3||roadClearance(a,b,20)<15)continue;
    const k=j+(side>0?6:0);
    if(rural){
     if(k%3===1)add('maple',a,b,d,.87,ground(a,b)-.16);
     else for(const part of ['leaves','trunk'])add(part,a,b,d,1.15+.1*(j%6),ground(a,b)-.2);
     add('bush',a+ux,b+uz,j,.75,ground(a,b)-.1);
     continue;
    }
    if(k%2===0){
     add('post',a,b,yaw,.91,.13);
     if(k%4===0)add('drain',a+uz*side*2.57,b-ux*side*2.57,yaw,.72,.018);
     if(k%10===0)add('cover',a+uz*side*4.7,b-ux*side*4.7,yaw,.74,.019);
    }else if(half>7&&k%12===3&&streetDistance(a+ux*3,b+uz*3)>1.85&&streetDistance(a-ux*3,b-uz*3)>1.85){
     add('shelter',a,b,yaw,1,.13);
     add('box',a+ux*3,b+uz*3,yaw,.92,.13);
     for(const t of [-2,0,2])add('bollard',a+ux*t+uz*side*1.53,b+uz*t-ux*side*1.53,yaw,.95,.13);
    }else if(half>7||k%3){
     for(const part of ['grate','trunk','leaves'])add(part,a,b,yaw,1,.115);
     if(k%4===1&&streetDistance(a+ux*3.5,b+uz*3.5)>1)add('bench',a+ux*3.5,b+uz*3.5,yaw,.84,.13);
    }else{
     add('maple',a,b,d,.76,.04);
     add('bush',a+ux,b+uz,j,.82,.08);
    }
   }
  }
 }
}
