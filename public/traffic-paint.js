import * as THREE from './assets/three.module.js';
import {patch} from './material-patch.js';
// Recolour only the orange/yellow body-paint islands in the supplied atlas.
// Retain the model's grille, lights, trim and texture detail in their own colours.
export function rallyRoadPaint(material){
 return patch(material,'rally-road-paint-v1',shader=>{
  const map='float trafficPaintMask = 0.0;\n'+THREE.ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;', 'trafficPaintMask = step(0.3, sampledDiffuseColor.r) * (1.0 - step(0.04, sampledDiffuseColor.b)); sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, vec3(1.0), trafficPaintMask); diffuseColor *= sampledDiffuseColor;');
  const colour=THREE.ShaderChunk.color_fragment.replace('diffuseColor.rgb *= vColor;', 'diffuseColor.rgb *= mix(vec3(1.0), vColor, trafficPaintMask);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',map).replace('#include <color_fragment>',colour);
 });
}
// The work truck's beige panels take the instance paint, keeping their
// shading (dirt, panel lines) by luminance; chrome, glass, tyres, the white
// lettering and the black trim keep their own colours.
export const pickupPaintTest=(r,g,b)=>r>.18&&r-b>.12&&r-g<.2&&g-b>.04;
export function pickupPaint(material){
 return patch(material,'pickup-paint-v1',shader=>{
  const map='float trafficPaintMask = 0.0;\n'+THREE.ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;', `{vec3 c=sampledDiffuseColor.rgb;trafficPaintMask=step(.18,c.r)*step(.12,c.r-c.b)*step(c.r-c.g,.2)*step(.04,c.g-c.b);
 float lum=dot(c,vec3(.2126,.7152,.0722));sampledDiffuseColor.rgb=mix(c,vec3(clamp(lum/.36,0.,1.6)),trafficPaintMask);}
 diffuseColor *= sampledDiffuseColor;`);
  const colour=THREE.ShaderChunk.color_fragment.replace('diffuseColor.rgb *= vColor;', 'diffuseColor.rgb *= mix(vec3(1.0), vColor, trafficPaintMask);');
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',map).replace('#include <color_fragment>',colour);
 });
}
