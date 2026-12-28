import * as T from 'three';
import {weatherUniforms} from './weather.js';
import {assetURL} from './load-screen.js';
import {pavementDetail} from './asphalt.js';
import {TUNNEL_IN,TUNNEL_OUT} from './gp-path.js';
import {gpTurns,GP_EDGE,GP_LENGTH} from './gp-path.js';
import {noise,nightUniforms} from './night-materials.js';

// Both materials share a mipmapped, linear noise field with the expressway.
// The longitudinal UV is negative in the mountain passes. Keep the original
// arc length in metres so the surface stays fixed as the camera moves.
// Sample the entry, apex and exit of every corner once. Store the lateral
// path and pressure of two previous runs, then reconstruct individual tyres
// in the asphalt shader. No extra transparent mesh or z-fighting on the road.
function tyreRuns(){
 const count=4096,pixels=new Uint8Array(count*4);
 const length=GP_LENGTH;
 const smooth=T.MathUtils.smoothstep;
 for(const [i,turn] of gpTurns.entries()){
  const {entry,apex,exit,angle}=turn;
  const side=Math.sign(angle);
  const start=entry-78;
  const end=exit+42;
  const load=Math.min(1,Math.abs(angle)*.84);
  for(let j=Math.floor(count*start/length);j<count*end/length;j++){
   const at=(j+.5)*length/count;
   const t=smooth(at,start,apex);
   const r=smooth(at,apex,end);
   const brake=smooth(at,start,entry-18)*(1-smooth(at,entry-3,apex+8));
   const slide=smooth(at,entry-17,apex)*(1-smooth(at,apex+14,end));
   const offset=side*(-3.7+8.94*t-8.02*r);
   const err=1.7*Math.sin(i*2.74);
   const k=4*((j+count)%count);
   const w=load*(.49*brake+.59*slide);
   if(w*255<pixels[k+1])continue;
   pixels[k]=Math.round(128+offset*13);
   pixels[k+1]=Math.round(255*w);
   pixels[k+2]=Math.round(128+13*(offset*.75+err-1.32*side*Math.sin(t*3.14)));
   pixels[k+3]=Math.round(225*load*(.27*brake+slide*(i%3?.32:.78)));
  }
 }
 const data=new T.DataTexture(pixels,count,1);
 data.minFilter=data.magFilter=T.LinearFilter;data.needsUpdate=true;
 return data;
}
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
 #ifdef DETAIL
  vec4 paths=texture2D(tyreRunsMap,vec2(m.y/${GP_LENGTH.toFixed(3)},.5));
  vec2 delta=m.x-(paths.rb*255.-128.)/13.;
  vec2 slip=abs(abs(delta)-vec2(.861,.909)+.028*(chips.r-.5));
  float footprint=min(.35,fwidth(m.x)*.65);
  vec2 core=1.-smoothstep(vec2(.067),vec2(.15+footprint),slip);
  vec2 dust=1.-smoothstep(vec2(.13),vec2(.34+footprint),slip);
  vec2 track=(.16*dust+.74*core)*(.61+.74*streak.g+.51*(tar.b-.5));
  wear*=1.-clamp(dot(track,paths.ga),0.,.69)*(1.-smoothstep(.14,.38,footprint));
 #endif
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
 // The pass is cut with narrow drainage grooves. Integrate the pattern
 // across the pixel footprint so it disappears before the spacing aliases.
 float grooved=pass*smoothstep(.03,.14,abs(sin(m.y*.0017)));
 float channel=m.x*11.+.025*(streak.g-.5);
 float resolution=1.-smoothstep(.14,.52,fwidth(channel));
 float rib=grooved*resolution;
 float slot=1.-smoothstep(.045,.23,abs(fract(channel)-.5));
 float casting=1.-smoothstep(.025,.075+aa,abs(fract(m.y/5.2)-.5)*5.2);
 pavement*=mix(vec3(1.),vec3(1.29,1.26,1.15),grooved);
 pavement*=1.+rib*(.031-.27*slot)-grooved*casting*.29;
 // Faded edge hatching on approaches with heavy braking. Keep the
 // centre line and the entire driveable width of the racing surface.
 float skip=m.y+1.32*edge;
 float chevron=1.-smoothstep(.13-aa,.13+aa,abs(fract(skip/5.6)-.5)*5.6);
 float zone=smoothstep(.63,.84,sin(.022*m.y));
 float guides=chevron*smoothstep(5.21,5.34,edge)*(1.-smoothstep(7.,7.16,edge));
 paint+=pass*zone*guides*(.78-.39*smoothstep(.53,.72,chips.b))*(1.-smoothstep(.3,1.9,fwidth(skip)));
 paint=clamp(paint,0.,1.);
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
 const runs=tyreRuns();
 const surface=new T.MeshStandardMaterial({map:noise(),aoMap:rubber,vertexColors:true,side:T.DoubleSide,roughness:.82});
 surface.onBeforeCompile=shader=>{
  shader.uniforms.tyreRunsMap={value:runs};
  shader.uniforms.circuitLights=nightUniforms.lamps;
  pavementDetail(shader,'m');
  shader.fragmentShader='uniform sampler2D tyreRunsMap; uniform float circuitLights;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',pavement)
   .replace('#include <roughnessmap_fragment>',`
    float roughnessFactor=clamp(roughness+.16*(chips.b-.5)-.097*sealer+.06*margin-.081*paint-.125*polish,.45,.93);
   `);
 };
 return surface;
}

export async function rockCut(){
 const stone=await new T.TextureLoader().loadAsync(assetURL('./assets/alpine/gneiss.webp'));
 stone.wrapS=stone.wrapT=T.RepeatWrapping;stone.colorSpace=T.SRGBColorSpace;stone.anisotropy=4;
 const rock=new T.MeshLambertMaterial({map:noise(),vertexColors:true,side:T.DoubleSide});
 rock.onBeforeCompile=shader=>{
  shader.uniforms.stone={value:stone};
  shader.uniforms.snowAmount=weatherUniforms.snowAmount;
  shader.fragmentShader='uniform float snowAmount;uniform sampler2D stone;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 p=vMapUv;
   vec4 broad=texture2D(map,p*.27);
   vec4 face=texture2D(map,p*vec2(1.2,.65)+.055*broad.rg);
   float moss=smoothstep(.49,.67,broad.g*.8+face.r*.2);
   vec3 grain=texture2D(stone,p*vec2(1.82,.77)+.052*broad.gb).rgb;
   vec3 split=texture2D(stone,p*vec2(.63,.39)+face.rb*.036).rgb;
   float layer=smoothstep(.083,.36,split.r*.85+grain.r*.44);
   vec3 rock=mix(grain*vec3(.47,.61,.74),grain*vec3(.19,.48,.15),moss);
   float ledge=smoothstep(.43,.79,p.x+.26*face.g);
   diffuseColor.rgb*=rock*(.54+.63*(face.b-.5)+.51*broad.r)*(.45+.84*layer);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.58,.67,.74)*(.51+grain.r),
     snowAmount*ledge*smoothstep(.23,.69,face.r+.43*broad.b));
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
