import * as THREE from './assets/three.module.js';
import {EDGE,RAMP_EDGE,LANE_WIDTH,MODE,LAMP_SPACING,DASH_PERIOD,LOT,LOT_SHIFT,LOT_LAYOUT,AUX} from './track.js';
export {MODE};
import {pavementDetail,roadsideLight} from './asphalt.js';
import {patch} from './material-patch.js';

// Street lighting along the expressways. Lamps hang from poles on the
// left-hand parapet (the median on the Bayshore) with their heads over the
// fast lane, every LAMP_SPACING of shading distance (a whole number round
// each circuit, so the pattern closes up). On a ramp the pole is on its
// left parapet and the head over its lane (rampX). Tunnels and the covered
// deck have ceiling strips; the parking area's lot has a row of tall lamps
// along its far side (parkRow, in shading x).
export const LAMPS=Object.freeze({
 spacing:LAMP_SPACING,x:-4.4,rampX:-1,height:10.4,pole:EDGE.left-.35,rampPole:RAMP_EDGE.left-.35,
 ceilingSpacing:6,ceilingHeight:5.35,
 parkSpacing:30,parkRow:RAMP_EDGE.right+LOT.width-2.4+LOT_SHIFT,parkHeight:13.5
});
// Lane-line dash period (3 m line, 9 m gap).
export const DASH=DASH_PERIOD;
// Road surface modes go in aRoad.w; on open and covered road the extra
// lane's width (0 to AUX) rides along as a fraction, aux/16.
export const AUX_CODE=16;

let noiseTexture=null;
// Tiling value noise (several octaves) in the four channels: fine grain,
// patches, wheel polish and stains for the asphalt and concrete.
export function noise(){
 if(noiseTexture||typeof document==='undefined')return noiseTexture;
 const size=256,c=document.createElement('canvas');c.width=c.height=size;const ctx=c.getContext('2d'),img=ctx.createImageData(size,size);
 let seed=9127;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const octave=g=>{const v=new Float32Array(g*g);for(let i=0;i<v.length;i++)v[i]=rnd();return (x,y)=>{const fx=x/size*g,fy=y/size*g,ix=Math.floor(fx),iy=Math.floor(fy),tx=fx-ix,ty=fy-iy,sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty),at=(a,b)=>v[((b%g+g)%g)*g+((a%g+g)%g)];const a=at(ix,iy),b=at(ix+1,iy),cc=at(ix,iy+1),d=at(ix+1,iy+1);return a+(b-a)*sx+(cc-a)*sy+(a-b-cc+d)*sx*sy;};};
 const o=[octave(64),octave(128),octave(8),octave(16),octave(32),octave(4)];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4;
  img.data[i]=Math.round((o[0](x,y)*.5+o[1](x,y)*.5)*255);
  img.data[i+1]=Math.round((o[2](x,y)*.6+o[3](x,y)*.4)*255);
  img.data[i+2]=Math.round((o[4](x,y)*.5+o[1](x,y)*.5)*255);
  img.data[i+3]=Math.round((o[5](x,y)*.7+o[2](x,y)*.3)*255);}
 ctx.putImageData(img,0,0);noiseTexture=new THREE.CanvasTexture(c);noiseTexture.wrapS=noiseTexture.wrapT=THREE.RepeatWrapping;noiseTexture.colorSpace=THREE.NoColorSpace;noiseTexture.anisotropy=8;
 return noiseTexture;
}

// Shared uniforms. Lamp strengths follow the daylight (street lamps switch on
// around sunset); windowGlow scales lit windows (dim against daylight);
// officeLights and homeLights are the shares of windows lit at this hour in
// Chicago; skyAmbient is the daylight that reaches into rooms.
export const LAMP_POWER=Object.freeze({lamp:260,park:420,uplight:.05});
export const nightUniforms={
 lampColor:{value:new THREE.Color(.82,.9,1)},lampPower:{value:LAMP_POWER.lamp},
 ceilingColor:{value:new THREE.Color(1,.39,.12)},ceilingPower:{value:57},ceilingFill:{value:.74},
 parkColor:{value:new THREE.Color(1,.72,.42)},parkPower:{value:LAMP_POWER.park},
 uplight:{value:new THREE.Color(1,.55,.26)},uplightPower:{value:LAMP_POWER.uplight},
 wetness:{value:0},noiseMap:{value:null},time:{value:0},quality:{value:2},
 lamps:{value:1},windowGlow:{value:1},officeLights:{value:.3},homeLights:{value:.55},skyAmbient:{value:new THREE.Color(0,0,0)}
};

