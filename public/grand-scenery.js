import * as T from 'three';
import {GRAND,frame,deckPoint,inTunnel} from './track.js';
import {BORES,CROSSINGS,LAKE_HEIGHT,sectorAt} from './grand-loop.js';
import {forest} from './gp-forest.js';
import {noise} from './night-materials.js';
import {Skyscrapers,fitTower} from './skyscrapers.js';
import {GROUND_Y,buildingMesh,buildingMaterial} from './city.js';
import {landmarks} from './grand-landmarks.js';

const {length,start}=GRAND;
const {smoothstep,lerp}=T.MathUtils;
const point=s=>frame(start+s);
const urban=style=>style==='city'||style==='port'||style==='canal';
function span(s,list){
 let result=-Infinity;
 for(const [a,b] of list)result=Math.max(result,Math.min(s-a,b-s));
 return result;
}
// Heights in this cross section are tied to the deck. Only the eight
// tunnel caps cross the centre, with 5.8 m of clear space underneath.
function ground(s,p,side,d){
 const style=sectorAt(s).style;
 const water=span(s,CROSSINGS);
 if(urban(style))return lerp(GROUND_Y,-4,smoothstep(water,-40,0));
 const open=(style==='coast'&&side>0)||(style==='lake'&&side<0)||style==='bay';
 const cliff=style==='ridge'?.44:1;
 const roll=1.25+.42*side*Math.sin(s*.012)+.28*Math.sin(s*.027);
 const slope=(.38+.24*Math.sin(s*.0054+side*1.6))*roll*cliff;
 let y=p.y-.55+Math.max(0,d-12)*slope+Math.min(1,d/20)*Math.sin(s*.18)*.46;
 if(d>52)y+=(d-52)*(.09*Math.sin(s*.023+side)+.05*Math.sin(s*.051));
 if(open)y=lerp(p.y-.94,-3,smoothstep(d,10,57));
 const bore=smoothstep(span(s,BORES),-44,22);
 y=lerp(y,Math.max(y,p.y+8+Math.min(68,d*.63)),bore*smoothstep(d,10,18));
 // Round the shoulder of the hill and close it below water level.
 y=lerp(y,-6,smoothstep(d,66,204));
 return lerp(y,-6,smoothstep(water,-145,0));
}

