import {weatherUniforms} from './weather.js';
import * as T from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {uploadInstances} from './render-budget.js';
import {passBank,passDepth,GP_EDGE} from './gp-path.js';
import {GRAND} from './track.js';
import {groundAt,point} from './alpine-terrain.js';
import {uphill,inside,VILLAGES,BORES,CROSSINGS,GALLERIES,waterLevel} from './grand-loop.js';

export async function landscape(track=false){
 const {assetURL}=await import('./load-screen.js');
 const loader=new T.TextureLoader();
 const [model,stone,branches,canopy,grass,forest,bark,needles]=await Promise.all([
  new GLTFLoader().loadAsync(assetURL('./assets/landscape.glb')),
  loader.loadAsync(assetURL('./assets/alpine/schist.webp')),
  loader.loadAsync(assetURL('./assets/alpine/branches.webp')),
  loader.loadAsync(assetURL('./assets/alpine/canopy.webp')),
  track?loader.loadAsync(assetURL('./assets/alpine/grass.webp')):null,
  new GLTFLoader().loadAsync(assetURL('./assets/forest.glb')),
  loader.loadAsync(assetURL('./assets/alpine/bark.webp')),
  loader.loadAsync(assetURL('./assets/alpine/needles.webp'))
 ]);
 stone.wrapS=stone.wrapT=T.RepeatWrapping;
 stone.colorSpace=T.SRGBColorSpace;
 stone.anisotropy=4;
 for(const t of [branches,canopy,bark,needles]){
  t.flipY=false;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;
 }
 if(grass){grass.wrapS=grass.wrapT=T.RepeatWrapping;grass.colorSpace=T.SRGBColorSpace;grass.anisotropy=4;}
 bark.wrapS=bark.wrapT=T.RepeatWrapping;
 const parts={stone,branches,canopy,grass,bark,needles};
 for(const file of [model,forest]){
  file.scene.updateMatrixWorld(true);
  file.scene.traverse(o=>{
   if(o.isMesh)parts[o.name]=o.geometry.applyMatrix4(o.matrixWorld);
  });
 }
 return parts;
}

// Only refill when moving between cells. Shared buffers keep the mirrors,
// the shadow caster pass and the main camera on the same set of objects.
function batch(root,name,geometry,material,capacity){
 const m=new T.InstancedMesh(geometry,material,capacity);
 m.name=name;m.userData.closeDetail=true;
 m.instanceMatrix.setUsage(T.DynamicDrawUsage);
 m.receiveShadow=true;m.frustumCulled=false;m.count=0;
 root.add(m);
 return m;
}
function submit(m){
 m.visible=m.count>0;
 if(m.count)uploadInstances(m.instanceMatrix,m.count);
}

