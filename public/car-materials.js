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
export function lowCarMaterials(player){
 const cutouts=new Map(),sides=new Map(),cabin=[];
 player.traverse(mesh=>{
  if(!mesh.isMesh)return;
  let wheel=false;for(let o=mesh;o&&o!==player;o=o.parent)if(o.name==='BMW steering wheel')wheel=true;
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  for(const m of materials){
   if(m.transparent&&BLENDED.test(m.name)&&!cutouts.has(m))cutouts.set(m,{alphaTest:m.alphaTest,depthWrite:m.depthWrite});
   if(!wheel&&CABIN.test(m.name)&&!sides.has(m))sides.set(m,m.side);
  }
  if(wheel||materials.some(m=>CABIN.test(m.name)))cabin.push({mesh,renderOrder:mesh.renderOrder});
 });
 let wasLow=false,previous='';
 return (low,cockpit)=>{
  const key=low+':'+cockpit;if(key===previous)return;previous=key;
  if(low!==wasLow){wasLow=low;for(const [m,o] of cutouts){m.transparent=!low;m.alphaTest=low?(CABIN.test(m.name)?0:.35):o.alphaTest;m.depthWrite=low||o.depthWrite;m.needsUpdate=true;}}
  for(const c of cabin)c.mesh.renderOrder=low&&cockpit?-1:c.renderOrder;
  for(const [m,side] of sides){const want=low&&cockpit?THREE.FrontSide:side;if(m.side!==want){m.side=want;m.needsUpdate=true;}}
 };
}
