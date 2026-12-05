import * as THREE from 'three';
import {roadPoint,LOOP_RADIUS,wrapDistance} from './route.js';
import {SECTION,SECTIONS,tunnelDepth,treePlacements,smooth} from './freeway-layout.js';
import {sectionBuilder,buildFarRing,buildLandmarks,lightPoints} from './freeway-geometry.js';
import {createSceneryAtlas} from './scenery-atlas.js';
import {sceneryMaterial,createDetailTexture,haloMaterial} from './scenery-materials.js';
import {alpineLandscape} from './alpine-terrain.js';
import {importedScenery} from './imported-scenery.js';

// Northline freeway scenery. Detailed 180 m sections are built around the
// player within a small per-frame time budget; a light full-loop ring fills
// everything else, so nothing pops in or leaves holes while sections stream.
export function urbanHighway(scene,asphalt,renderer=null){
 const root=new THREE.Group();root.name='northline-scenery';scene.add(root);
 const atlas=createSceneryAtlas(4),detail=createDetailTexture(4);
 const collapse={nearLo:{value:0},nearCount:{value:0}};
 const atlasMat=sceneryMaterial(atlas,{name:'atlas'}),groundMat=sceneryMaterial(detail,{name:'ground'});
 const farMats=[sceneryMaterial(atlas,{collapse,name:'atlas'}),sceneryMaterial(detail,{collapse,name:'ground'})];
 const landscape=alpineLandscape(root,groundMat);
 const models=importedScenery(root,{renderer});
 const halos=new THREE.Points(new THREE.BufferGeometry(),haloMaterial());halos.frustumCulled=false;halos.renderOrder=20;root.add(halos);
 let far=null,landmarks=[];
 let ahead=2,behind=1,budget=2,shadows=false;
 const sections=new Map();let job=null,want=[],seen=-1;
 const lights={sun:null,hemi:null},light=new THREE.Color(),sunPart=new THREE.Color();let sky=null;
 scene.traverse(o=>{if(o.isDirectionalLight&&!lights.sun)lights.sun=o;if(o.isHemisphereLight&&!lights.hemi)lights.hemi=o;});

 function buildWorld(){
  if(far){root.remove(far);far.geometry.dispose();}
  far=new THREE.Mesh(buildFarRing(),farMats);far.name='far-ring';far.frustumCulled=false;far.receiveShadow=true;root.add(far);
  for(const l of landmarks){root.remove(l);l.geometry.dispose();}
  landmarks=buildLandmarks().map(l=>{const mesh=new THREE.Mesh(l.geometry,[atlasMat,groundMat]);mesh.name=l.name;mesh.castShadow=shadows;mesh.receiveShadow=true;root.add(mesh);return mesh;});
  const pts=lightPoints(),pos=new Float32Array(pts.length*3),size=new Float32Array(pts.length);pts.forEach((p,i)=>{pos.set([p.X,p.Y,p.Z],i*3);size[i]=p.size*2.4;});
  halos.geometry.dispose();halos.geometry=new THREE.BufferGeometry();halos.geometry.setAttribute('position',new THREE.BufferAttribute(pos,3));halos.geometry.setAttribute('size',new THREE.BufferAttribute(size,1));
  models.setPlacements(treePlacements());
 }
 function dropSection(index){const e=sections.get(index);if(!e)return;root.remove(e.mesh);e.mesh.geometry.dispose();sections.delete(index);}
 function addSection(result){
  const mesh=new THREE.Mesh(result.geometry,[atlasMat,groundMat]);mesh.name='section-'+result.index;mesh.castShadow=shadows;mesh.receiveShadow=true;mesh.visible=false;root.add(mesh);sections.set(result.index,{mesh});
 }
 const wrapIndex=i=>((i%SECTIONS)+SECTIONS)%SECTIONS;
 function plan(current){want=[current];for(let k=1;k<=Math.max(ahead,behind);k++){if(k<=ahead)want.push(wrapIndex(current+k));if(k<=behind)want.push(wrapIndex(current-k));}}
 function work(ms){
  const t0=performance.now();
  do{
   if(job&&!want.includes(job.index))job=null;
   if(!job){const next=want.find(i=>!sections.has(i));if(next===undefined)return;job={index:next,it:sectionBuilder(next)};}
   const r=job.it.next();if(r.done){addSection(r.value);job=null;}
  }while(performance.now()-t0<ms);
 }
 function buildNow(index){if(sections.has(index))return;const it=sectionBuilder(index);let r;do r=it.next();while(!r.done);addSection(r.value);if(job?.index===index)job=null;}
 function showWindow(current){
  let lo=current,count=0;
  if(sections.has(current)){count=1;for(let k=1;k<=ahead&&sections.has(wrapIndex(current+k));k++)count++;for(let k=1;k<=behind&&sections.has(wrapIndex(current-k));k++){lo=wrapIndex(lo-1);count++;}}
  for(const [i,e] of sections)e.mesh.visible=count>0&&wrapIndex(i-lo)<count;
  collapse.nearLo.value=lo;collapse.nearCount.value=count;
  // keep what is wanted plus a few recently passed sections
  if(sections.size>want.length+3)for(const i of [...sections.keys()])if(!want.includes(i)&&sections.size>want.length+3)dropSection(i);
 }
 function updateLights(distance){
  const {sun,hemi}=lights;if(!sun||!hemi)return;
  sun.userData.base??=sun.intensity;hemi.userData.base??=hemi.intensity;
  const inside=smooth(-30,70,tunnelDepth(distance));
  sun.intensity=sun.userData.base*(1-inside);hemi.intensity=hemi.userData.base*(1-.72*inside);
  // impostor light ~ irradiance on an upright tree relative to the bake lighting
  light.copy(hemi.color).multiplyScalar(hemi.intensity*.82).add(sunPart.copy(sun.color).multiplyScalar(sun.intensity*.42)).multiplyScalar(1/3.4);
  const u=landscape.water.material.uniforms,atm=scene.userData.atmosphere;u.light.value=1-.6*inside;
  if(atm&&atm!==sky){sky=atm;u.sunDir.value.copy(atm.sunDir);u.sunColor.value.copy(atm.sunColor);u.skyLow.value.copy(atm.horizon).lerp(atm.warm,.3);u.skyHigh.value.copy(atm.upper);}
 }
 buildWorld();
 return {
  root,models,landscape,
  quality(p){
   const chunks=p.chunks||3;ahead=Math.max(1,chunks-1);behind=chunks>=9?2:1;budget=p.shadows?3.5:2;shadows=!!p.shadows;seen=-1;
   for(const e of sections.values())e.mesh.castShadow=shadows;for(const l of landmarks)l.castShadow=shadows;
   const aniso=p.shadows?(p.mirror?8:6):4;if(atlas.anisotropy!==aniso){atlas.anisotropy=detail.anisotropy=aniso;atlas.needsUpdate=detail.needsUpdate=true;}
   if(scene.fog)scene.fog.density=p.shadows?.00021:.00025;
   models.quality(p);
  },
  reset(){job=null;for(const i of [...sections.keys()])dropSection(i);landscape.rebuild();buildWorld();seen=-1;},
  update(distance){
   const d=wrapDistance(distance),current=Math.floor(d/SECTION)%SECTIONS;
   if(current!==seen){plan(current);seen=current;}
   buildNow(current);work(budget);showWindow(current);
   const p=roadPoint(d),a=d/LOOP_RADIUS;root.rotation.y=a;root.position.set(-p.x*Math.cos(a)-p.z*Math.sin(a),0,p.x*Math.sin(a)-p.z*Math.cos(a));
   updateLights(d);
   landscape.update(performance.now()/1000);
   const u=halos.material.uniforms;u.scale.value=innerHeight*(renderer?renderer.getPixelRatio():1)*.9;if(scene.fog)u.density.value=scene.fog.density;
   models.update(d,light);
  }
 };
}