const LIT_VERTEX=`
attribute vec4 aRoad;attribute vec3 aFwd;attribute vec3 aRight;
varying vec4 vRoad;varying vec3 vFwd;varying vec3 vRight;varying vec3 vWorld;`;
const LIT_FRAGMENT_HEAD=`
varying vec4 vRoad;varying vec3 vFwd;varying vec3 vRight;varying vec3 vWorld;
uniform vec3 lampColor;uniform float lampPower;uniform vec3 ceilingColor;uniform float ceilingPower;uniform float ceilingFill;
uniform vec3 parkColor;uniform float parkPower;uniform float wetness;uniform sampler2D noiseMap;uniform float time;uniform float quality;`;
// After three.js has declared PhysicalMaterial and the BRDFs.
const LIT_FRAGMENT_PARS=`
// One point lamp at road-frame offset (dx right, dh up, ds back) from this
// fragment: physically based diffuse and specular, with a shield so no
// light goes above the lamp head.
void roadLamp(vec3 dx,vec3 color,float power,inout ReflectedLight reflectedLight,const in PhysicalMaterial material,vec3 normal,vec3 geometryPosition,vec3 geometryViewDir){
 vec3 up=normalize(cross(vRight,vFwd));
 vec3 lampWorld=vWorld+vRight*dx.x+up*dx.y-vFwd*dx.z;
 vec3 toL=(viewMatrix*vec4(lampWorld,1.)).xyz-geometryPosition;float d2=dot(toL,toL);vec3 l=toL*inversesqrt(d2);
 float ndl=saturate(dot(normal,l));if(ndl<=0.)return;
 float shield=smoothstep(.05,.45,dx.y*inversesqrt(d2));
 vec3 irradiance=color*power*shield*ndl/(d2+4.);
 reflectedLight.directDiffuse+=irradiance*BRDF_Lambert(material.diffuseColor);
 reflectedLight.directSpecular+=irradiance*BRDF_GGX(l,geometryViewDir,normal,material);
}
// The nearest three lamps along the road; on Low the two either side (all
// but the same light, one GGX highlight a pixel less on every lit surface).
// Nothing while the lamps are off. LAMP_PICK picks the first lamp's index.
#define LAMP_PICK (quality<.5?0.:.5)
void streetLighting(inout ReflectedLight reflectedLight,const in PhysicalMaterial material,vec3 normal,vec3 geometryPosition,vec3 geometryViewDir){
 float mode=vRoad.w;if(mode<.5)return;
 float x=vRoad.x,s=vRoad.y,up=vRoad.z;
 if(mode<1.5||mode>3.5){
  if(lampPower<=0.)return;
  float lampX=mode>3.5?${LAMPS.rampX.toFixed(3)}:${LAMPS.x.toFixed(3)};
  float n=floor(s/${LAMPS.spacing.toFixed(6)}+LAMP_PICK);
  for(int i=-1;i<=1;i++){if(i<0&&quality<.5)continue;float ds=s-(n+float(i))*${LAMPS.spacing.toFixed(6)};roadLamp(vec3(lampX-x,${LAMPS.height.toFixed(3)}-up,ds),lampColor,lampPower,reflectedLight,material,normal,geometryPosition,geometryViewDir);}
 }else if(mode<2.5){
  float n=floor(s/${LAMPS.ceilingSpacing.toFixed(3)}+LAMP_PICK);
  for(int i=-1;i<=1;i++){if(i<0&&quality<.5)continue;float ds=s-(n+float(i))*${LAMPS.ceilingSpacing.toFixed(3)};roadLamp(vec3(.8-x,${LAMPS.ceilingHeight.toFixed(3)}-up,ds),ceilingColor,ceilingPower,reflectedLight,material,normal,geometryPosition,geometryViewDir);}
  // Many strips down the tube: an even fill on top of the nearest three.
  reflectedLight.directDiffuse+=ceilingColor*ceilingFill*BRDF_Lambert(material.diffuseColor)*(.6+.4*saturate(dot(normal,normalize((viewMatrix*vec4(cross(vRight,vFwd),0.)).xyz))));
 }else{
  if(parkPower<=0.&&lampPower<=0.)return;
  float n=floor(s/${LAMPS.parkSpacing.toFixed(3)}+LAMP_PICK);
  if(parkPower>0.)for(int i=-1;i<=1;i++){if(i<0&&quality<.5)continue;float ds=s-(n+float(i))*${LAMPS.parkSpacing.toFixed(3)};roadLamp(vec3(${LAMPS.parkRow.toFixed(2)}-x,${LAMPS.parkHeight.toFixed(3)}-up,ds),parkColor,parkPower,reflectedLight,material,normal,geometryPosition,geometryViewDir);}
  // The ramp's lamps light the near side of the lot.
  float n2=floor(s/${LAMPS.spacing.toFixed(6)}+LAMP_PICK);
  if(lampPower>0.)for(int i=-1;i<=1;i++){if(i<0&&quality<.5)continue;float ds=s-(n2+float(i))*${LAMPS.spacing.toFixed(6)};roadLamp(vec3(${(LAMPS.rampX+LOT_SHIFT).toFixed(3)}-x,${LAMPS.height.toFixed(3)}-up,ds),lampColor,lampPower,reflectedLight,material,normal,geometryPosition,geometryViewDir);}
 }
}`;

