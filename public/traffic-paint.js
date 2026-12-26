import * as THREE from './assets/three.module.js';
import {patch} from './material-patch.js';
// The hatch has a checkerboard stripe across both door panels and the
// roof. Mask just the stripe within the body UV islands. The offsets below
// are in the original 2048 px atlas, independent of the decoded resolution.
// Each row gives the vertical range, starting x, slope and half-width.
const stripes=[[692,1080,447,.026,28],[1191,1446,598,.74,34],[1609,1854,601,.73,34]];
export function rallyBodyUV(u,v){
 const x=u*2048,y=v*2048;
 for(let i=0;i<stripes.length;i++){
  const [a,b,c,d,w]=stripes[i];
  if(y>=a&&y<=b&&Math.abs(x-c-d*(y-a))<=w)return true;
 }
 return false;
}
const stripeMask=stripes.map(([a,b,c,d,w])=>
 'step('+a+'.,panel.y)*step(panel.y,'+b+'.)*step(abs(panel.x-'+c+'.-'+d+'*(panel.y-'+a+'.)),'+w+'.)'
).join('+');
// Retain the model's grille, lights, trim and texture detail in their own colours.
export function rallyRoadPaint(material){
 return patch(material,'rally-road-paint-v2',shader=>{
  const map='float trafficPaintMask = 0.0;\n'+THREE.ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;', 'trafficPaintMask = step(0.3, sampledDiffuseColor.r) * (1.0 - step(0.04, sampledDiffuseColor.b)); vec2 panel=fract(vMapUv)*2048.; trafficPaintMask=max(trafficPaintMask,'+stripeMask+'); sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, vec3(1.0), trafficPaintMask); diffuseColor *= sampledDiffuseColor;');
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
