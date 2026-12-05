import * as THREE from './assets/three.module.js';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {clusterGeometry} from './geometry-lod.js';
import {roadPoint,LOOP_LENGTH,LOOP_RADIUS,hash01} from './route.js';
import {groundHeight} from './freeway-layout.js';

// Supplied models: alpine-tree (fir), alpine-maple and alpine-mountain, all
// normalised to height 1. Trees are drawn as camera-facing impostors baked
// from the real models with the game's renderer; the nearest trees switch to
// the full model on Balanced/High. Mountains are instanced along the ring.
const KINDS=[{name:'alpine-tree',width:.66},{name:'alpine-maple',width:.8}];
const TILE_W=256,TILE_H=512;

function hasAlpha(image){const c=document.createElement('canvas');c.width=Math.min(64,image.width);c.height=Math.min(64,image.height);const x=c.getContext('2d');x.drawImage(image,0,0,c.width,c.height);const d=x.getImageData(0,0,c.width,c.height).data;for(let i=3;i<d.length;i+=4)if(d[i]<200)return true;return false;}
// The supplied maple leaf texture is drawn on white without alpha: key it out.
function keyWhite(texture){
 const image=texture.image,c=document.createElement('canvas');c.width=image.width;c.height=image.height;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);const img=ctx.getImageData(0,0,c.width,c.height),d=img.data;
 let sr=0,sg=0,sb=0,n=0;const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
 for(let i=0;i<d.length;i+=4){const r=d[i],g=d[i+1],b=d[i+2],lo=Math.min(r,g,b),hi=Math.max(r,g,b),w=sm(178,232,lo)*(1-sm(26,70,hi-lo));const a=1-w;
  if(a>.02){const k=1/a;d[i]=Math.min(255,Math.max(0,(r-255*w)*k));d[i+1]=Math.min(255,Math.max(0,(g-255*w)*k));d[i+2]=Math.min(255,Math.max(0,(b-255*w)*k));}
  d[i+3]=Math.round(a*255);if(a>.9){sr+=d[i];sg+=d[i+1];sb+=d[i+2];n++;}}
 sr/=n||1;sg/=n||1;sb/=n||1;for(let i=0;i<d.length;i+=4)if(d[i+3]<128){const t=d[i+3]/128;d[i]=d[i]*t+sr*(1-t);d[i+1]=d[i+1]*t+sg*(1-t);d[i+2]=d[i+2]*t+sb*(1-t);}
 ctx.putImageData(img,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.flipY=texture.flipY;t.wrapS=texture.wrapS;t.wrapT=texture.wrapT;t.anisotropy=4;return t;
}

function impostorMaterial(map){
 return new THREE.ShaderMaterial({
  fog:true,alphaToCoverage:true,
  uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{map:{value:null},tiles:{value:[new THREE.Vector4(),new THREE.Vector4(),new THREE.Vector4(),new THREE.Vector4()]},texSize:{value:new THREE.Vector2(1024,512)},light:{value:new THREE.Color(1,1,1)},swap:{value:new THREE.Vector2(-1,-1)},center:{value:new THREE.Vector2()}}]),
  vertexShader:`attribute vec4 tree;attribute vec4 look;uniform vec4 tiles[4];uniform vec2 swap;uniform vec2 center;varying vec2 vUv;varying float vShade;
#include <fog_pars_vertex>
void main(){
 vec4 base=modelViewMatrix*vec4(tree.xyz,1.);vec3 up=normalize(mat3(modelViewMatrix)*vec3(0.,1.,0.));vec3 side=normalize(cross(up,normalize(-base.xyz)));
 float h=tree.w,w=h*look.z;vec3 p=base.xyz+side*(position.x*w)+up*((position.y-.03)*h);
 if(distance(tree.xz,center)<(look.w<.5?swap.x:swap.y))p=vec3(0.,0.,1e5);
 vec4 mvPosition=vec4(p,1.);gl_Position=projectionMatrix*mvPosition;
 vec4 t=tiles[int(look.x+.5)];vUv=t.xy+uv*t.zw;vShade=look.y;
#include <fog_vertex>
}`,
  fragmentShader:`uniform sampler2D map;uniform vec3 light;uniform vec2 texSize;varying vec2 vUv;varying float vShade;
#include <common>
#include <fog_pars_fragment>
void main(){
 vec4 c=texture2D(map,vUv);vec2 px=vUv*texSize;float lod=max(0.,.5*log2(max(dot(dFdx(px),dFdx(px)),dot(dFdy(px),dFdy(px)))));
 float a=c.a*(1.+lod*.3);a=(a-.5)/max(fwidth(a),1e-4)+.5;if(a<.02)discard;
 gl_FragColor=vec4(c.rgb*vShade*light,clamp(a,0.,1.));
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 #include <fog_fragment>
}`});
}