// Adds street lighting to a standard material whose geometry carries road
// coordinates (aRoad: lateral x, distance s, height above deck, mode) and the
// deck's forward and right directions. extraFragment runs before lighting
// (it may change diffuseColor, roughness and the normal).
export function streetLit(material,{key,extraPars='',extraFragment='',extraUniforms={}}={}){
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,nightUniforms,extraUniforms);
  if(key==='asphalt')pavementDetail(shader,'vRoad.xy');
  shader.vertexShader=LIT_VERTEX+'\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vRoad=aRoad;vFwd=aFwd;vRight=aRight;vWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader=LIT_FRAGMENT_HEAD+'\n'+extraPars+'\n'+shader.fragmentShader
   .replace('#include <lights_physical_pars_fragment>','#include <lights_physical_pars_fragment>\n'+LIT_FRAGMENT_PARS)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n'+extraFragment)
   .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n streetLighting(reflectedLight,material,normal,geometryPosition,geometryViewDir);');
 };
 material.customProgramCacheKey=()=>'street-lit-'+key;
 return material;
}

// Vehicles: the lamps light cars, pickups and semis as they pass under them.
// Instanced traffic carries its road position per instance (aInstRoad:
// lateral x, distance s, height above the deck and mode, at the instance's
// own origin) and its heading (aInstFwd); a single car (the player's) takes
// the same from the carLighting uniforms. Each fragment finds its own road
// coordinates from its offset to that origin.
export const carLighting={carRoad:{value:new THREE.Vector4(0,0,0,MODE.open)},carFwd:{value:new THREE.Vector3(0,0,-1)},carOrigin:{value:new THREE.Vector3()},
 // The cockpit view (the player's car only): the cabin's opaque surfaces,
 // inside a box in the car's own frame (cabinInverse: world to car), take
 // a little extra diffuse light and attenuate reflections under the roof
 // to the cabin; everything else, the glass and other views are unchanged.
 cabinInverse:{value:new THREE.Matrix4()},cabinCenter:{value:new THREE.Vector3()},cabinHalf:{value:new THREE.Vector3()},cabinFill:{value:0},cabinGlow:{value:new THREE.Color(0)}};
