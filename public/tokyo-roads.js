import * as THREE from 'three';
import {tokyo,elevation,water} from './tokyo-layout.js';
import {nightUniforms} from './night-materials.js';

function asphalt(texture){
 texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=8;texture.needsUpdate=true;
 const material=new THREE.MeshStandardMaterial({map:texture,color:0xbbbccd,roughness:.39,side:THREE.DoubleSide});
 material.onBeforeCompile=s=>{
  s.uniforms.grain=nightUniforms.noiseMap;
  s.uniforms.dark=nightUniforms.lamps;
  s.vertexShader='attribute vec4 markings; varying vec4 paint;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npaint=markings;');
  s.fragmentShader='uniform sampler2D grain;uniform float dark;varying vec4 paint;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  float d=abs(paint.x),s=paint.y,w=abs(paint.z),aa=max(fwidth(d)*.55,.01);
  float edge=1.-smoothstep(.085-aa,.085+aa,abs(d-(w-.76)));
  float middle=1.-smoothstep(.083-aa,.083+aa,d);
  if(paint.z<0.)middle*=step(mod(s,10.),4.);
  vec3 tint=paint.z<0.?vec3(.86):vec3(.97,.47,.036);
  if(paint.z>0.){
   float lane=1.-smoothstep(.08-aa,.08+aa,abs(d-3.7));
   edge=max(edge,lane*step(mod(s,9.),3.6));
  }
  float ink=max(edge,middle)*paint.w;
  vec3 color=mix(tint,vec3(.9),step(middle,edge));
  float dust=texture2D(grain,vMapUv*1.3).r;
  float tread=abs(abs(mod(d,3.7)-1.85)-.81);
  diffuseColor.rgb*=.75+.21*dust+.18*smoothstep(.07,.45,tread);
  diffuseColor.rgb=mix(diffuseColor.rgb,color,ink*(.8+.18*dust));
  // Wet asphalt. Vertical reflections break across the aggregate.
  float ripple=(texture2D(grain,vec2(paint.x*.058,s*.88)).r-.5);
  float strip=paint.x+ripple*.8;
  float neon=pow(max(0.,cos(strip*3.4+sin(s*.22))),6.);
  float pool=pow(max(0.,cos(s*.175)),4.);
  vec3 hue=mix(vec3(.98,.025,.14),vec3(.02,.28,1.),.5+.5*sin(s*.074+strip*.64));
  float shine=pow(d/w,1.65)*.78*(.17+.35*pool+.4*neon)*(.22+dust+ripple*.55);
  totalEmissiveRadiance+=dark*(ink*color*.36+vec3(.021,.031,.052)*(.42+dust)+
   shine*hue+pool*vec3(.08,.09,.12)*(.3+dust));

  `);
 };
 return material;
}

export function tokyoRoads(group,texture,add){
 const mat=asphalt(texture),hit={};
 const shoulder=new THREE.MeshStandardMaterial({color:0x8c8a81,emissive:0x353948,side:THREE.DoubleSide});
 const chunks=new Map();
 for(const e of tokyo.edges){
  const {x,z,ux,uz,dx,dz,l,line,along}=e,w=line.half;
  const id=Math.floor(x/320)*100+Math.floor(z/320);
  if(!chunks.has(id))chunks.set(id,{P:[],M:[],UV:[],edge:[]});
  const {P,M,UV,edge}=chunks.get(id);
  const cx=x+dx/2,cz=z+dz/2;
  const clear=tokyo.near(cx,cz,hit,line)>3;
  const local=w<6;
  const bridge=water(cx,cz);
  const dy=line.index*.0009;
  for(const [u,v] of [[0,-1],[0,1],[1,1],[0,-1],[1,1],[1,-1]]){
   const t=u?l+.38:-.38;
   const px=x+t*ux-uz*v*w,pz=z+t*uz+ux*v*w;
   P.push(px,elevation(px,pz)+dy,pz);UV.push(px*.108,pz*.108);
   M.push(v*w,along+t,local?-w:w,clear?1:0);
   // Solid road bed, with a stone shoulder or the sides of a bridge.
   for(const side of [-1,1]){
    const r=side*(w+(v===1?3:0)),a=x+t*ux-uz*r,b=z+t*uz+ux*r;
    const outer=w+3,ex=x+t*ux-uz*side*outer,ez=z+t*uz+ux*side*outer;
    if(clear)edge.push(a,elevation(a,b)+.105,b,ex,elevation(ex,ez)-(v===1?3:-.105),ez);
   }
  }
  for(const side of [-1,1]){
   const a=cx-uz*side*(w+.34),b=cz+ux*side*(w+.34),y=elevation(a,b);
   if(!clear||tokyo.near(a,b,hit,line)<3)continue;
   const angle=Math.atan2(ux,uz);
   const rise=Math.atan((elevation(x+dx,z+dz)-elevation(x,z))/l);
   if(bridge||y>1){
    add('box',a,y+.69,b,angle,.22,1.22,.22,0x80889b);
    add('box',a,y+.48,b,angle,.31,.84,l+.16,0xb6b9bf,-rise);
    add('lit',a,y+1.22,b,angle,.09,.07,l+.18,0x9aeaff,-rise);
    if(along%28<l)add('box',a,y-14,b,angle,1.1,28,1.45,0x676560);
   }
   if(along%36<l&&w>4){
    add('box',a,y+4,b,angle,.16,8,.16,0x8992a1);
    add('box',a+uz*side*.9,y+8,b-ux*side*.9,angle,2,.14,.18,0x7b8690);
    add('lit',a+uz*side*1.55,y+7.9,b-ux*side*1.55,angle,1.28,.09,.31,0xe3f8ff);
   }
  }
 }
 for(const {P,UV,M,edge} of chunks.values()){
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));
  g.setAttribute('markings',new THREE.Float32BufferAttribute(M,4));g.computeVertexNormals();
  const road=new THREE.Mesh(g,mat);road.receiveShadow=true;group.add(road);
  if(!edge.length)continue;
  const sk=new THREE.BufferGeometry(),pos=[];
  for(let i=0;i<edge.length;i+=72)for(const k of [0,3,6,9])
   for(let j=0;j<6;j++)pos.push(...edge.slice(i+12*j+k,i+12*j+k+3));
  sk.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));sk.computeVertexNormals();
  const kerb=new THREE.Mesh(sk,shoulder);kerb.receiveShadow=true;group.add(kerb);
 }
}
