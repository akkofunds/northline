import * as THREE from 'three';
import {SEGMENTS,approaches,streetDistance,lanesPerSide} from './streets.js';
import {waterField} from './terrain.js';
import {streetHeight} from './elevation.js';
import {nightUniforms} from './night-materials.js';

// Paint belongs to the road surface. The coordinates travel with the bends
// so dash spacing survives short segments, climbs and camera depth changes.
function surface(kit){
 const m=new THREE.MeshStandardMaterial({color:0x393c3e,roughness:.87});
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,kit,{grain:nightUniforms.noiseMap,lit:nightUniforms.lamps});
  s.vertexShader='attribute vec4 roadData; varying vec4 lane; varying vec2 street;\n'+s.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nlane=roadData;street=position.xz;');
  s.fragmentShader=`varying vec4 lane; varying vec2 street; uniform sampler2D grain; uniform float lit;
   uniform sampler2D asphalt,strip;
   uniform float hasKit;
   float stripe(float dx,float width,float aa){
    return (1.-smoothstep(width-aa,width+aa,abs(dx)))*min(1.,width*1.7/aa);
   }
  `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 grime=texture2D(grain,street*.012).rg;
   float fine=texture2D(grain,street*.17).r;
   float x=abs(lane.x),along=lane.y,lanes=lane.z;
   float aa=max(.02,fwidth(lane.x)*.7);
   float tread=abs(mod(x,3.5)-1.75);
   float dust=smoothstep(.24,.64,abs(tread-.83));
   diffuseColor.rgb*=.46+.52*fine+.36*grime.r+.16*dust;
   float gold=0.,white=0.;
   float dash=1.-smoothstep(.94,1.12,abs(mod(along+2.1,4.2)-2.1));
   if(hasKit>.5){
    vec3 tar=texture2D(asphalt,street*vec2(.106,-.106)).rgb;
    diffuseColor.rgb=tar*vec3(.72,.77,.82)*(.74+.2*grime.r+.13*fine+.13*dust);
   }
   if(lanes>0.){
    gold=stripe(x-.16,.073,aa);
    white=stripe(x-3.5*lanes,.095,aa);
    if(lanes>1.5)white=max(white,stripe(x-3.5,.098,aa)*dash);
    if(lanes>2.5)white=max(white,stripe(x-7.,.098,aa)*dash);
   }else if(lanes< -1.5){
    white=max(stripe(x-16.8,.22,aa),stripe(x,.44,aa)*step(mod(along,24.),12.));
   }else if(lanes<-.5){
    gold=stripe(lane.x+1.85,.09,aa);
    white=stripe(lane.x-1.85,.1,aa);
   }
   float ink=max(gold,white)*lane.w;
   vec3 paint=mix(vec3(.92,.56,.055),vec3(.93,.94,.91),step(gold,white))*(.74+.24*fine);
   // ModelMaker's original 8.4 m repeat. Sample the gold, white
   // shoulder and dashed bands independently of the street width.
   // Blend to the filtered stripes as the paint falls below a pixel.
   if(hasKit>.5 && lanes>0.){
    float edge=x-3.5*lanes;
    bool center=x<1.,side=edge> -1.;
    float delta=center?x-.17:side?edge:mod(x+1.75,3.5)-1.75;
    float band=center ? .162:side ? .09875:.24;
    vec4 pigment=texture2D(strip,vec2(band+delta*.1584,-along/8.4));
    float mask=step(abs(delta),center ? .13:side ? .207:.182);
    float detail=1.-smoothstep(.055,.19,aa);
    ink=mix(ink,lane.w*mask*smoothstep(.18,.49,pigment.a),detail);
    paint=mix(paint,pigment.rgb*1.19,detail);
   }
   diffuseColor.rgb=mix(diffuseColor.rgb,paint,ink);
   float pool=pow(.5+.5*cos(along*.15708),2.);
   totalEmissiveRadiance+=lit*(vec3(.14,.105,.073)*(.22+.78*pool)*(.65+grime.y*.35)+paint*ink*.47);`);
 };
 return m;
}
function sidewalk(kit){
 const m=new THREE.MeshStandardMaterial({color:0xaca99e,roughness:.9});
 m.onBeforeCompile=s=>{
  Object.assign(s.uniforms,kit,{grain:nightUniforms.noiseMap});
  s.vertexShader='varying vec2 slab;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nslab=position.xz;');
  s.fragmentShader='varying vec2 slab;uniform sampler2D grain,paving;uniform float hasKit;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 q=abs(fract(slab/2.)-.5);
   float seam=1.-smoothstep(.004,.023,min(q.x,q.y));
   if(hasKit>.5)diffuseColor.rgb=texture2D(paving,slab*.106).rgb;
   diffuseColor.rgb*=.84+.28*texture2D(grain,slab*.1).r-.23*seam;
  `);
 };
 return m;
}