const VEHICLE_VERTEX_HEAD=`
#ifdef USE_INSTANCING
attribute vec4 aInstRoad;attribute vec3 aInstFwd;
#else
uniform vec4 carRoad;uniform vec3 carFwd;uniform vec3 carOrigin;uniform mat4 cabinInverse;
#endif
varying vec4 vRoad;varying vec3 vFwd;varying vec3 vRight;varying vec3 vWorld;varying vec3 vCarLocal;`;
const VEHICLE_VERTEX=`{
#ifdef USE_INSTANCING
 vec4 road=aInstRoad;vec3 fw=aInstFwd;vec4 wp=modelMatrix*instanceMatrix*vec4(transformed,1.);vec3 origin=(modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
 vCarLocal=vec3(1e4);
#else
 vec4 road=carRoad;vec3 fw=carFwd;vec4 wp=modelMatrix*vec4(transformed,1.);vec3 origin=carOrigin;
 vCarLocal=(cabinInverse*wp).xyz;
#endif
 fw=normalize(vec3(fw.x,0.,fw.z)+vec3(0.,0.,1e-6));vec3 rt=normalize(cross(fw,vec3(0.,1.,0.)));vec3 d=wp.xyz-origin;
 vRoad=vec4(road.x+dot(d,rt),road.y+dot(d,fw),road.z+d.y,road.w);vFwd=fw;vRight=rt;vWorld=wp.xyz;
}`;
// The sun's glint off paint, chrome and glass, capped a little over white.
// Uncapped, the reflection of the sun (and of its disc in the sky map) came
// out at tens to hundreds of times white, and the bloom spread each glint
// into a haze over the whole side of the car.
export const GLINT_CAP=1.6;
// At night nothing on a car's body (paint, chrome, glass) may come out
// brighter than NIGHT_CAP: the lamps' reflections stay highlights. Over the
// bloom threshold (1.05) a lamp's glint on glossy paint bloomed into a
// white ball on a real GPU, so a parked car looked as if it had lamps on its
// corners. The car's own lamps are separate (emissive) and keep their glow.
export const NIGHT_CAP=.92,DAY_CAP=1.9;
const NIGHT_CAP_FRAGMENT=`
 {vec3 lit=outgoingLight-totalEmissiveRadiance;float peak=max(lit.r,max(lit.g,lit.b)),cap=mix(${DAY_CAP.toFixed(2)},${NIGHT_CAP.toFixed(2)},clamp(lamps,0.,1.));
  if(peak>cap)lit*=cap/peak;outgoingLight=lit+totalEmissiveRadiance;}`;
const CABIN_FRAGMENT_HEAD='uniform mat4 cabinInverse;uniform vec3 cabinCenter;uniform vec3 cabinHalf;uniform float cabinFill;uniform vec3 cabinGlow;varying vec3 vCarLocal;uniform float lamps;';
// The darker a surface, the more it is lifted: dark trim up to (1 + fill)
// times, bright trim and sunlit patches hardly at all, so nothing washes out.
const CABIN_FRAGMENT=`
 #ifdef OPAQUE
 if(cabinFill>0.){vec3 edge=abs(vCarLocal-cabinCenter)-cabinHalf;float inCabin=1.-smoothstep(0.,.04,max(max(edge.x,edge.y),edge.z));
  if(inCabin>0.){
   vec3 total=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse+reflectedLight.directSpecular+reflectedLight.indirectSpecular;
   float lift=1.+cabinFill*inCabin/(1.+10.*dot(total,vec3(.2126,.7152,.0722)));
   // Reduce the sky contribution under the roof. Model light from
   // the windscreen and side glass, preserving glints and instrument LEDs.
   vec3 seat=(vCarLocal-cabinCenter)/max(cabinHalf,vec3(.01));
   float window=max(smoothstep(.55,.97,abs(seat.x)),smoothstep(.29,.88,-seat.z));
   float high=smoothstep(-.37,.65,seat.y);
   float aperture=.31+.36*window+.24*high;
   float occlusion=mix(1.,aperture,inCabin);
   float fresnel=pow(1.-clamp(dot(normal,geometryViewDir),0.,1.),3.);
   reflectedLight.directDiffuse*=lift*occlusion;
   reflectedLight.indirectDiffuse*=lift*mix(occlusion,1.,.08);
   reflectedLight.directSpecular*=mix(occlusion,1.,.32+fresnel*.37);
   reflectedLight.indirectSpecular*=mix(occlusion,1.,.12+fresnel*.53);
   // Cool skylight grazing the top of the wheel and dashboard. Work in
   // car coordinates so looking around leaves the highlights in place.
   vec3 n=mat3(cabinInverse)*inverseTransformDirection(normal,viewMatrix);
   float skySide=max(0.,dot(n,vec3(-.53,.83,-.17)));
   float edgeLight=0.;
   #if NUM_DIR_LIGHTS > 0
    vec3 sunlight=mat3(cabinInverse)*inverseTransformDirection(directionalLights[0].direction,viewMatrix);
    float access=smoothstep(-.4,.4,-sunlight.z+.43*abs(sunlight.x));
    edgeLight=access*max(0.,dot(n,sunlight))*(1.-lamps);
   #endif
   float velvet=fresnel*.023+.015*skySide*skySide+.021*edgeLight;
   velvet+=lamps*(.004+.014*skySide+.008*fresnel);
   vec3 bounce=BRDF_Lambert(material.diffuseColor)*(1.+.84*skySide);
   reflectedLight.indirectDiffuse+=cabinGlow*inCabin*(bounce+velvet*material.roughness);}}
 #endif`;
