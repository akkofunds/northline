import * as THREE from './assets/three.module.js';

// The source export marks opaque interior/grille textures as alpha-blended.
// Draw these as cutouts before glass, so object sorting cannot cover windows.
export function fixBMWGlass(model){
 model.traverse(mesh=>{
  if(!mesh.isMesh)return;
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  for(const material of materials){
   if(/^(glasswindshiled|glass|red_glass)$/.test(material.name)){
    material.side=THREE.DoubleSide;
    material.transparent=true;
    material.depthWrite=false;
    material.depthTest=true;
    mesh.renderOrder=10;
    mesh.castShadow=false;
   }else if(material.transparent&&/_(InteriorA|EngineA|GrilleNoAlpha\d+A|BadgeA)_/.test(material.name)){
    material.transparent=false;
    material.alphaTest=.35;
    material.depthWrite=true;
   }
   if(/InteriorA/.test(material.name)){material.metalness=.05;material.roughness=.68;material.envMapIntensity=.35;}
   material.needsUpdate=true;
  }
 });
}

// Low preset only. The export blends the opaque cabin, engine, grille and badge
// textures, so from the driver's seat every layer of the dashboard, seats and
// door cards was shaded and blended over the body shell behind it. On Low the
// cabin is solid and the grilles and badges are cutouts (they have real
// holes); in the cockpit the cabin draws first, so everything behind the
// dashboard is skipped, and skips its back faces. Other presets keep the
// original materials. Returns (low, cockpit) => void.
const BLENDED=/(InteriorA|EngineA|GrilleNoAlpha\d+A|BadgeA)_/,CABIN=/InteriorA_/;
// Low draws no shadow maps, so the sun lit the cabin as if it had no roof and
// the dashboard, pillars and headliner turned a flat brown. On Low, surfaces
// of the cabin materials inside the roofline keep only a little direct sun,
// about what the roof's shadow leaves on Balanced. Door mirrors, the bonnet
// and everything else outside the box are unchanged. The box is in car space.
const SHADED=/InteriorA_|Coloured_|Carbon1_|GrilleNoAlpha|BadgeA_|^(phong2|dark)$/;
export const CABIN_BOX={center:[0,.76,.42],half:[.82,.6,1.42],sun:.12};
const carInverse={value:new THREE.Matrix4()};
function shadeCabin(shader){
 const [cx,cy,cz]=CABIN_BOX.center,[hx,hy,hz]=CABIN_BOX.half,f=v=>v.toFixed(3);
 shader.uniforms.carInverse=carInverse;
 shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nuniform mat4 carInverse;\nvarying vec3 vCabin;').replace('#include <project_vertex>','#include <project_vertex>\nvCabin=(carInverse*modelMatrix*vec4(transformed,1.0)).xyz;');
 shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vCabin;').replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
 {vec3 edge=abs(vCabin-vec3(${f(cx)},${f(cy)},${f(cz)}))-vec3(${f(hx)},${f(hy)},${f(hz)});
  float shade=mix(1.0,${f(CABIN_BOX.sun)},1.0-smoothstep(0.0,0.06,max(max(edge.x,edge.y),edge.z)));
  reflectedLight.directDiffuse*=shade;reflectedLight.directSpecular*=shade;}`);
}
const shadeKey=()=>'low-cabin-shade-v1';
export function lowCarMaterials(player){
 const cutouts=new Map(),sides=new Map(),cabin=[],shaded=new Set();
 player.traverse(mesh=>{
  if(!mesh.isMesh)return;
  let wheel=false;for(let o=mesh;o&&o!==player;o=o.parent)if(o.name==='BMW steering wheel')wheel=true;
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  for(const m of materials){
   if(m.transparent&&BLENDED.test(m.name)&&!cutouts.has(m))cutouts.set(m,{alphaTest:m.alphaTest,depthWrite:m.depthWrite});
   if(!wheel&&CABIN.test(m.name)&&!sides.has(m))sides.set(m,m.side);
   if(SHADED.test(m.name))shaded.add(m);
  }
  if(wheel||materials.some(m=>CABIN.test(m.name)))cabin.push({mesh,renderOrder:mesh.renderOrder});
 });
 let wasLow=false,previous='';
 return (low,cockpit)=>{
  // The car moves every frame, so its inverse is refreshed before the shader reads it.
  if(low){player.updateWorldMatrix(true,false);carInverse.value.copy(player.matrixWorld).invert();}
  const key=low+':'+cockpit;if(key===previous)return;previous=key;
  if(low!==wasLow){wasLow=low;for(const [m,o] of cutouts){m.transparent=!low;m.alphaTest=low?(CABIN.test(m.name)?0:.35):o.alphaTest;m.depthWrite=low||o.depthWrite;m.needsUpdate=true;}
   for(const m of shaded){if(low){m.onBeforeCompile=shadeCabin;m.customProgramCacheKey=shadeKey;}else{delete m.onBeforeCompile;delete m.customProgramCacheKey;}m.needsUpdate=true;}}
  for(const c of cabin)c.mesh.renderOrder=low&&cockpit?-1:c.renderOrder;
  for(const [m,side] of sides){const want=low&&cockpit?THREE.FrontSide:side;if(m.side!==want){m.side=want;m.needsUpdate=true;}}
 };
}