export function pavement(group){
 const chunks=new Map(),rails=[];
 function chunk(x,z){
  const id=Math.floor(x/360)*100+Math.floor(z/360);
  if(!chunks.has(id))chunks.set(id,{road:[],data:[],walk:[],curb:[],ink:[]});
  return chunks.get(id);
 }
 const corners=[[-1,-1],[-1,1],[1,1],[-1,-1],[1,1],[1,-1]];
 function mark(x,z,ux,uz,half,len){
  const a=chunk(x,z).ink;
  for(const [u,v] of corners)a.push(x+ux*u*len/2-uz*v*half,.015,z+uz*u*len/2+ux*v*half);
 }

 for(const [i,e] of SEGMENTS.entries()){
  const {x,z,dx,dz,l,half,road}=e,ux=dx/l,uz=dz/l;
  // The offset edge of a bend meets the next segment on the common
  // angle bisector. Match both sides so paint, asphalt and curbs join.
  const join=other=>{
   if(other?.road!==road)return 0;
   const dot=ux*other.dx+uz*other.dz;
   return dot<0?0:(uz*other.dx-ux*other.dz)/(other.l+dot);
  };
  const start=join(SEGMENTS[i-1]),end=join(SEGMENTS[i+1]);
  const offset=(t,r)=>t+r*(start+(end-start)*t/l);
  const lot=half>15,rural=half===4.65;
  const lanes=road.gate?-1:road.name==='Runway'?-2:lot?0:lanesPerSide(half);
  const hilly=Math.min(x,x+dx)<-5000&&Math.min(z,z+dz)<-2400;
  const n=Math.ceil(l/(lot?16:hilly?5:4)),step=l/n;
  for(let j=0;j<n;j++){
   const d=step*(j+.5),cx=x+ux*d,cz=z+uz*d,c=chunk(cx,cz);
   const near=streetDistance(cx,cz,undefined,road,true);
   const open=near>(rural?2:8.2);
   const extra=lot?half:Math.min(half,2);
   const s0=!j&&e.first&&!e.mouth?-extra:j*step;
   const s1=j===n-1&&e.last?l+extra:(j+1)*step;
   for(const [u,side] of corners){
    const t=u<0?s0:s1,k=e.mouth?Math.max(0,1-t/l):0;
    const r=side*(half+(e.mouth?e.mouth.half-half:0)*k);
    const along=offset(t,r);
    const px=x+ux*along-uz*r+(e.mouth?.x||0)*k,pz=z+uz*along+ux*r+(e.mouth?.z||0)*k;
    // Forecourts sit just below the striped through road.
    const level=lot?-.036:road.points[0][1]===road.points[1][1] ? .004:0;
    c.road.push(px,hilly?streetHeight(px,pz):level,pz);
    c.data.push(r*(road.gate?.on?-1:1)+(e.mouth ? .8*k : 0),t+e.along,lanes,open?1:0);
   }
   if(lot||e.mouth)continue;
   for(const side of [-1,1]){
    const rx=-uz*side,rz=ux*side,ex=cx+rx*(half+1),ez=cz+rz*(half+1);
    if(streetDistance(ex,ez,undefined,road)<2.4)continue;
    if(waterField(ex,ez)>-2){rails.push([ex,ez,Math.atan2(ux,uz),step+.1]);continue;}
    if(rural)continue;
    // Raised curb and pavement only at a free edge. Leave the entire
    // mouth of crossing streets and parking aisles open.
    for(const [u,v] of corners){
     const dist=half+(v+1)*2.05;
     const s=offset(d+u*step/2,dist*side);
     c.walk.push(x+ux*s+rx*dist,.13,z+uz*s+rz*dist);
     const t=offset(d+u*side*step/2,half*side);
     c.curb.push(x+ux*t+rx*half,.13*v,z+uz*t+rz*half);
    }
   }
  }
 }
 for(let j=0;j<=22;j++)mark(-4236+j*6,-1522,0,1,.075,6);
 for(const {x,z,ux,uz,width,across,major} of approaches()){
  const stop=width+(major?7.95:4.55);
  mark(x+ux*stop+uz*across/2,z+uz*stop-ux*across/2,-uz,ux,.21,across-.65);
 }
 const kit={hasKit:{value:0},strip:{value:null},asphalt:{value:null},paving:{value:null}};
 const materials={road:surface(kit),walk:sidewalk(kit),ink:new THREE.MeshBasicMaterial({color:0xe8e7de,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})};
 materials.walk.side=THREE.DoubleSide;
 for(const c of chunks.values())for(const [key,material] of Object.entries(materials)){
  if(key==="walk")c.walk=c.walk.concat(c.curb);
  if(!c[key].length)continue;
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(c[key],3));
  if(key==='road')g.setAttribute('roadData',new THREE.Float32BufferAttribute(c.data,4));
  g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new THREE.Mesh(g,material);mesh.receiveShadow=true;mesh.name='Street '+key;group.add(mesh);
 }
 const rail=new THREE.InstancedMesh(new THREE.BoxGeometry(.44,.94,1),new THREE.MeshStandardMaterial({color:0x92949a}),rails.length);
 const m=new THREE.Matrix4(),v=new THREE.Vector3();
 rails.forEach(([x,z,angle,length],i)=>rail.setMatrixAt(i,m.makeRotationY(angle).scale(v.set(1,1,length)).setPosition(x,.44,z)));
 group.add(rail);
 // The source is a single four-lane block. Reuse its three texture
 // sheets on every width of street, including the curved approaches.
 return function useTexture(name,map){
  if(!['strip','asphalt','paving'].includes(name)||!map)return;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=4;map.needsUpdate=true;
  kit[name].value=map;
  if(kit.strip.value&&kit.paving.value&&kit.asphalt.value)kit.hasKit.value=1;
 };
}
