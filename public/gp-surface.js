import * as T from 'three';
import {assetURL} from './load-screen.js';
import {pavementDetail} from './asphalt.js';
import {TUNNEL_IN,TUNNEL_OUT} from './gp-path.js';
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
 // Twin brake deposits converge before the apex. Each skid has
 // a tight centre, feathered rubber and ragged edges in the aggregate.
 float marks=smoothstep(.024,.27,abs(band-1.04+.15*(tar.b-.5)));
 float brakingZone=smoothstep(.42,.68,streak.a*.62+tar.a*.38);
 wear*=1.-(1.-marks)*(.1+.37*brakingZone);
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
 float bore=smoothstep(${TUNNEL_IN-6}.,${TUNNEL_IN+19}.,m.y)*(1.-smoothstep(${TUNNEL_OUT-19}.,${TUNNEL_OUT+6}.,m.y));
 float spot=pow(.5+.5*cos(.35*m.y),2.);
 float scatter=exp(-.092*pow(abs(edge-6.3),2.));
 vec3 sodium=vec3(1.28,.86,.50)*(.12+.37*spot)+vec3(.34,.48,.65)*.34;
 totalEmissiveRadiance+=bore*pavement*sodium*(.44+1.03*scatter);
 diffuseColor.rgb*=pavement*(1.-bore*.67);
`;
export function trackSurface(rubber){
 const surface=new T.MeshStandardMaterial({map:noise(),aoMap:rubber,vertexColors:true,side:T.DoubleSide,roughness:.82});
 surface.onBeforeCompile=shader=>{
  shader.uniforms.circuitLights=nightUniforms.lamps;
  pavementDetail(shader,'m');
  shader.fragmentShader='uniform float circuitLights;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',pavement)
   .replace('#include <roughnessmap_fragment>',`
    float roughnessFactor=clamp(roughness+.16*(chips.b-.5)-.097*sealer+.06*margin-.081*paint-.125*polish,.45,.93);
   `);
 };
 return surface;
}

export async function rockCut(){
 const stone=await new T.TextureLoader().loadAsync(assetURL('./assets/alpine/gneiss.webp'));
 stone.wrapS=stone.wrapT=T.RepeatWrapping;stone.colorSpace=T.SRGBColorSpace;
 const rock=new T.MeshLambertMaterial({map:noise(),vertexColors:true,side:T.DoubleSide});
 rock.onBeforeCompile=shader=>{
  shader.uniforms.stone={value:stone};
  shader.fragmentShader='uniform sampler2D stone;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 p=vMapUv;
   vec4 broad=texture2D(map,p*.27);
   vec4 face=texture2D(map,p*vec2(1.2,.65)+.055*broad.rg);
   float moss=smoothstep(.49,.67,broad.g*.8+face.r*.2);
   vec3 grain=texture2D(stone,p*vec2(1.82,.77)+.052*broad.gb).rgb;
   vec3 split=texture2D(stone,p*vec2(.63,.39)+face.rb*.036).rgb;
   float layer=smoothstep(.083,.36,split.r*.85+grain.r*.44);
   vec3 rock=mix(grain*vec3(.58,.63,.68),grain*vec3(.25,.43,.11),moss);
   diffuseColor.rgb*=rock*(.44+.86*(face.b-.5)+.63*broad.r)*(.38+.94*layer);
  `);
 };
 return rock;
}

// Continuous wall panels and warm lamp pools in the covered straight.
// UV.x measures metres across the section, UV.y is the track station.
export function tunnelLining(){
 const material=new T.MeshBasicMaterial({map:noise(),side:T.DoubleSide,vertexColors:true});
 material.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 p=vMapUv;
   vec4 stains=texture2D(map,p*.034);
   vec4 grit=texture2D(map,p*.62);
   float roof=step(10.,p.x);
   float crossSection=mix(p.x,abs(p.x-23.),roof);
   float mainLamp=.44+.56*pow(.5+.5*cos(.35*p.y),2.);
   float light=mix(smoothstep(1.,7.,p.x),exp(-.55*abs(crossSection-8.2)),roof);
   float streak=exp(-3.2*abs(crossSection-8.2))*roof;
   vec2 joint=abs(fract(p*vec2(1.86,.67))-.5);
   float grout=smoothstep(.473,.5,max(joint.x,joint.y));
   float dirt=.77+.28*stains.a+.21*(grit.r-.5)-.14*grout;
   float lower=mix(.36,1.,smoothstep(.1,2.9,p.x));
   vec3 cool=vec3(.15,.24,.38)*(.76+.35*stains.b);
   vec3 warm=vec3(1.62,.75,.28)*(.15+2.24*light)*mainLamp;
   float porcelain=1.-smoothstep(4.38,4.65,p.x);
   float tile=abs(fract(p.x*3.)-.5);
   float tileJoint=abs(fract(p.y*1.48)-.5);
   float finish=1.-.33*smoothstep(.432,.498,max(tile,tileJoint));
   vec3 glaze=vec3(.068,.125,.18)*pow(.5+.5*cos(p.y*.698),2.);
   diffuseColor.rgb*=dirt*lower*(cool+warm)*mix(1.,finish,porcelain);
   diffuseColor.rgb+=glaze*porcelain+vec3(.82,.43,.17)*exp(-1.19*abs(p.x-1.82));
   diffuseColor.rgb+=streak*vec3(.86,.57,.33);
  `);
 };
 return material;
}
