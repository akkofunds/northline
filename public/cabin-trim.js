import * as T from './assets/three.module.js';
import {refineWheel} from './wheel-detail.js';
import {windscreen} from './windscreen.js';
import {patch} from './material-patch.js';

// The wheel GLBs put their origin at the hub, with the column tilted back.
// Undo the tilt in addition to the animated steering angle so the leather,
// seams and twelve o'clock marker turn with the actual steering wheel.
const wheelToRim={value:new T.Matrix4()};
const axisCorrection=new T.Matrix4();
export function updateRim(ride,body){
 const wheel=ride.cabin?.wheel;
 if(!wheel)return;
 wheel.updateWorldMatrix(true,false);
 const y=wheel.userData.axis?.[1]??.39;
 axisCorrection.makeRotationX(Math.asin(y));
 wheelToRim.value.copy(wheel.matrixWorld).invert().multiply(body.matrixWorld).premultiply(axisCorrection);
}

// A tile of softly rounded hide cells. Encode two slopes and the height
// together so a single filtered sample gives both grain and micro-occlusion.
let grain;
function hide(){
 if(grain)return grain;
 let seed=72;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const n=128,cells=24,points=Array.from({length:cells*cells},()=>[random(),random()]);
 const texels=new Uint8Array(n*n*4),heights=new Float32Array(n*n);
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=i*cells/n,y=j*cells/n;
  let near=4,next=4;
  for(let v=Math.floor(y)-1;v<=Math.floor(y)+1;v++)for(let u=Math.floor(x)-1;u<=Math.floor(x)+1;u++){
   const p=points[((v+cells)%cells)*cells+(u+cells)%cells];
   const d=(x-u-p[0])**2+(y-v-p[1])**2;
   if(d<near){next=near;near=d;}else if(d<next)next=d;
  }
  heights[j*n+i]=.24*random()+.76*Math.min(1,(Math.sqrt(next)-Math.sqrt(near))*3);
 }
 const h=(i,j)=>heights[((j+n)%n)*n+(i+n)%n];
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=(j*n+i)*4;
  texels[k]=128+125*(h(i-1,j)-h(i+1,j));
  texels[k+1]=128+125*(h(i,j-1)-h(i,j+1));
  texels[k+2]=255*h(i,j);texels[k+3]=255;
 }
 grain=new T.DataTexture(texels,n,n);
 grain.wrapS=grain.wrapT=T.RepeatWrapping;
 grain.generateMipmaps=true;grain.minFilter=T.LinearMipmapLinearFilter;grain.magFilter=T.LinearFilter;
 grain.needsUpdate=true;
 return grain;
}

