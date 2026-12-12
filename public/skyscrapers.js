import * as THREE from 'three';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {nightUniforms} from './night-materials.js';
import {TOWER_MODELS,FRAMES,fitTower,sinkCorePositions} from './tower-fit.js';

// The city's buildings: the seven designs of "Low Poly Skyscrapers" by
// exleute (CC BY 4.0), instanced on every built lot. Their glass is a tinted
// mirror (sky, clouds and sun by day). Behind each pane the shader casts the
// view into a room of its own (back wall with desks, ceiling light panels,
// carpet, blinds at random heights), lit or dark as the hour in Chicago has
// it, so the plain geometry reads as occupied offices. Frames and trim are
// drawn near the camera; farther out the glass alone, its panes grown to meet
// so the dark core behind never shows through; beyond the tower range, a box
// of the same size with painted glass.
export const TOWER_URL='./assets/skyscrapers.glb';
export {TOWER_MODELS,FRAMES,fitTower};

// Per-pane and per-tower values are flat: interpolated, they drift a hair
// from pixel to pixel and the hashes below turn that into speckle.
const GLASS_VERTEX_PARS=`attribute vec4 aPane;attribute vec2 aPaneSize;attribute vec2 aJoint;attribute vec4 aShape;attribute vec4 aLook;
varying vec2 vPaneUV;flat varying vec2 vPaneKey;flat varying vec2 vPaneSize;flat varying vec4 vShape;flat varying vec4 vLook;varying vec3 vTowerWorld;varying vec3 vTowerN;varying float vLocalY;`;
const GLASS_VERTEX=`vPaneUV=aPane.xy;vPaneKey=aPane.zw;vPaneSize=aPaneSize;vShape=aShape;vLook=aLook;vLocalY=position.y;
 vTowerWorld=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;vTowerN=mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal;`;
