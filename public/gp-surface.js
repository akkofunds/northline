import * as T from 'three';
import {GP_EDGE} from './gp-path.js';
import {noise,nightUniforms} from './night-materials.js';

// Both materials share a mipmapped, linear noise field with the expressway.
// The longitudinal UV is negative in the mountain passes. Keep the original
// arc length in metres so the surface stays fixed as the camera moves.
const pavement=`
 vec2 m=vec2((vMapUv.x-.5)*${(GP_EDGE*2).toFixed(2)},abs(vMapUv.y)*16.);
 float pass=1.-step(0.,vMapUv.y);
 float edge=abs(m.x);
 vec4 chips=texture2D(map,m*.46);
 vec4 tar=texture2D(map,m*vec2(.047,.018));
 vec4 streak=texture2D(map,m*vec2(.21,.004));
 float stone=(chips.r-.5)*.69+(tar.g-.5)*.25+(streak.r-.5)*.21;
 #ifdef DETAIL
  vec4 grit=texture2D(map,m*1.65);
  stone+=(grit.r-.5)*.48+(grit.b-.5)*.22;
 #endif
 float sealer=smoothstep(.6,.72,tar.g+.15*(chips.r-.5));
 float margin=smoothstep(6.6,${GP_EDGE.toFixed(2)},edge);
 float wear=.91+stone-.19*sealer-.19*margin;
 // Rubber follows the actual racing line used for the AO UV set.
 float band=abs((vAoMapUv.x-.5)*26.);
 float polish=(1.-smoothstep(.095,.58,abs(band-.92)+.14*(tar.g-.5)));
 float debris=smoothstep(4.3,7.1,edge)*smoothstep(.65,.86,chips.r);
 wear*=1.-polish*(.15+.14*streak.g)-.38*debris;
 float aggregate=smoothstep(.091,.87,chips.r+streak.b*.18);
 wear*=.84+.27*aggregate;
 vec3 pavement=vec3(.099,.106,.117)*wear;
 // Worn paint, drainage seams and the dappled shade of the canopy.
 float aa=clamp(fwidth(m.x)*.6,.004,.095);
 float line=1.-smoothstep(.092-aa,.092+aa,edge);
 float rim=1.-smoothstep(.093-aa,.093+aa,abs(edge-7.15));
 float paint=pass*(line+rim)*(.86+.22*(streak.r-.5)-.4*smoothstep(.66,.8,chips.b));
 float seam=1.-smoothstep(.018,.035+aa,abs(edge-3.56+.035*(tar.r-.5)));
 pavement*=1.-seam*.31;
 pavement=mix(pavement,mix(vec3(.77,.8,.79),vec3(.98,.43,.044),line),paint);
 float canopy=smoothstep(.3,.64,tar.a*.62+tar.b*.38+.12*(chips.g-.5));
 pavement*=1.-pass*(.31+.31*margin)*canopy;
 // Skylight under the cantilevered grandstand and pools of light
 // from the floodlights make the pit straight legible at night.
 float pit=1.-smoothstep(304.,339.,m.y);
 pit=max(pit,smoothstep(16011.,16058.,m.y));
 float awning=smoothstep(2.,9.,m.x+1.35*tar.r);
 pavement*=1.-pit*awning*.32;
 float pool=.5+.5*cos(.08056*m.y);
 float litEdge=(.19+.81*pool*pool)*smoothstep(1.,9.,edge);
 totalEmissiveRadiance+=pavement*circuitLights*(.16+.74*litEdge)*vec3(.83,.95,1.16);
 diffuseColor.rgb*=pavement;
`;
export function trackSurface(rubber){
 const surface=new T.MeshStandardMaterial({map:noise(),aoMap:rubber,vertexColors:true,side:T.DoubleSide,roughness:.82});
 surface.onBeforeCompile=shader=>{
  shader.uniforms.circuitLights=nightUniforms.lamps;
  shader.fragmentShader='uniform float circuitLights;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',pavement)
   .replace('#include <roughnessmap_fragment>',`
    float roughnessFactor=clamp(roughness+.16*(chips.b-.5)-.097*sealer+.06*margin-.081*paint-.125*polish,.45,.93);
   `);
 };
 return surface;
}

export function rockCut(){
 const rock=new T.MeshLambertMaterial({map:noise(),vertexColors:true,side:T.DoubleSide});
 rock.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 p=vMapUv;
   vec4 broad=texture2D(map,p*.27);
   vec4 face=texture2D(map,p*vec2(1.2,.65)+.055*broad.rg);
   float moss=smoothstep(.49,.67,broad.g*.8+face.r*.2);
   float layer=abs(fract(p.x*6.+broad.r*.38+broad.g*1.4+p.y*.5)-.5);
   vec3 rock=mix(vec3(.16,.158,.149),vec3(.064,.096,.037),moss);
   diffuseColor.rgb*=rock*(.44+.86*(face.b-.5)+.63*broad.r)*(.52+.48*smoothstep(0.,.094,layer));
  `);
 };
 return rock;
}