function granite(stone){
 const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.88});
 mat.onBeforeCompile=s=>{
  s.uniforms.snowAmount=weatherUniforms.snowAmount;
  s.uniforms.joints={value:stone};
  s.vertexShader='varying vec3 crag,axis;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   crag=(instanceMatrix*vec4(position,1.)).xyz;
   axis=normalize(vec3(transformedNormal*mat3(viewMatrix)));
  `);
  s.fragmentShader='uniform float snowAmount;uniform sampler2D joints; varying vec3 crag,axis;\n'+s.fragmentShader.replace('#include <map_fragment>',`
   vec3 w=abs(normalize(axis));
   w*=w;w*=w;w/=max(.001,w.x+w.y+w.z);
   vec3 p=crag*.19;
   p.y+=.19*p.x-.16*p.z;
   vec3 cut=texture2D(joints,p.zy).rgb*w.x+texture2D(joints,p.xz).rgb*w.y+texture2D(joints,p.xy).rgb*w.z;
   vec3 veins=texture2D(joints,vec2(p.z+.6*p.x,p.y)*.32).rgb;
   cut=pow(cut,vec3(.79));veins=pow(veins,vec3(.77));
   float top=smoothstep(.53,.88,axis.y+.72*(veins.r-.24));
   float moss=top*(1.-smoothstep(.093,.268,cut.g));
   diffuseColor.rgb*=mix(vec3(.43,.54,.65),vec3(.17,.32,.114),moss)*(.016+cut*.93)*(.53+veins*1.69);
   // Wind-scoured snow catches on shelves above the alpine tree line.
   float tier=max(.85*snowAmount,smoothstep(524.,724.,crag.y+96.*(veins.g-.22)));
   float ice=tier*smoothstep(.04,.86,axis.y+.69*(cut.g-.19));
   vec3 cooled=vec3(.83,.92,1.02)*(.024+dot(diffuseColor.rgb,vec3(.21,.69,.1)));
   diffuseColor.rgb=mix(diffuseColor.rgb,cooled,tier);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.85,.95)*(.64+veins.r),ice);
  `).replace('#include <normal_fragment_maps>',`
   float h=dot(cut,vec3(.021,.067,.012));
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
   vec3 a=cross(dy,normal),b=cross(normal,dx);
   float det=dot(dx,a);
   normal=normalize(max(1.e-9,abs(det))*normal-sign(det)*(a*dFdx(h)+b*dFdy(h))*.28);
  `);
 };
 return mat;
}

// Scatter in road coordinates. On an Alpine cut the edge is a continuous
// grade. On Kaze the shelf and crest form two distinct changes in slope.
export function outcropField(root,kit,course){
 const mat=granite(kit.stone);
 const rocks=[0,1,2,3].map(i=>batch(root,'Gneiss '+i,kit['Gneiss'+i],mat,i===3?288:80));
 const length=(course||GRAND).length,steps=Math.ceil(length/4.7),step=length/steps;
 const dir=new T.Vector3(),matrix=new T.Matrix4(),hit={};
 let prev=-Infinity,tier,seed;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 // Calculate the positions once so changing preset cannot move a stone.
 // During driving, copy only the active matrices from these arrays.
 const positions=[],slots=[],ranges=new Uint32Array(steps+1);
 for(let j=0;j<steps;j++){
   ranges[j]=slots.length;
   seed=Math.imul(16777619,j+19447)>>>0;
   const s=(j+random()*.75)*step;
   if(course?passDepth(s)<15:inside(s,BORES)>-35||inside(s,CROSSINGS)>-133||inside(s,GALLERIES)>-15||
      VILLAGES.some(v=>s>v-43&&s<v+277))continue;
   const p=course?course.section(s):point(s);
   const rx=course?-p.uz:Math.cos(p.h),rz=course?p.ux:Math.sin(p.h);
   for(let n=-1;n<=1;n+=2){
    const high=course?passBank(s,n):null;
    if(course?high.top<1.2:n*uphill(s)<.27&&p.y<500)continue;
    // Break long walls into clusters with loose smaller stones at the toe.
    const band=Math.sin(.046*s+n)+.45*Math.sin(.14*s);
    if(course?band<-.7:Math.sin(.012*s)+.63*Math.cos(.028*s)<-.59&&p.y<488)continue;
    const count=4;
    for(let i=0;i<count;i++){
     const large=i===0;
     const h=large?(course?high.top*(.29+.08*band):1+random()*3.45)*(.69+.56*random()):.17+random()**2*.82;
     const d=course?(large?high.shoulder+.4+random()*1.63:17.7+random()*2.2)
                   :(large?13.8+h+random()*5:11.4+h+random()*3.7);
     const sunk=large?.43+random()*.32:.36;
     const a=(random()-.5)*(large?4.4:6.8);
     const floor=course?p.y+(large?high.base*.89:0):groundAt(s,p,n,d,a);
     if(!course&&floor<waterLevel(s)-h)continue;
     const y=floor-sunk*h;
     const x=p.x+n*d*rx-a*rz,z=p.z+n*d*rz+a*rx;
     const yaw=Math.atan2(-rz,rx)+random()*1.18-.59;
     const width=Math.min((d-(course?16.6:10))/1.95,h*(.54+.36*random())),run=h*(.8+random()*.58);
     const variant=Math.floor(random()*3);
     if(course&&course.near(x,z,hit)+GP_EDGE<15.+Math.max(width,run))continue;
     matrix.makeRotationY(yaw).scale(dir.set(width,h,run)).setPosition(x,y,z);
     matrix.toArray(positions,slots.length*16);
     slots.push(large?variant:3);
    }
   }
 }
 ranges[steps]=slots.length;
 const source=new Float32Array(positions);
 return (station,lean)=>{
  const index=Math.floor(station/(step*3))*3;
  if(prev===index&&tier===lean)return;
  prev=index;tier=lean;
  for(const r of rocks){r.count=0;r.castShadow=!lean;}
  const span=lean?24:47;
  for(let k=-span;k<=span;k++){
   const j=((index+k)%steps+steps)%steps;
   for(let i=ranges[j];i<ranges[j+1];i++){
    const small=slots[i]===3;
    if(small&&Math.abs(k)>(lean?10:22))continue;
    const r=rocks[slots[i]];
    if(r.count>=r.instanceMatrix.count)continue;
    r.setMatrixAt(r.count++,matrix.fromArray(source,i*16));
   }
  }
  for(const r of rocks)submit(r);
 };
}