const GLINT_FRAGMENT=`
 reflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(${GLINT_CAP.toFixed(2)}));
 reflectedLight.indirectSpecular=min(reflectedLight.indirectSpecular,vec3(${GLINT_CAP.toFixed(2)}));
 #ifdef USE_CLEARCOAT
 clearcoatSpecularDirect=min(clearcoatSpecularDirect,vec3(${GLINT_CAP.toFixed(2)}));
 clearcoatSpecularIndirect=min(clearcoatSpecularIndirect,vec3(${GLINT_CAP.toFixed(2)}));
 #endif`;
export function streetLitVehicle(material){
 if(!material?.isMeshStandardMaterial)return material;
 return patch(material,'street-lit-vehicle-v4',shader=>{
  Object.assign(shader.uniforms,nightUniforms,carLighting);
  shader.vertexShader=VEHICLE_VERTEX_HEAD+'\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+VEHICLE_VERTEX);
  shader.fragmentShader=LIT_FRAGMENT_HEAD+'\n'+CABIN_FRAGMENT_HEAD+'\n'+shader.fragmentShader
   .replace('#include <lights_physical_pars_fragment>','#include <lights_physical_pars_fragment>\n'+LIT_FRAGMENT_PARS)
   .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n streetLighting(reflectedLight,material,normal,geometryPosition,geometryViewDir);'+CABIN_FRAGMENT+GLINT_FRAGMENT)
   .replace('#include <opaque_fragment>',NIGHT_CAP_FRAGMENT+'\n#include <opaque_fragment>');
 });
}

