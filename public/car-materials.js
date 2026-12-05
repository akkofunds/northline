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
