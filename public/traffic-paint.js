import * as THREE from './assets/three.module.js';
// Recolour only the orange/yellow body-paint islands in the supplied atlas.
// Retain the model's grille, lights, trim and texture detail in their own colours.
export function rallyRoadPaint(material){
 material.onBeforeCompile=shader=>{
  const map='float trafficPaintMask = 0.0;\n'+THREE.ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;', 'trafficPaintMask = step(0.3, sampledDiffuseColor.r) * (1.0 - step(0.04, sampledDiffuseColor.b)); sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, vec3(1.0), trafficPaintMask); diffuseColor *= sampledDiffuseColor;');
  const colour=THREE.ShaderChunk.color_fragment.replace('diffuseColor.rgb *= vColor;', 'diffuseColor.rgb *= mix(vec3(1.0), vColor, trafficPaintMask);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',map).replace('#include <color_fragment>',colour);
 };
 material.customProgramCacheKey=()=> 'rally-road-paint-v1';return material;
}
