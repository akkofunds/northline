import * as T from 'three';
import {weatherUniforms} from './weather.js';
import {groundLight} from './forest-light.js';

function leaves(){
 const positions=[],normals=[],colors=[];
 let seed=5362;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function vertex(x,y,z,r,g,b,shade,nx,nz){
  positions.push(x,y,z);normals.push(nx,.88,nz);
  colors.push(r*shade,g*shade,b*shade);
 }
 // An arched central vein splits two faces with slightly different
 // exposures. Gradients are baked once into the instanced geometry.
 function blade(x,y,z,angle,length,width,rise,colour,light,arch=0){
  const a=Math.cos(angle),b=Math.sin(angle);
  const [r,g,blue]=colour;
  const u=x+a*length*.46,v=z+b*length*.46,h=y+.56*rise+width*.31+arch;
  const nx=a*.45,nz=b*.45;
  for(let s=-1;s<=1;s+=2){
   const j=nx-s*b*.37,k=nz+s*a*.37;
   vertex(x,y,z,r,g,blue,light*.43,nx,nz);
   vertex(u-b*s*width,h,v+a*s*width,r,g,blue,light*(.8+.19*s),j,k);
   vertex(x+a*length,y+rise,z+b*length,r,g,blue,light*1.33,nx,nz);
  }
 }
 function mesh(name,capacity){
  const geometry=new T.BufferGeometry();
  for(const [attr,data] of [['position',positions],['color',colors],['normal',normals]])
   geometry.setAttribute(attr,new T.Float32BufferAttribute(data,3));
  geometry.computeBoundingSphere();
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
   groundLight(shader);
   Object.assign(shader.uniforms,weatherUniforms);
   shader.vertexShader='uniform float wind,weatherTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec2 at=instanceMatrix[3].xz;
    float wave=dot(at,vec2(.37,.19))+weatherTime*2.1;
    transformed.x+=wind*position.y*.025*(sin(wave)+.38*sin(wave*2.4+position.z));
   `);
   shader.fragmentShader='uniform float snowAmount;\n'+shader.fragmentShader
    .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n normal*=faceDirection;')
    .replace('#include <color_fragment>',`
     #include <color_fragment>
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.57,.62,.66),snowAmount*smoothstep(.03,.21,diffuseColor.g));
    `);
  };
  const part=new T.InstancedMesh(geometry,material,capacity);
  part.name=name;part.count=0;part.frustumCulled=false;part.receiveShadow=true;
  part.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return part;
 }
 return {random,blade,mesh};
}

// Retain the plant's original woody framework and leaf positions. Instead
// of cutting holes in the tips with alpha testing, grow solid leaves on
// both sides of each sprig. One batch replaces the five cutout materials.
export function shrubLeaves(node){
 const {random,blade,mesh}=leaves();
 const olive=[.166,.232,.063],laurel=[.058,.132,.056],lime=[.235,.302,.083];
 node.traverse(o=>{
  if(!o.isMesh||!o.material.alphaTest)return;
  const p=o.geometry.attributes.position,index=o.geometry.index;
  for(let i=0;i<(index||p).count;i+=3){
   let x=0,y=0,z=0;
   for(let k=i;k<i+3;k++){
    const j=index?index.getX(k):k;
    x+=p.getX(j)/3;y+=p.getY(j)/3;z+=p.getZ(j)/3;
   }
   const angle=Math.atan2(z,x)+(random()-.5)*2.3;
   const light=(.36+.54*y)*(.74+.63*random());
   const colour=y+random()*.41>1.47?lime:random()<.46?olive:laurel;
   const len=.088+.084*random();
   blade(x,y,z,angle,len,.31*len,len*(.54-random()),colour,light);
   if(i%2===0)blade(x,y,z,angle+1.72,len*.81,.28*len,len*.44,colour,light*.87);
  }
 });
 const part=mesh('Understory foliage',360);
 part.setColorAt(0,new T.Color());
 return part;
}

// Several fans grow from each root. The small central footprint lets a
// colony sit on the bank without stretching grass across a steep ledge.
export function groundCover(){
 const {random,blade,mesh}=leaves();
 const ochre=[.34,.265,.102],sage=[.153,.207,.066],fern=[.082,.14,.046];
 for(let i=0;i<16;i++){
  const az=i*2.39996,r=.034*Math.sqrt(i);
  const x=r*Math.cos(az),z=r*Math.sin(az);
  const height=.19+random()*.27;
  for(let j=0;j<5;j++){
   const a=az+j*1.256+random()*.64,len=.06+random()*.26;
   blade(x,-.047,z,a,len,.009+.014*random(),height*(.34+.62*random()),i%3===0?ochre:sage,.64+random()*.66,height*.33);
  }
  if(i%2===0)blade(x,-.03,z,az,.25+random()*.21,.054,.08+random()*.17,fern,.91,.124);
 }
 return mesh('Alpine sedge and woodrush',29*2*11+23*18);
}