// The sleeve weave follows the model's local axes through the wrist joint.
// The same filtered hide texture used on the rim breaks up fabric highlights.
export function raceFabric(material){
 return patch(material,'race-fabric',s=>{
  s.uniforms.suitGrain={value:hide()};
  s.vertexShader='varying vec3 vCloth;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vCloth=position;');
  s.fragmentShader='uniform sampler2D suitGrain; varying vec3 vCloth;\n'+s.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    vec2 uvSuit=vec2(vCloth.x-vCloth.y*.51,vCloth.z+vCloth.y*.71);
    vec3 texel=texture2D(suitGrain,uvSuit*16.).rgb;
    float weave=sin(3800.*uvSuit.x+1850.*uvSuit.y);
    float thread=1.-smoothstep(.0006,.0016,length(fwidth(uvSuit)));
    normal=normalize(normal+vec3(texel.rg-.5,0.)*.38);
    diffuseColor.rgb*=.86+.55*(texel.b-.5)+.09*weave*thread;
   `)
   .replace('#include <opaque_fragment>',`
    // Cloth, unlike the satin dash trim, absorbs most of the skylight.
    float rim=pow(max(0.,1.-abs(dot(normal,geometryViewDir))),3.);
    float facing=max(0.,dot(normal,normalize(vec3(-.36,.81,.42))));
    outgoingLight*=.30+.6*facing+.14*rim;
    outgoingLight+=.009*rim*vec3(.72,.8,.98);
    // Soft instrument spill across the knuckles and stitched cuffs.
    outgoingLight+=lamps*vec3(.64,.84,1.)*(.001+.006*facing+.004*rim)*(.46+diffuseColor.rgb);
    #include <opaque_fragment>
   `);
 });
}

const leather=`
 #ifdef OPAQUE
 if(cabinFill>0.){
  vec3 local=(wheelToRim*vec4(vCarLocal,1.)).xyz;
  float radius=length(local.xy);
  float wheel=(1.-smoothstep(.18,.191,radius))*(1.-smoothstep(.053,.072,abs(local.z)));
  vec3 p=mix(vCarLocal,local,wheel);
  vec2 uv=p.xy+vec2(.49,.73)*p.z;
  vec3 hide=texture2D(cabinGrain,uv*13.).rgb;
  vec3 edge=abs(vCarLocal-cabinCenter)-cabinHalf;
  float insideTrim=1.-smoothstep(-.015,.02,max(max(edge.x,edge.y),edge.z));
  float dark=1.-smoothstep(.07,.32,max(max(diffuseColor.r,diffuseColor.g),diffuseColor.b));
  float mask=insideTrim*dark;
  normal=normalize(normal+vec3(hide.rg-.5,0.)*(.19+.22*wheel)*mask);
  diffuseColor.rgb*=1.+(hide.b-.59)*(.31+.34*wheel)*mask;
  roughnessFactor=mix(roughnessFactor,.50+.16*hide.b,.6*mask);
  // Stitched seam on the inner lip and a centre marker.
  // Limit to the round upper half so the flat-bottomed rims keep their shape.
  float radial=radius-rimRadius;
  float angle=atan(local.x,local.y+.00001);
  float band=wheel*smoothstep(.14,.149,radius);
  float seam=1.-smoothstep(.00049,.00117,abs(radial+.008));
  float thread=1.-smoothstep(.25,.46,abs(fract(173.*angle*rimRadius)-.5));
  float stripe=1.-smoothstep(.0055,.0066,abs(local.x));
  float arc=1.-smoothstep(1.29,1.32,abs(angle));
  vec3 trim=mix(rimColor,vec3(.82),.115);
  diffuseColor.rgb=mix(diffuseColor.rgb,trim,band*arc*max(seam*thread,stripe*.92));
 }
 #endif`;

// Only the local player's trim uses these patches. Remote cars share the
// unmodified source geometry and the traffic shader.
export function detailCabin(ride){
 refineWheel(ride);windscreen(ride);
 const svj=ride.id==='aventador',p1=ride.id==='p1';
 const tint=new T.Color(svj?0xf1b633:p1?0xff7128:0x4086e9);
 const seen=new Set();
 ride.parts.traverse(o=>{
  if(!o.isMesh)return;
  for(const m of [].concat(o.material)){
   if(!m.isMeshStandardMaterial||seen.has(m))continue;
   seen.add(m);
   if(p1&&/^Carbon[12]$/.test(m.name)&&m.normalMap){
    patch(m,'cabin-weave',s=>{
     s.vertexShader='uniform float cabinFill;\n'+s.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      #ifdef USE_NORMALMAP
       if(cabinFill>0.)vNormalMapUv*=3.5;
      #endif
     `);
    });
   }
   if(!/InteriorA|^CabinTrim$|^INT_Interior$/.test(m.name))continue;
   patch(m,'cabin-hide',s=>{
    Object.assign(s.uniforms,{cabinGrain:{value:hide()},wheelToRim,rimColor:{value:tint},
     rimRadius:{value:p1?.164:.160}});
    s.fragmentShader='uniform sampler2D cabinGrain;uniform mat4 wheelToRim;uniform vec3 rimColor;uniform float rimRadius;\n'
     +s.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n'+leather);
   });
  }
 });
}
