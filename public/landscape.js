import * as T from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {uploadInstances} from './render-budget.js';
import {passBank,passDepth,GP_EDGE} from './gp-path.js';
import {GRAND} from './track.js';
import {bank,point} from './alpine-terrain.js';
import {uphill,inside,VILLAGES,BORES,CROSSINGS,GALLERIES,waterLevel} from './grand-loop.js';

export async function landscape(){
 const {assetURL}=await import('./load-screen.js');
 const loader=new T.TextureLoader();
 const [model,stone]=await Promise.all([
  new GLTFLoader().loadAsync(assetURL('./assets/landscape.glb')),
  loader.loadAsync(assetURL('./assets/alpine/gneiss.webp'))
 ]);
 stone.wrapS=stone.wrapT=T.RepeatWrapping;
 stone.colorSpace=T.SRGBColorSpace;
 stone.anisotropy=4;
 const parts={stone};
 model.scene.updateMatrixWorld(true);
 model.scene.traverse(o=>{
  if(o.isMesh)parts[o.name]=o.geometry.applyMatrix4(o.matrixWorld);
 });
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
  s.uniforms.joints={value:stone};
  s.vertexShader='varying vec3 crag,axis;\n'+s.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   crag=(instanceMatrix*vec4(position,1.)).xyz;
   axis=normalize(vec3(transformedNormal*mat3(viewMatrix)));
  `);
  s.fragmentShader='uniform sampler2D joints; varying vec3 crag,axis;\n'+s.fragmentShader.replace('#include <map_fragment>',`
   vec3 w=abs(normalize(axis));
   w*=w;w*=w;w/=max(.001,w.x+w.y+w.z);
   vec3 p=crag*.19;
   p.y+=.19*p.x-.16*p.z;
   vec3 cut=texture2D(joints,p.zy).rgb*w.x+texture2D(joints,p.xz).rgb*w.y+texture2D(joints,p.xy).rgb*w.z;
   vec3 veins=texture2D(joints,vec2(p.z+.6*p.x,p.y)*.32).rgb;
   float top=smoothstep(.53,.88,axis.y+.72*(veins.r-.24));
   float moss=top*(1.-smoothstep(.093,.268,cut.g));
   diffuseColor.rgb*=mix(vec3(.43,.54,.65),vec3(.17,.32,.114),moss)*(.016+cut*.93)*(.53+veins*1.69);
   // Wind-scoured snow catches on shelves above the alpine tree line.
   float tier=smoothstep(524.,724.,crag.y+96.*(veins.g-.22));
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
    if(!course&&Math.sin(.012*s)+.63*Math.cos(.028*s)<-.59&&p.y<488)continue;
    const count=4;
    for(let i=0;i<count;i++){
     const large=i===0;
     const h=large?(course?high.top*.43:1+random()*3.45)*(.69+.56*random()):.17+random()**2*.82;
     const d=course?(large?high.shoulder+.99:17.7+random()*2.2)
                   :(large?13.8+h+random()*5:11.4+h+random()*3.7);
     const floor=course?p.y+(large?high.base*.89:0):bank(s,p,n,d);
     if(!course&&floor<waterLevel(s)-h)continue;
     const y=floor-(large?.36:.32)*h;
     const a=large?0:random()*2.8-1.4;
     const x=p.x+n*d*rx-a*rz,z=p.z+n*d*rz+a*rx;
     const yaw=Math.atan2(-rz,rx)+random()*.5-.25;
     const width=Math.min((d-(course?16.6:10))/1.95,h*(.54+.36*random())),run=h*(.65+random()*.53);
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

// This texture covers one bough, not the tree. Curved, overlapping pairs of
// sprays in the GLB give the branches depth even from directly underneath.
function needles(){
 const canvas=document.createElement('canvas');canvas.width=384;canvas.height=512;
 const ctx=canvas.getContext('2d');
 let seed=31971;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 function stroke(x,y,a,b,width,color){
  ctx.lineWidth=width;ctx.strokeStyle=color;
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);ctx.stroke();
 }
 const colors=['#172e27','#264738','#385c3d','#557748','#66854e','#739059','#89a558'];
 stroke(192,512,192,17,8,'#503b2c');
 for(let i=0;i<87;i++){
  const s=i/87,x=192,y=504-470*s,side=i%2?1:-1;
  const dx=side*(.52+.48*random())*(180-166*s),dy=-(18+84*random())*(1-.72*s);
  stroke(x,y,x+dx,y+dy,5,colors[i%3]);
  for(let j=0;j<22;j++){
   const t=j/22,xx=x+dx*t,yy=y+dy*t;
   const u=side*(5+19*random()),v=(j%2?-1:.63)*(8+random()*32)*(1-.4*s);
   const c=Math.floor(random()*3+1.3*t);
   stroke(xx,yy,xx+u,yy+v,5,colors[c]);
   for(let a=0;a<14;a++){
    const bx=xx+u*a/14,by=yy+v*a/14;
    stroke(bx,by,bx+(random()-.42)*17,by+random()*13-9,1.55+random(),colors[c+Math.floor(random()*3)]);
   }
  }
 }
 const map=new T.CanvasTexture(canvas);map.flipY=false;map.colorSpace=T.SRGBColorSpace;
 const material=new T.MeshLambertMaterial({map,vertexColors:true,alphaTest:.4,alphaToCoverage:true,side:T.DoubleSide});
 // Wrap the light through the underside of needle clusters. The two
 // crossing branch ribbons must not have two different dark faces.
 material.onBeforeCompile=s=>{
  s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>',
   '#include <beginnormal_vertex>\nobjectNormal=normalize(vec3(position.x,.16,position.z));');
  s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',
   '#include <normal_fragment_begin>\nnormal*=faceDirection;');
 };
 return material;
}

export function firs(root,kit){
 const bark=batch(root,'Spruce timber',kit.Bark,new T.MeshLambertMaterial({vertexColors:true}),256);
 const crown=batch(root,'Spruce boughs',kit.Sprays,needles(),256);
 const m=new T.Matrix4(),size=new T.Vector3();
 const tint=new T.Color();
 const centre=new T.Vector3(Infinity,Infinity,Infinity);
 let tier;
 return (camera,lean,cells,key)=>{
  const at=camera.position;
  if(tier===lean&&centre.distanceToSquared(at)<25)return;
  tier=lean;centre.copy(at);
  const r=lean?39:85;
  bark.count=crown.count=0;
  bark.castShadow=crown.castShadow=!lean;
  for(let ix=-1;ix<=1;ix++)for(let iz=-1;iz<=1;iz++){
   const trees=cells.get(key(at.x+ix*260,at.z+iz*260));
   if(!trees)continue;
   for(const t of trees){
    if((t.x-at.x)**2+(t.y-at.y)**2+(t.z-at.z)**2>r*r||crown.count===256)continue;
    m.makeRotationY(t.rotation).scale(size.set(t.w,t.h,t.w)).setPosition(t.x,t.y,t.z);
    crown.setColorAt(crown.count,tint.setScalar(.79+.72*t.tint));
    crown.setMatrixAt(crown.count++,m);
    bark.setMatrixAt(bark.count++,m);
   }
  }
  submit(bark);submit(crown);
  if(crown.count)uploadInstances(crown.instanceColor,crown.count);
 };
}