// Each pane grown by half the joint on every side (along the facade and up),
// so neighbouring panes meet.
const GLASS_JOINT=`{vec3 along=normalize(vec3(-objectNormal.z,0.,objectNormal.x)+vec3(1e-6,0.,0.));transformed+=along*(aPane.x*2.-1.)*aJoint.x+vec3(0.,(aPane.y*2.-1.)*aJoint.y,0.);}`;
const GLASS_PARS=`varying vec2 vPaneUV;flat varying vec2 vPaneKey;flat varying vec2 vPaneSize;flat varying vec4 vShape;flat varying vec4 vLook;varying vec3 vTowerWorld;varying vec3 vTowerN;varying float vLocalY;
uniform float time;uniform float windowGlow;uniform float officeLights;uniform vec3 skyAmbient;uniform float lamps;uniform float quality;
float gh(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}`;
const GLASS_FRAGMENT=`{
 float sh=vShape.x,sv=vShape.y,pitch=vShape.z,top=vShape.w;
 float seed=vLook.x,share=vLook.y,tint=vLook.z,crown=vLook.w;
 // Each pane split into rooms: bays about 2.7 m wide, storeys about 4 m
 // (a stretched tower has two or three storeys behind each modelled one).
 vec2 paneM=max(vPaneSize*vec2(sh,sv),vec2(.5));
 vec2 rooms=vec2(max(1.,floor(paneM.x/2.7+.5)),max(1.,floor(pitch*sv/4.+.5)));
 vec2 g=vPaneUV*rooms;vec2 fw=fwidth(g);float far=smoothstep(.3,.85,max(fw.x,fw.y));
 vec2 cell=min(floor(g),rooms-1.),f=clamp(g-cell,0.,1.),roomM=paneM/rooms,fm=f*roomM,aa=max(roomM*fw,vec2(1e-4));
 float level=vPaneKey.y*rooms.y+cell.y,paneId=vPaneKey.x;
 float room=gh(vec3(paneId*517.3+cell.x*13.7,level*.37+1.,seed*41.));
 // Painted storey slabs and mullions between the rooms of a stretched pane.
 float slab=cell.y>.5?1.-smoothstep(.55-aa.y,.55+aa.y,fm.y):0.,mull=cell.x>.5?1.-smoothstep(.08-aa.x,.08+aa.x,fm.x):0.;
 float solid=max(slab,mull)*(1.-far);
 // Lights: a share of the rooms, set by the hour (officeLights) and how busy
 // the tower is; some storeys entirely dark; now and then a room switches.
 float vacant=step(gh(vec3(level,seed*7.1,3.)),.15);
 float want=clamp(share*officeLights*1.9,0.,.95);
 float on=step(gh(vec3(room*71.,floor(time/97.+room*13.),seed*3.)),want)*(1.-vacant);
 float tenant=gh(vec3(floor(level/4.),seed*19.,7.));
 vec3 lamp=tenant<.55?vec3(1.,.95,.86):tenant<.85?vec3(.84,.92,1.):vec3(1.,.8,.58);
 // The room: the view ray cast into a box behind the glass (x along the
 // facade, y up, z inwards); the nearest wall it meets is what you see.
 vec3 N=normalize(vTowerN),T=normalize(vec3(-N.z,0.,N.x)+vec3(1e-5,0.,0.));
 vec3 rd=normalize(vTowerWorld-cameraPosition);
 vec3 dir=vec3(dot(rd,T),rd.y,max(.03,-dot(rd,N)));
 dir.x=dir.x>=0.?max(dir.x,1e-4):min(dir.x,-1e-4);dir.y=dir.y>=0.?max(dir.y,1e-4):min(dir.y,-1e-4);
 float shade;vec3 albedo;
 if(quality<.5){
  // Low: no room cast behind the glass, a flat one lit towards the ceiling.
  albedo=vec3(.6,.59,.56);shade=.5+.45*f.y;
 }else{
 float depth=clamp(roomM.x*(1.6+room),4.5,10.);
 vec3 box=vec3(roomM,depth),p0=vec3(fm,0.),tv=(step(0.,dir)*box-p0)/dir;
 float t,face;if(tv.z<=tv.x&&tv.z<=tv.y){t=tv.z;face=2.;}else if(tv.y<=tv.x){t=tv.y;face=1.;}else{t=tv.x;face=0.;}
 vec3 q=clamp((p0+dir*t)/box,0.,1.);
 if(face>1.5){
  // Back wall: lighter under the lamps, with desks, screens and shelving.
  albedo=mix(vec3(.62,.6,.56),vec3(.48,.5,.53),step(.6,room));shade=.5+.45*q.y;
  float x=fract(q.x*max(1.,floor(roomM.x/1.6))+room);
  float desk=step(.2,q.y)*step(q.y,.31)*step(.1,x)*step(x,.9),screen=step(.33,q.y)*step(q.y,.42)*step(.3,x)*step(x,.62)*step(.45,room);
  shade*=1.-.6*desk;shade=mix(shade,1.6,screen*.8);albedo=mix(albedo,vec3(.55,.7,1.),screen);
  float shelf=step(.72,room)*step(.45,q.y)*step(q.y,.85)*step(.62,q.x)*step(q.x,.95);shade*=1.-.45*shelf;
 }else if(face>.5){
  if(dir.y>0.){
   // Ceiling: rows of light panels.
   vec2 c=q.xz*vec2(roomM.x,depth)/vec2(1.35,1.5);vec2 cf=abs(fract(c+.25)-.5);float panel=step(cf.x,.28)*step(cf.y,.2);
   albedo=vec3(.75);shade=.32+3.4*panel;
  }else{albedo=vec3(.26,.26,.28);shade=.28+.22*(1.-q.z);}
 }else{albedo=vec3(.58,.57,.55);shade=.36+.32*q.y;}
 shade*=1.-.25*q.z*float(face<1.5);
 }
 // Blinds hang at the glass, down to a different height in each room.
 float blind=step(.42,gh(vec3(room*13.,level,2.)))*gh(vec3(room*7.,level,5.))*.92,onBlind=step(1.-blind,f.y);
 if(onBlind>.5){shade=.85*(.72+.28*step(.5,fract(fm.y/.1)));albedo=vec3(.8,.78,.74);}
 // What is inside: the room lights, daylight from outside, and a faint glow
 // in the dark rooms; at a distance, the average of many rooms.
 vec3 inside=lamp*shade*on*windowGlow*1.35+skyAmbient*albedo*.12+lamp*albedo*.02*(1.-on)*lamps;
 vec3 average=lamp*1.15*want*.85*windowGlow*1.35+skyAmbient*.07;
 inside=mix(inside,average,far);
 // The glass: coated, a tinted mirror (by day mostly the sky and the city
 // reflected); the room shows through where it is not reflecting (less at a
 // glancing angle), and lit rooms glow through at night.
 float F=.05+.95*pow(max(1.-dir.z,0.),5.);
 vec3 tc=tint<.4?vec3(.5,.64,.68):tint<.65?vec3(.46,.55,.68):tint<.85?vec3(.6,.62,.64):vec3(.68,.58,.46);
 diffuseColor.rgb=tc;metalnessFactor=.96;roughnessFactor=.03+.035*gh(vec3(paneId*3.,seed,9.));
 totalEmissiveRadiance+=inside*(1.-F)*.7*(1.-solid);
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.045,.05,.055),solid);metalnessFactor=mix(metalnessFactor,.3,solid);roughnessFactor=mix(roughnessFactor,.55,solid);
 // No two panes quite flat: each reflection a little different.
 vec2 tilt=(vec2(gh(vec3(paneId*91.,1.,seed)),gh(vec3(paneId*37.,2.,seed)))-.5)*.045*(1.-far);
 normal=normalize(normal+mat3(viewMatrix)*(T*tilt.x+vec3(0.,tilt.y,0.)));
 // Lit crowns on some towers at night.
 float fromTop=(top-vLocalY)*sv;
 if(crown>.5&&fromTop<10.)totalEmissiveRadiance+=mix(vec3(.75,.9,1.),vec3(1.,.82,.55),step(.5,fract(seed*7.)))*(1.-smoothstep(6.,10.,fromTop))*lamps*1.4*(1.-solid);
}`;
function glassMaterial(){
 const m=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.05,metalness:.9,envMapIntensity:1});
 m.onBeforeCompile=shader=>{
  for(const k of ['time','officeLights','skyAmbient','lamps','quality'])shader.uniforms[k]=nightUniforms[k];shader.uniforms.windowGlow=nightUniforms.windowGlow;
  shader.vertexShader=GLASS_VERTEX_PARS+'\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+GLASS_JOINT).replace('#include <project_vertex>','#include <project_vertex>\n'+GLASS_VERTEX);
  shader.fragmentShader=GLASS_PARS+'\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n'+GLASS_FRAGMENT)
   // The glass reflects the probe, and the probe sees the glass: never let a
   // bad value feed back into it. The sun's glint off a near-perfect mirror is
   // capped too, or bloom whites out half the screen.
   .replace('#include <opaque_fragment>','if(any(isnan(outgoingLight))||any(isinf(outgoingLight)))outgoingLight=vec3(0.);outgoingLight=min(outgoingLight,vec3(7.));\n#include <opaque_fragment>');
 };
 m.customProgramCacheKey=()=>'tower-glass-v5';return m;
}
// Red aviation lights on the tallest roofs, blinking together at night.
function beaconMaterial(){
 return new THREE.ShaderMaterial({uniforms:{time:nightUniforms.time,lamps:nightUniforms.lamps},transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  vertexShader:`uniform float time;uniform float lamps;varying float vOn;varying vec2 vUv;
void main(){vec4 w=modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.);float d=length(cameraPosition-w.xyz);
 vOn=lamps*step(fract(time*.6+fract(w.x*.0007)*.08),.34)*(1.-smoothstep(4000.,7000.,d));vUv=position.xy;
 vec4 mv=viewMatrix*w;mv.xy+=position.xy*(1.4+d*.0024);gl_Position=projectionMatrix*mv;}`,
  fragmentShader:`varying float vOn;varying vec2 vUv;void main(){float r2=dot(vUv,vUv);gl_FragColor=vec4(vec3(1.,.08,.04)*vOn*(exp(-r2*9.)*3.+exp(-r2*2.5)*.35)*(1.-smoothstep(.8,1.,r2)),1.);}`});
}