function embankments(root){
 const mat=new T.MeshLambertMaterial({vertexColors:true,map:noise(),side:T.DoubleSide});
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec4 stone=texture2D(map,vMapUv*.29);
   vec4 chip=texture2D(map,vMapUv*vec2(2.6,1.5)+stone.rg*.25);
   float seam=abs(fract(6.*vMapUv.x+stone.g*2.+stone.r*.29+.44*vMapUv.y)-.5);
   diffuseColor.rgb*=(.58+stone.g*.65+.48*(chip.b-.5))*(.68+.32*smoothstep(0.,.085,seam));
  `);
 };
 const width=[7.65,10,13,17,22,31,46,69,88,105,124,151,179,204];
 const chunks=[],c=new T.Color();
 const N=Math.ceil(length/7);
 for(let a=0;a<N;a+=72){
  const pos=[],uv=[],colors=[],index=[];
  for(const side of [-1,1]){
   for(let i=a;i<=Math.min(a+72,N);i++){
    const s=i===N?0:i*length/N,p=point(s),style=sectorAt(s).style;
    const rx=Math.cos(p.h)*side,rz=Math.sin(p.h)*side;
    for(let j=0;j<width.length;j++){
     const d=width[j],v=pos.length/3,y=ground(s,p,side,d);
     pos.push(p.x+rx*d,y,p.z+rz*d);
     uv.push((d+y)*.082,i*.61);
     const stone=j>=3&&j<6||style==='ridge';
     c.setHex(urban(style)?0x49515a:stone?0x726e60:style==='maple'?0x797237:0x5e793a);
     c.multiplyScalar(.72+.17*Math.cos(s*.045+d)+.14*Math.cos(s*.07));
     colors.push(c.r,c.g,c.b);
     if(i>a&&j){
      const k=v-width.length;
      if(side>0)index.push(k-1,k,v,v,v-1,k-1);
      else index.push(k-1,v,k,k-1,v-1,v);
     }
    }
   }
  }
  // Blend the top of each tunnel into both slopes. The first samples
  // stay low behind the entrance lintel, then the hill rises above it.
  let prev=-1;
  for(let i=a;i<=Math.min(a+72,N);i++){
   const s=i*length/N,depth=span(s,BORES);
   if(depth<0){prev=-1;continue;}
   const p=point(s),v=pos.length/3,t=urban(sectorAt(s).style)?0:smoothstep(depth,0,104);
   for(let j=0;j<=8;j++){
    const d=(j-4)*6;
    const y=p.y+7.1+t*(11+12*Math.cos(s*.026)**2+4*Math.cos(d*.22))-.016*d*d*t;
    pos.push(p.x+Math.cos(p.h)*d,y,p.z+Math.sin(p.h)*d);
    uv.push(d*.082,i*.61);colors.push(.098,.138,.07);
    if(prev>=0&&j)index.push(prev+j-1,prev+j,v+j,v+j,v+j-1,prev+j-1);
   }
   prev=v;
  }
  const g=new T.BufferGeometry();
  g.setIndex(index);
  for(const [key,array,n] of [['position',pos,3],['uv',uv,2],['color',colors,3]])
   g.setAttribute(key,new T.Float32BufferAttribute(array,n));
  g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,mat);mesh.receiveShadow=true;mesh.layers.enable(1);
  root.add(mesh);chunks.push(mesh);
 }
 return chunks;
}

function woods(plant,random){
 for(let s=0;s<length;s+=6+random()*3){
  const style=sectorAt(s).style,city=urban(style);
  if(inTunnel(GRAND.index,s)||span(s,CROSSINGS)>-140||style==='bay')continue;
  if(city&&random()<.63)continue;
  const p=point(s);
  for(const n of [-1,1]){
   if(style==='coast'&&n>0||style==='lake'&&n<0)continue;
   const sapling=(d,h,kind,tint=false)=>{
    plant({x:p.x,z:p.z,y:ground(s,p,n,d),ux:Math.sin(p.h),uz:-Math.cos(p.h)},n*d,h,kind,tint);
   };
   if(city){sapling(14+random()*3,1.9+random(),'oak');continue;}
   const blossom=style==='sakura'&&random()<.78;
   const tint=blossom?'pink':style==='maple'&&random()<.87;
   if(random()<.88)sapling(15.8+random()*4.8,1.42+random()*.88,tint?'maple':'oak',tint);
   if(random()<.88)sapling(10.7+random()*2.4,1.65+random()*1.55,'bush');
   sapling(26+random()*9,2.5+random()*1.1,'grove',tint);
   sapling(41+random()*21,3.2+random()*1.1,'grove',tint);
  }
 }
}

function skyline(root,random){
 const towers=[],sites=new Map();
 // Leave sightlines across the water. Reject overlapping lots on
 // the inside of a curve where equal stations are closer together.
 function place(s,x,size,h,outer){
  const {x:cx,z}=deckPoint(start+s,x);
  const a=Math.floor(cx/84),b=Math.floor(z/84),r=size*.66;
  for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
   const others=sites.get(i*10000+j);
   if(others?.some(t=>(t.cx-cx)**2+(t.z-z)**2<(r+t.r)**2))return;
  }
  const k=a*10000+b;
  if(!sites.has(k))sites.set(k,[]);
  sites.get(k).push({cx,z,r});
  const lot={x:cx,z,w:size,d:size,h,seed:random(),lit:.3+random()*.51,tint:random(),crown:random()<.33};
  const t=fitTower(lot);
  const box={...lot,w:t.w,h:t.h,d:t.d,rot:t.rot,style:lot.crown?5:1};
  towers.push({...box,...t,y:GROUND_Y,outer,box});
 }
 for(let s=0;s<length;s+=39+random()*26){
  const style=sectorAt(s).style;
  if(!urban(style)||span(s,CROSSINGS)>-35)continue;
  if(Math.abs(s-1100)<74||Math.abs(s-56950)<74)continue;
  const cluster=1+.5*Math.sin(s*.0037)+.28*Math.cos(s*.009);
  for(const n of [-1,1]){
   if(n<0&&style!=='city')continue;
   if(random()<.82)place(s,n*(45+random()*18),23+random()*16,32+random()*83*cluster,false);
   if(random()<.71)place(s,n*(97+random()*18),34+random()*17,39+random()*134*cluster,false);
   if(random()<.6)place(s,n*(157+random()*37),32+random()*24,60+random()*152*cluster,true);
  }
 }
 const range={value:0},mat=buildingMaterial(range);
 return new Skyscrapers(root,towers,list=>buildingMesh(list.map(t=>t.box),mat),range);
}

function water(root){
 const mat=new T.MeshStandardMaterial({color:0x297485,roughness:.29,metalness:.34,side:T.DoubleSide});
 const clock={value:0};
 mat.onBeforeCompile=shader=>{
  shader.uniforms.ripples={value:noise()};shader.uniforms.elapsed=clock;
  shader.vertexShader='varying vec3 vSea;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nvSea=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader='varying vec3 vSea; uniform sampler2D ripples; uniform float elapsed;\n'+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    vec2 p=vSea.xz*.026;
    vec2 wave=texture2D(ripples,p*vec2(.6,2.1)+.01*elapsed).rg
             +texture2D(ripples,p.yx*vec2(.55,1.4)-.014*elapsed).gr-1.;
    normal=normalize(normal+mat3(viewMatrix)*vec3(wave.x,0.,wave.y)*.33);
   `);
 };
 const sea=new T.Mesh(new T.PlaneGeometry(38000,35000),mat);
 sea.rotation.x=-Math.PI/2;sea.position.set(24000,-1.6,0);root.add(sea);
 const pos=[],idx=[];
 for(let s=21300;s<=26800;s+=10){
  const i=pos.length/3;
  for(const d of [-235,165]){
   const p=deckPoint(start+s,d);
   pos.push(p.x,LAKE_HEIGHT,p.z);
  }
  if(i)idx.push(i-2,i-1,i,i,i-1,i+1);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setIndex(idx);g.computeVertexNormals();root.add(new T.Mesh(g,mat));
 return clock;
}

export async function grandScenery(scene){
 const root=new T.Group();root.name='Grand Loop';scene.add(root);
 let seed=58221;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const fill=new T.HemisphereLight(0xa5beff,0xcc9e83,0);
 root.add(fill);
 const chunks=embankments(root),clock=water(root);
 const city=skyline(root,random),structures=landmarks(root,random);
 const [woodland]=await Promise.all([forest(root,plant=>woods(plant,random)),city.load()]);
 let lean=false,range=1200;
 return {
  quality(q){
   lean=q.lean;range=lean?680:Math.min(q.worldRange||1500,2200);
   city.quality(q);
  },
  probe(renderer,camera,s){
   if(urban(sectorAt(s-start).style))city.renderProbe(renderer,scene,camera.position);
  },
  update(camera,lamps,time){
   fill.intensity=lamps*.45;
   clock.value=time;city.update(camera);woodland(camera,lean);
   for(const mesh of chunks){
    const b=mesh.geometry.boundingSphere;
    mesh.visible=camera.position.distanceToSquared(b.center)<(range+b.radius)**2;
   }
   structures(camera,lamps,lean);
  }
 };
}