// Asphalt with painted markings: yellow edge by the median, white edge by the
// shoulder, dashed lane lines, a dashed edge past the car park and its bays.
const ASPHALT=`
// Anti-aliased markings; fw is the screen-space derivative, taken before
// any branching.
float lineMask(float x,float centre,float width,float fw){float w=fw*.75;return 1.-smoothstep(width*.5-w,width*.5+w,abs(x-centre));}
float dashMask(float s,float period,float on,float fw){float f=fract(s/period);float w=fw/period*1.5;return smoothstep(0.,w,f)*(1.-smoothstep(on-w,on,f));}
float periodicLine(float v,float period,float width,float fw){float d=abs(fract(v/period+.5)-.5)*period;float w=fw*.75;return 1.-smoothstep(width*.5-w,width*.5+w,d);}`;
const ASPHALT_FRAGMENT=`{
 float x=vRoad.x,s=vRoad.y,mode=vRoad.w,fwx=fwidth(x),fws=fwidth(s);
 vec4 n1=texture2D(noiseMap,vec2(x,s)*.19),n2=texture2D(noiseMap,vec2(x*.031,s*.011)),n3=texture2D(noiseMap,vec2(x,s)*.9);
 // Base: dark aggregate with patches; tyres polish the wheel tracks.
 float lanePos=fract((x+${(LANE_WIDTH*1.5).toFixed(3)})/${LANE_WIDTH.toFixed(3)})*${LANE_WIDTH.toFixed(3)};
 float tracks=mode<2.5&&abs(x)<${(LANE_WIDTH*1.5).toFixed(3)}?(1.-smoothstep(.105,.56,abs(abs(lanePos-${(LANE_WIDTH/2).toFixed(3)})-.9+.19*(n2.a-.5)))):0.;
 float shade=.551+.134*n1.r+.154*(n2.g-.5)+.094*(n3.b-.5)-.076*tracks;
 // Long grain in the traffic lanes, filled cracks, granite aggregate
 // and an occluded gutter against the barrier.
 vec4 wear=texture2D(noiseMap,vec2(x*.093,s*.0019));
 float edgeDist=min(x+7.,8.5-x);
 float run=1.-smoothstep(.03,.12+fwx,abs(abs(x)-5.99+.012*n1.b));
 float gutter=1.-smoothstep(-.04,1.03,edgeDist);
 float tar=1.-smoothstep(.008,.026+fwx,abs(lanePos-.13+.034*n1.b+.15*(wear.a-.5)));
 shade*=.92+.24*wear.r-.24*tar-.32*run;
 shade*=1.-.61*gutter;
 // Narrow strips of poured concrete under the rail and a darker
 // longitudinal joint between the gutter and the compacted asphalt.
 float drain=1.-smoothstep(.501-fwx,.515+fwx,edgeDist);
 float coldJoint=1.-smoothstep(.014,.034+fwx,abs(edgeDist-.52));
 shade*=1.-.52*coldJoint;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.244,.222)*(.78+.46*n3.r),drain);
 // Cool patches where the direct sun is cut by banks of valley cloud.
 float valley=texture2D(noiseMap,vec2(x*.009+s*.00148,s*.00291)).a;
 float shelter=smoothstep(.42,.76,valley+.07*(wear.b-.5));
 shade*=1.-.096*shelter;
 float fringe=smoothstep(3.,8.,abs(x)+.67*n1.g);
 float leaves=smoothstep(.51,.65,n2.g*.63+wear.b*.21+n1.b*.16);
 shade*=1.-.18*fringe*leaves;
 float chip=smoothstep(.18,.69,n1.r*.21+n3.b*.79);
 shade*=.86+.25*chip;
 // Dust builds outside the travel lanes. Occasional dark transverse
 // seams break up the long runs of rough, worn surface.
 float dust=smoothstep(5.51,6.95,abs(x)+.34*n1.a);
 float seal=abs(fract((s+1.6*x+n1.r*.5)*.0091)-.5);
 shade*=1.-.25*(1.-smoothstep(.00012,.0006+fws*.0091,seal));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.172,.153,.135),dust*(.43+.52*n1.r));
 diffuseColor.rgb*=shade;
 // Damp aggregate is dielectric. Preserve a broad highlight through
 // the tyre tracks without turning complete lanes into mirrors.
 float damp=wetness*smoothstep(.32,.8,n2.g*.64+n1.a*.36);
 float grit=(n3.r-.5)*.18+(n1.b-.5)*.1;
 diffuseColor.rgb*=1.+grit-.13*damp;
 roughnessFactor=clamp(roughnessFactor-.094*tracks-.107*damp+.17*(n3.b-.5)+.06*(wear.g-.5),.46,.9);
 vec3 paint=vec3(0.);float paintMask=0.;
 float worn=.68+.32*n3.r-.29*smoothstep(.56,.75,n1.r*.37+n3.b*.63);
 if(mode>3.5){
  // A ramp: its one lane between edge lines.
  float edgeL=lineMask(x,-1.85,.15,fwx),edgeR=lineMask(x,1.85,.15,fwx);
  paint=vec3(.9)*(edgeL+edgeR)*worn;paintMask=max(edgeL,edgeR);
  float hatch=smoothstep(1.99,2.14,x)*dashMask(s+x,2.45,.24,fws+fwx);
  paint+=vec3(.84)*hatch*worn;paintMask=max(paintMask,hatch);
 }else if(mode<2.5){
  // Three lanes; where an extra lane runs beside them (aux, carried in the
  // mode's fraction) the edge line breaks into the wide dashes of a lane
  // that leaves or joins, and a new edge line runs along its far side.
  float aux=fract(vRoad.w+.002)*${AUX_CODE.toFixed(1)};
  // A darker strip of binder remains around the stripe where the
  // shoulder meets the last asphalt pass. Keep the edges legible at speed.
  float margin=lineMask(abs(x),5.55,.277,fwx);
  diffuseColor.rgb*=1.-margin*(.33+.11*wear.g);
  float edgeL=lineMask(x,-5.55,.17,fwx),edgeR=lineMask(x,5.55,.17,fwx);
  if(aux>.05){edgeR=lineMask(x,5.55,.3,fwx)*dashMask(s,6.,.5,fws);edgeR=max(edgeR,lineMask(x,5.55+aux*${((EDGE.right-RAMP_EDGE.left+1.85-5.55)/AUX).toFixed(4)},.15,fwx));}
  float lanes=(lineMask(x,-1.85,.13,fwx)+lineMask(x,1.85,.13,fwx))*dashMask(s,${DASH.toFixed(6)},.25,fws);
  // Amber shoulder paint frames the white broken lane dividers.
  float stud=lineMask(abs(x),5.81,.115,fwx)*dashMask(s-1.413,9.,.019,fws);
  totalEmissiveRadiance+=vec3(.9,.49,.14)*stud;
  paintMask=max(edgeL,max(edgeR,lanes));
  float flecks=smoothstep(.19,.43,n1.b+.15*(n3.r-.5));
  paint=mix(vec3(.89,.9,.9),vec3(1.13,.691,.049),max(edgeL,edgeR))*worn*(.81+.19*flecks);
 }else{
  // The parking area (shading x: the lot's edge at ${(RAMP_EDGE.right+LOT_SHIFT).toFixed(1)}): the ramp's lane with
  // its edge lines, then rows of 2.7 m bays with a line along the back of
  // each row and down the middle of the double row.
  float edgeL=lineMask(x,${(-1.85+LOT_SHIFT).toFixed(3)},.15,fwx),edgeR=lineMask(x,${(1.85+LOT_SHIFT).toFixed(3)},.15,fwx)*dashMask(s,6.,.5,fws);
  float bay=periodicLine(s,2.7,.12,fws);
  float inRow=${LOT_LAYOUT.rows.map(([a,b])=>`step(${(a+RAMP_EDGE.right+LOT_SHIFT).toFixed(2)},x)*step(x,${(b+RAMP_EDGE.right+LOT_SHIFT).toFixed(2)})`).join('+')};
  float backs=lineMask(x,${(LOT_LAYOUT.rows[0][0]+RAMP_EDGE.right+LOT_SHIFT).toFixed(2)},.12,fwx)+lineMask(x,${((LOT_LAYOUT.rows[1][0]+LOT_LAYOUT.rows[1][1])/2+RAMP_EDGE.right+LOT_SHIFT).toFixed(2)},.12,fwx)+lineMask(x,${(LOT_LAYOUT.rows[2][1]+RAMP_EDGE.right+LOT_SHIFT).toFixed(2)},.12,fwx);
  float stripe=min(1.,bay*inRow+backs);
  paint=vec3(.78,.55,.08)*edgeL*worn+vec3(.82)*max(stripe,edgeR)*(.7+.3*n3.r);paintMask=max(edgeL,max(stripe,edgeR));
 }
 float dusk=clamp(lampPower/230.,0.,1.);
 float strip=pow(.5+.5*cos(.34*s),4.);
 float shoulder=mode>3.5?smoothstep(1.,3.9,abs(x)):smoothstep(2.,8.,abs(x));
 vec3 bounce=mode>1.5&&mode<2.5?vec3(1.,.24,.04):vec3(.45,.7,1.);
 // Reflective beads exist only on the painted fraction of the pixel.
 // Keeping the mask here also covers the off-ramp and parking stripes.
 totalEmissiveRadiance+=dusk*(paint*paintMask*.065+bounce*(.003+.021*strip*shoulder)*(.54+n2.g));
 diffuseColor.rgb=mix(diffuseColor.rgb,paint,paintMask);
 if(mode<1.5){
  // Pools of cool shade cast by the cloud deck drift across the pass.
  float bank=texture2D(noiseMap,vWorld.xz*.00026+vec2(.00037,.00011)*time).g;
  diffuseColor.rgb*=mix(vec3(.84,.88,.95),vec3(1.03,1.02,1.),smoothstep(.24,.55,bank));
 }
 roughnessFactor=mix(roughnessFactor,.55,paintMask*(1.-wetness));
}`;
export function asphaltMaterial(){
 const m=new THREE.MeshStandardMaterial({color:new THREE.Color(.087,.098,.122),roughness:.76,metalness:0});
 return streetLit(m,{key:'asphalt',extraPars:ASPHALT,extraFragment:ASPHALT_FRAGMENT});
}
// Concrete parapets, walls and tunnel linings, lit by the same lamps.
const CONCRETE_FRAGMENT=`{
 vec4 n1=texture2D(noiseMap,vec2(vRoad.y*.13,vRoad.z*.4+vRoad.x*.07)),n2=texture2D(noiseMap,vec2(vRoad.y*.021,vRoad.z*.07));
 diffuseColor.rgb*=.78+.28*n1.r+.18*(n2.a-.5);
 // Panel joints every 6 m and grime at the foot.
 float joint=1.-smoothstep(.0,.04,abs(fract(vRoad.y/6.)-.5)-.47);
 diffuseColor.rgb*=1.-.25*joint-.25*(1.-smoothstep(0.,.35,vRoad.z))*(1.-n1.g*.5);
}`;
export function litConcrete(color='#8d8b86',key='concrete'){
 const m=new THREE.MeshStandardMaterial({color,roughness:.88,metalness:0});
 return streetLit(m,{key,extraFragment:CONCRETE_FRAGMENT});
}
// Tunnel lining: pale tiles to 3 m, dark paint above.
const TILE_FRAGMENT=`{
 float s=vRoad.y,up=vRoad.z;
 vec2 g=vec2(s/.6,up/.3);vec2 f=abs(fract(g)-.5);float grout=smoothstep(.46,.49,max(f.x,f.y));
 vec4 n=texture2D(noiseMap,vec2(s*.05,up*.2));
 vec3 tile=mix(vec3(.62,.6,.55),vec3(.42,.41,.38),grout)*(.85+.25*n.r);
 vec3 paint=vec3(.06,.065,.07)*(.8+.4*n.g);
 float band=step(3.05,up);diffuseColor.rgb=mix(tile,paint,band);
 float glow=pow(.5+.5*cos(s*.7854),2.)*max(0.,1.-abs(up-4.6)*.34);
 totalEmissiveRadiance+=vec3(.94,.19,.024)*(.026+.34*glow);
 diffuseColor.rgb*=.95+.08*n.g-.14*step(.97,fract(s*.25));
 // A green-white emergency stripe at 1.1 m.
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.42,.2),(1.-smoothstep(.04,.06,abs(up-1.15)))*(1.-band));
 roughnessFactor=mix(.25,.9,max(band,grout));
}`;
export function tunnelTiles(){
 const m=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.35,metalness:0});
 return streetLit(m,{key:'tunnel-tiles',extraFragment:TILE_FRAGMENT});
}
// Structure below the deck (piers, girders, deck soffits): lit only by the
// city's sodium glow bouncing up from the streets below, fading with height.
export function uplitConcrete(color='#7d7a74'){
 const m=new THREE.MeshStandardMaterial({color,roughness:.92,metalness:0});
 m.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{uplight:nightUniforms.uplight,uplightPower:nightUniforms.uplightPower,noiseMap:nightUniforms.noiseMap});
  shader.vertexShader='varying vec3 vUpWorld;varying vec3 vUpNormal;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vUpWorld=(modelMatrix*vec4(transformed,1.)).xyz;vUpNormal=normalize(mat3(modelMatrix)*objectNormal);');
  shader.fragmentShader='varying vec3 vUpWorld;varying vec3 vUpNormal;uniform vec3 uplight;uniform float uplightPower;uniform sampler2D noiseMap;\n'+shader.fragmentShader
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n{vec4 n=texture2D(noiseMap,vUpWorld.xz*.05+vUpWorld.y*.11);diffuseColor.rgb*=.75+.35*n.r;diffuseColor.rgb*=1.-.3*smoothstep(1.5,0.,vUpWorld.y)*n.g;}')
   .replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n{float h=max(0.,vUpWorld.y);float facing=.35+.65*saturate(-vUpNormal.y)+.25*(1.-abs(vUpNormal.y));reflectedLight.directDiffuse+=uplight*uplightPower*facing*exp(-h/16.)*BRDF_Lambert(material.diffuseColor)*3.14159;}');
 };
 m.customProgramCacheKey=()=>'uplit-concrete';
 return m;
}
export function metalMaterial(color='#5d646a',roughness=.45,metalness=.7){
 const m=new THREE.MeshStandardMaterial({color,roughness,metalness});
 m.onBeforeCompile=roadsideLight;
 return m;
}
// Light sources themselves (lamp heads, tunnel strips, cable lights): bright
// enough to bloom on the presets with post-processing.
export function glowMaterial(color,intensity=1){
 const c=new THREE.Color(color).multiplyScalar(intensity);
 return new THREE.MeshBasicMaterial({color:c,toneMapped:true,fog:true});
}