function sinkCore(geometry){sinkCorePositions(geometry.attributes.position.array);geometry.attributes.position.needsUpdate=true;}

export class Skyscrapers {
 // towers: [{x, z, rot, type, sh, sv, w, d, h, seed, lit, tint, frame, crown, outer}];
 // fallback(list): an instanced box per tower (its exact size, with painted
 // glass), drawn wherever the model is not: before it loads and beyond the
 // tower range. boxRange: the boxes' shader hides every box closer to the
 // camera than its value (the model stands there).
 constructor(scene,towers,fallback,boxRange={value:0}){
  this.scene=scene;this.towers=towers;this.ready=false;this.glassRange=2600;this.shellRange=1000;this.cityRange=6000;this.outer=true;this.boxRange=boxRange;
  this.group=new THREE.Group();this.group.name='skyscrapers';scene.add(this.group);
  // Static boxes, in two sets so lighter presets can drop the outer city.
  this.boxes=fallback(towers.filter(t=>!t.outer));this.outerBoxes=fallback(towers.filter(t=>t.outer));
  for(const [mesh,name] of [[this.boxes,'tower-boxes'],[this.outerBoxes,'tower-boxes-outer']]){mesh.name=name;mesh.layers.enable(1);this.group.add(mesh);}
  this.matrices=towers.map(t=>new THREE.Matrix4().makeRotationY(t.rot).scale(new THREE.Vector3(t.sh,t.sv,t.sh)).setPosition(t.x,t.y??-.15,t.z));
  this.spheres=towers.map(t=>new THREE.Sphere(new THREE.Vector3(t.x,(t.y??0)+t.h/2,t.z),Math.hypot(t.w/2,t.h/2,t.d/2)));
  this.frustum=new THREE.Frustum();this.viewProj=new THREE.Matrix4();
  // The towers in 250 m cells, so each frame visits only those in range.
  const C=this.cell=250;let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  for(const t of towers){x0=Math.min(x0,t.x);z0=Math.min(z0,t.z);x1=Math.max(x1,t.x);z1=Math.max(z1,t.z);}
  this.gx=towers.length?Math.floor(x0/C):0;this.gz=towers.length?Math.floor(z0/C):0;
  this.nx=towers.length?Math.floor(x1/C)-this.gx+1:0;this.nz=towers.length?Math.floor(z1/C)-this.gz+1:0;
  this.cells=Array.from({length:this.nx*this.nz},()=>[]);
  towers.forEach((t,k)=>this.cells[(Math.floor(t.z/C)-this.gz)*this.nx+Math.floor(t.x/C)-this.gx].push(k));
  // Beacons on towers over 120 m.
  const tall=towers.filter(t=>t.h>120),g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));g.setIndex([0,1,2,0,2,3]);
  this.beacons=new THREE.InstancedMesh(g,beaconMaterial(),Math.max(1,tall.length));
  tall.forEach((t,i)=>this.beacons.setMatrixAt(i,new THREE.Matrix4().makeTranslation(t.x,(t.y??0)+t.h+1.2,t.z)));this.beacons.count=tall.length;
  this.beacons.frustumCulled=false;this.beacons.renderOrder=21;this.beacons.name='tower-beacons';this.group.add(this.beacons);
 }
 load(url=TOWER_URL){
  return new GLTFLoader().loadAsync(url).then(gltf=>{
   const glass=this.glassMaterial=glassMaterial(),shell=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.6}),body=new THREE.MeshStandardMaterial({color:'#1c1e22',roughness:.85,metalness:.05,side:THREE.DoubleSide});
   // The model's own roofs (a deck inside a parapet) and base plates.
   const roof=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.9,metalness:0,side:THREE.DoubleSide});
   this.types=TOWER_MODELS.map((model,type)=>{
    // The model's nodes are the seven towers in order.
    const node=gltf.scene.children[type],parts=[];node?.traverse(o=>{if(o.isMesh)parts.push(o);});
    const pick=name=>parts.find(o=>o.material.name===name)?.geometry;
    const count=Math.max(1,this.towers.filter(t=>t.type===type).length);
    let g=pick('glass'),s=pick('shell'),b=pick('body'),r=pick('roof');if(!g||!s||!b||!r)throw Error('Tower '+type+' is incomplete in '+url);
    // Frames and cores: one normal per face, computed here. (Flat shading in
    // the shader gives NaN on a face seen exactly edge-on, and bloom spreads
    // a single NaN pixel over the whole frame.)
    s=s.toNonIndexed();s.computeVertexNormals();b=b.toNonIndexed();sinkCore(b);b.computeVertexNormals();r=r.toNonIndexed();r.computeVertexNormals();
    g.setAttribute('aPane',g.getAttribute('_pane'));g.setAttribute('aPaneSize',g.getAttribute('_panesize'));g.deleteAttribute('_pane');g.deleteAttribute('_panesize');
    const joint=new Float32Array(g.attributes.position.count*2);for(let k=0;k<joint.length;k+=2)joint.set(model.joint,k);g.setAttribute('aJoint',new THREE.BufferAttribute(joint,2));
    const make=(geometry,material,extra)=>{const m=new THREE.InstancedMesh(geometry,material,count);m.frustumCulled=false;m.count=0;m.matrixAutoUpdate=false;
     for(const [name,size] of extra){const a=new THREE.InstancedBufferAttribute(new Float32Array(count*size),size);a.setUsage(THREE.DynamicDrawUsage);geometry.setAttribute(name,a);}
     m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.group.add(m);return m;};
    const set={glass:make(g,glass,[['aShape',4],['aLook',4]]),shell:make(s,shell,[]),body:make(b,body,[]),roof:make(r,roof,[])};
    set.shell.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(count*3),3);set.shell.instanceColor.setUsage(THREE.DynamicDrawUsage);
    set.glass.name='tower-glass-'+type;set.shell.name='tower-frames-'+type;set.body.name='tower-core-'+type;set.roof.name='tower-roof-'+type;
    return set;
   });
   if(this.probe){glass.envMap=this.probe.target.texture;glass.needsUpdate=true;}
   this.ready=true;
  });
 }
 quality(q){this.glassRange=q.towerGlass??2600;this.shellRange=q.towerFrames??1000;this.cityRange=q.cityRange??6000;this.outer=q.outerCity!==false;this.outerBoxes.visible=this.outer;this.setReflections(q.reflections||0);}
 // Where the models stand in for the boxes.
 get modelRange(){return this.ready?Math.min(this.glassRange,this.cityRange):0;}
 // City reflections in the glass (High and up): a cube camera above the view
 // renders the sky, the ground, the water and every tower as its box
 // (objects on layer 1), one face a frame; the glass reflects that instead of
 // the sky alone.
 setReflections(size){
  if((this.probe?.size||0)===size)return;
  this.probe?.target.dispose();this.probe=null;
  if(size>0){const target=new THREE.WebGLCubeRenderTarget(size,{type:THREE.HalfFloatType,generateMipmaps:false});const camera=new THREE.CubeCamera(1,9000,target);
   for(const c of camera.children)c.layers.set(1);this.probe={size,target,camera,face:0};}
  this.glassMaterial&&(this.glassMaterial.envMap=this.probe?.target.texture||null,this.glassMaterial.needsUpdate=true);
 }
 renderProbe(renderer,scene,eye){
  const probe=this.probe;if(!probe||!this.ready)return;
  const cam=probe.camera;if(cam.coordinateSystem!==renderer.coordinateSystem){cam.coordinateSystem=renderer.coordinateSystem;cam.updateCoordinateSystem();}
  if(probe.face===0){cam.position.set(eye.x,Math.max(eye.y+30,55),eye.z);cam.updateMatrixWorld(true);}
  const previous=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false;
  // The probe sees every tower as its box (the models are not on its layer).
  const range=this.boxRange.value;this.boxRange.value=0;
  renderer.setRenderTarget(probe.target,probe.face);renderer.render(scene,cam.children[probe.face]);renderer.setRenderTarget(previous);renderer.shadowMap.autoUpdate=shadows;
  this.boxRange.value=range;
  probe.face=(probe.face+1)%6;if(probe.face===0)probe.target.texture.needsPMREMUpdate=true;
 }
 // The towers drawn as models from this camera: in the models' range, in
 // view and in the part of the city the preset shows. visit(k, distance).
 select(camera,visit){
  camera.updateMatrixWorld();this.frustum.setFromProjectionMatrix(this.viewProj.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const p=camera.position,C=this.cell,range=this.modelRange;if(range<=0)return;
  const i0=Math.max(0,Math.floor((p.x-range)/C)-this.gx),i1=Math.min(this.nx-1,Math.floor((p.x+range)/C)-this.gx);
  const j0=Math.max(0,Math.floor((p.z-range)/C)-this.gz),j1=Math.min(this.nz-1,Math.floor((p.z+range)/C)-this.gz);
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++)for(const k of this.cells[j*this.nx+i]){
   const t=this.towers[k];if(t.outer&&!this.outer)continue;
   const d=Math.hypot(t.x-p.x,t.z-p.z);if(d<range&&this.frustum.intersectsSphere(this.spheres[k]))visit(k,d);
  }
 }
 update(camera){
  this.beacons.visible=nightUniforms.lamps.value>.02;
  // Boxes give way to models 2 m inside the models' range: in that band both
  // are drawn, never neither.
  this.boxRange.value=Math.max(0,this.modelRange-2);
  if(!this.ready||!this.types)return;
  const counts=this.types.map(()=>[0,0]);
  this.select(camera,(k,d)=>{
   const t=this.towers[k],set=this.types[t.type],c=counts[t.type],m=this.matrices[k].elements;
   set.glass.instanceMatrix.array.set(m,c[0]*16);set.body.instanceMatrix.array.set(m,c[0]*16);set.roof.instanceMatrix.array.set(m,c[0]*16);
   set.glass.geometry.attributes.aShape.array.set([t.sh,t.sv,TOWER_MODELS[t.type].pitch,TOWER_MODELS[t.type].size[1]],c[0]*4);
   set.glass.geometry.attributes.aLook.array.set([t.seed,t.lit,t.tint,t.crown?1:0],c[0]*4);c[0]++;
   if(d<this.shellRange){set.shell.instanceMatrix.array.set(m,c[1]*16);set.shell.instanceColor.array.set(FRAMES[t.frame].map(v=>v/.5),c[1]*3);c[1]++;}
  });
  // Upload only the instances in use.
  const used=(a,n,size)=>{if(!n)return;a.clearUpdateRanges();a.addUpdateRange(0,n*size);a.needsUpdate=true;};
  this.types.forEach((set,type)=>{const [n,f]=counts[type];
   for(const [mesh,c] of [[set.glass,n],[set.body,n],[set.roof,n],[set.shell,f]]){mesh.count=c;mesh.visible=c>0;used(mesh.instanceMatrix,c,16);}
   used(set.glass.geometry.attributes.aShape,n,4);used(set.glass.geometry.attributes.aLook,n,4);used(set.shell.instanceColor,f,3);});
 }
}