export function importedScenery(root,{renderer=null}={}){
 const group=new THREE.Group();root.add(group);const loader=new GLTFLoader();
 let ready=false,low=true,placements=[],lastKey='',fullCaps=[0,0],swapLimit=0;
 const models=[],full=[[],[]],dummy=new THREE.Object3D(),center=new THREE.Vector2();
 // ---- impostors
 const quad=new THREE.InstancedBufferGeometry();quad.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,0,.5,0,0,.5,1,0,-.5,1,0],3));quad.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,1],2));quad.setIndex([0,1,2,0,2,3]);
 const impostors=new THREE.Mesh(quad,impostorMaterial());impostors.frustumCulled=false;impostors.visible=false;impostors.renderOrder=3;group.add(impostors);
 let mountainMesh=null,mountainFull=null,mountainLow=null;

 function bake(){
  const rt=new THREE.WebGLRenderTarget(TILE_W*4,TILE_H,{samples:4,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,colorSpace:THREE.SRGBColorSpace});
  const scene=new THREE.Scene();scene.add(new THREE.HemisphereLight('#f4f1e6','#6b6650',1.7));const sun=new THREE.DirectionalLight('#fff7ea',2.3);sun.position.set(.6,1.4,1.6);scene.add(sun);
  const previous={target:renderer.getRenderTarget(),color:renderer.getClearColor(new THREE.Color()),alpha:renderer.getClearAlpha(),auto:renderer.autoClear,shadow:renderer.shadowMap.enabled};
  renderer.setRenderTarget(rt);renderer.setClearColor('#25301c',0);renderer.autoClear=false;renderer.shadowMap.enabled=false;renderer.clear();
  const tiles=[];
  models.forEach((m,kind)=>{const holder=m.scene.clone();scene.add(holder);for(let view=0;view<2;view++){
   holder.rotation.y=view*Math.PI/2+kind*.6;const w=KINDS[kind].width,cam=new THREE.OrthographicCamera(-w/2,w/2,1.01,-.01,.01,10);cam.position.set(0,0,3);cam.lookAt(0,0,0);
   const tile=kind*2+view;rt.viewport.set(tile*TILE_W,0,TILE_W,TILE_H);rt.scissor.set(tile*TILE_W,0,TILE_W,TILE_H);rt.scissorTest=true;renderer.setRenderTarget(rt);renderer.render(scene,cam);
   tiles.push(new THREE.Vector4(tile/4+.5/(TILE_W*4),0,1/4-1/(TILE_W*4),1));}
   scene.remove(holder);});
  rt.scissorTest=false;rt.viewport.set(0,0,TILE_W*4,TILE_H);
  renderer.setRenderTarget(previous.target);renderer.setClearColor(previous.color,previous.alpha);renderer.autoClear=previous.auto;renderer.shadowMap.enabled=previous.shadow;
  const u=impostors.material.uniforms;u.map.value=rt.texture;u.tiles.value=tiles;u.texSize.value.set(TILE_W*4,TILE_H);
 }
 async function loadTree(kind){
  const {scene}=await loader.loadAsync('./assets/'+KINDS[kind].name+'.glb');scene.updateMatrixWorld(true);const parts=[];
  scene.traverse(o=>{if(!o.isMesh)return;const src=o.material,leaf=/leaf|leaves/i.test(src.name)||src.alphaTest>0||src.transparent;let map=src.map;
   if(leaf&&map?.image&&!hasAlpha(map.image))map=keyWhite(map);
   const material=new THREE.MeshLambertMaterial({map,color:src.color,alphaTest:leaf?.5:0,side:leaf?THREE.DoubleSide:THREE.FrontSide,alphaToCoverage:leaf});
   o.material=material;parts.push({geometry:o.geometry.clone().applyMatrix4(o.matrixWorld),material});});
  models[kind]={scene,parts};
 }
 async function loadMountains(){
  const {scene}=await loader.loadAsync('./assets/alpine-mountain.glb');scene.updateMatrixWorld(true);let geometry=null,material=null;
  scene.traverse(o=>{if(!o.isMesh)return;let g=o.geometry.clone().applyMatrix4(o.matrixWorld);if(g.index)g=g.toNonIndexed();
   // Drop the flat base skirt; the mountain is sunk into the terrain instead.
   const p=g.attributes.position,keep=[];for(let i=0;i<p.count;i+=3)if(Math.max(p.getY(i),p.getY(i+1),p.getY(i+2))>.018)keep.push(i);
   const out=new THREE.BufferGeometry();for(const [name,a] of Object.entries(g.attributes)){const arr=new Float32Array(keep.length*3*a.itemSize);keep.forEach((v,k)=>{for(let j=0;j<3*a.itemSize;j++)arr[k*3*a.itemSize+j]=a.array[v*a.itemSize+j];});out.setAttribute(name,new THREE.BufferAttribute(arr,a.itemSize));}
   geometry=out;material=new THREE.MeshLambertMaterial({map:o.material.map,color:'#bfc3d0'});});
  mountainFull=geometry;mountainLow=clusterGeometry(geometry,.028);
  mountainMesh=new THREE.InstancedMesh(mountainFull,material,16);mountainMesh.renderOrder=2;mountainMesh.frustumCulled=false;group.add(mountainMesh);placeMountains();
 }
 function placeMountains(){
  if(!mountainMesh)return;const count=14;
  for(let i=0;i<count;i++){
   const s=(i+.37+.3*(hash01(i,501)-.5))*LOOP_LENGTH/count,x=-(3000+1500*hash01(i,502)),H=820+420*hash01(i,503),a=s/LOOP_RADIUS;
   let base=Infinity;for(const ds of [-1.4,-.7,0,.7,1.4])for(const dx of [-.6,0,.6])base=Math.min(base,groundHeight(s+ds*H,x+dx*H));
   const p=roadPoint(s,x);dummy.position.set(p.x,base-.06*H,p.z);dummy.rotation.set(0,Math.PI-a+(hash01(i,504)-.5)*.5,0);dummy.scale.set(H*(.9+.2*hash01(i,505)),H,H);dummy.updateMatrix();mountainMesh.setMatrixAt(i,dummy.matrix);
  }
  mountainMesh.count=count;mountainMesh.instanceMatrix.needsUpdate=true;
 }
 function placeTrees(){
  const n=placements.length,tree=new Float32Array(n*4),look=new Float32Array(n*4);
  placements.forEach((t,i)=>{const p=roadPoint(t.s,t.x);tree.set([p.x,t.y,p.z,t.height],i*4);look.set([t.kind*2+t.variant,t.shade,KINDS[t.kind].width,t.kind],i*4);t.X=p.x;t.Z=p.z;});
  quad.setAttribute('tree',new THREE.InstancedBufferAttribute(tree,4));quad.setAttribute('look',new THREE.InstancedBufferAttribute(look,4));quad.instanceCount=n;lastKey='';
 }
 function buildFull(){
  models.forEach((m,kind)=>{for(const part of m.parts){const mesh=new THREE.InstancedMesh(part.geometry,part.material,kind?10:36);mesh.count=0;mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);group.add(mesh);full[kind].push(mesh);}});
 }
 const loaded=Promise.all([loadTree(0),loadTree(1),loadMountains()]).then(()=>{if(renderer)bake();buildFull();impostors.visible=!!renderer;ready=true;placeTrees();document.documentElement.dataset.sceneryModels='ready';})
  .catch(e=>{console.error('Scenery models could not load',e);document.documentElement.dataset.sceneryModels='failed';});

 return {loaded,impostors,
  setPlacements(list){placements=list;if(ready)placeTrees();placeMountains();},
  quality(p){low=!p.shadows;fullCaps=low?[0,0]:p.mirror?[36,10]:[22,6];swapLimit=low?0:p.mirror?110:75;if(mountainMesh)mountainMesh.geometry=low?mountainLow:mountainFull;lastKey='';},
  update(distance,light){
   if(!ready)return;impostors.material.uniforms.light.value.copy(light);
   const p=roadPoint(distance,0);center.set(p.x,p.z);impostors.material.uniforms.center.value.copy(center);
   const key=Math.round(distance/4)+':'+fullCaps;if(key===lastKey)return;lastKey=key;
   const swap=[-1,-1];
   for(let kind=0;kind<2;kind++){
    const cap=fullCaps[kind];if(!cap){for(const m of full[kind])m.count=0;continue;}
    const near=[];for(const t of placements){if(t.kind!==kind)continue;const d=Math.hypot(t.X-center.x,t.Z-center.y);if(d<swapLimit)near.push([d,t]);}
    near.sort((a,b)=>a[0]-b[0]);let limit=swapLimit;if(near.length>cap){limit=(near[cap-1][0]+near[cap][0])/2;near.length=cap;}
    swap[kind]=limit;
    near.forEach(([,t],i)=>{dummy.position.set(t.X,t.y-.03*t.height,t.Z);dummy.rotation.set(0,t.turn,0);dummy.scale.setScalar(t.height);dummy.updateMatrix();for(const m of full[kind])m.setMatrixAt(i,dummy.matrix);});
    for(const m of full[kind]){m.count=near.length;m.instanceMatrix.needsUpdate=true;}
   }
   impostors.material.uniforms.swap.value.set(swap[0],swap[1]);
  }};
}
