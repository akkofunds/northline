import {groundLight,forestView,canopyReflection} from './forest-light.js';
import {weatherUniforms} from './weather.js';
import {sunPatches} from './sunlight.js';
import * as T from './assets/three.module.js';

// Bind only after the scenery cubemap has finished rendering. A probe
// must never sample the texture being written, even on a dry road.
export const wetMirror={wetScenery:{value:null},hasWetView:{value:false}};

// A pair of overlapping dipped beams in deck space. This also lights
// Low's pavement without enabling scene-wide spotlight permutations.
const roadLights={roadToCar:{value:new T.Matrix4()},beamStrength:{value:0},beamSpan:{value:.72}};
export function updateRoadLights(pose,halfWidth,night,spots){
 roadLights.beamStrength.value=night*(spots?.78:1);
 roadLights.beamSpan.value=halfWidth;
 if(night>0)roadLights.roadToCar.value.copy(pose).invert();
}

// Low and physical presets share the same spill on the guardrails.
// Use fragment positions so a long steel section can enter the beam
// even with both ends outside it, without a second lighting pass.
export function roadsideLight(shader){
 Object.assign(shader.uniforms,roadLights);
 shader.fragmentShader='uniform mat4 roadToCar; uniform float beamStrength;\n'+shader.fragmentShader
  .replace('#include <opaque_fragment>',`
   if(beamStrength>.001){
    vec3 world=cameraPosition-vViewPosition*mat3(viewMatrix);
    vec3 bank=(roadToCar*vec4(world,1.)).xyz;
    float d=-bank.z;
    float cone=1.-smoothstep(.085,.39,abs(bank.x)/max(1.,d));
    float beam=cone*smoothstep(2.,12.,d)*(1.-smoothstep(33.,97.,d))*(1.-smoothstep(1.,4.,abs(bank.y)));
    float rim=1.-abs(dot(normal,normalize(vViewPosition)));
    outgoingLight+=beamStrength*vec3(.72,.84,1.)*(.009+beam*(.075+.11*rim*rim))*(.39+diffuseColor.rgb);
   }
   #include <opaque_fragment>
  `);
}

// Load before shader warm-up. The two courses use the same measured
// aggregate and surface normals at the same scale, in their own road UVs.
const aggregate={value:null},surfaceNormal={value:null},wear={value:null},grit={value:null};
export const roadGrain=()=>aggregate.value;
export async function loadPavement(assetURL=url=>url){
 const loader=new T.TextureLoader();
 await Promise.all([[aggregate,'asphalt_01_diff_1k.jpg'],[surfaceNormal,'asphalt_01_nor_gl_1k.jpg'],[wear,'asphalt-wear.webp'],[grit,'alpine/gravel.webp']].map(async ([target,name])=>{
  const map=await loader.loadAsync(assetURL('./assets/'+name));
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  // The diffuse scan is read as relative brightness around its mean.
  // Both textures therefore stay in their encoded numeric space.
  target.value=map;
 }));
}

export function pavementDetail(shader,coordinates){
 sunPatches(shader);groundLight(shader);
 Object.assign(shader.uniforms,weatherUniforms,wetMirror,roadLights,forestView,{aggregateMap:aggregate,asphaltNormal:surfaceNormal,wearMap:wear,gritMap:grit});
 shader.fragmentShader=canopyReflection+'uniform mat4 roadToCar; uniform float beamStrength,beamSpan; uniform samplerCube wetScenery; uniform bool hasWetView; uniform vec3 weatherHorizon; uniform float rainAmount,waterFilm,snowAmount,weatherTime,overcastDay,directOutput; uniform sampler2D aggregateMap,asphaltNormal,wearMap,gritMap;\n'+shader.fragmentShader
 .replace('#include <normal_fragment_maps>',`
  #include <normal_fragment_maps>
  float localFilm=0.,dryGlint=0.,mineral=0.,dryBinder=0.;
  {
   vec2 metres=(${coordinates});
   // Rotate the scan off-axis and break up repetition using a much
   // larger sample. Derivative filtering keeps distant aggregate quiet.
   vec2 warp=texture2D(aggregateMap,metres*.024).rg-.32;
   vec2 uvRoad=mat2(.907,.421,-.421,.907)*metres*.31+warp*.054;
   vec3 sampleRoad=texture2D(aggregateMap,uvRoad).rgb;
   float gravel=dot(sampleRoad,vec3(.29,.57,.14))-.319;
   // Preserve the painted lines. Fade small highlights as the footprint
   // of a pixel grows, before they can shimmer on the far lanes.
   float cover=1.-smoothstep(.22,.52,diffuseColor.g);
   float nearRoad=cover*(1.-smoothstep(16.,69.,length(vViewPosition)));
   // Sealed frost cracks, longitudinal rubber and loose marbles. Phase
   // the small details independently of the photographic aggregate.
   vec2 tile=metres*vec2(.05599,.04199);
   vec3 cracks=texture2D(wearMap,tile).rgb;
   float lanes=texture2D(wearMap,tile*vec2(1.87,.81)).g;
   float shoulder=smoothstep(${coordinates==='m'?'5.6,8.75':'4.83,6.28'},abs(metres.x));
   vec3 binder=texture2D(aggregateMap,uvRoad.yx*.086).rgb;
   float seal=cracks.r*smoothstep(.295,.35,binder.g);
   float marble=cracks.b*shoulder;
   float tar=clamp(gravel*1.92,-.21,.23);
   float lightness=1.+tar+clamp((binder.g-.32)*.74,-.079,.067);
   // Rubber darkens the lanes. Grit and debris collect at the shoulder
   // where the guardrail screens the sky. Preserve the painted stripe.
   lightness*=1.-.31*seal-.45*marble-.09*lanes;
   lightness*=1.-shoulder*(.13+.22*cracks.g);
   float edgeMix=shoulder*smoothstep(.29,.42,binder.r+gravel*.28);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.092,.081,.065),edgeMix*cover*.32);
   diffuseColor.rgb*=mix(1.,lightness,cover);
   #ifndef USE_SHADOWMAP
    // Direct-to-screen ACES pushes cool values toward blue. Neutralize
    // the asphalt only, keeping the pigment of the road markings.
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.18,1.02,.82),cover);
   #endif
   diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.754,.70),cover*shoulder*(.44+.53*cracks.g));
   // Fine gravel gathers along the edge of the mat. Break up the
   // aggregate with two independently scaled passes of the roller.
   vec3 stones=texture2D(gritMap,metres*.39).rgb;
   float edgeDust=shoulder*cover*smoothstep(.21,.55,binder.r+.12*stones.g);
   vec3 machine=texture2D(aggregateMap,metres*vec2(.48,.007)).rgb;
   float roll=clamp(.81+.42*machine.r,.88,1.12);
   diffuseColor.rgb*=mix(1.,roll*.94,cover);
   diffuseColor.rgb=mix(diffuseColor.rgb,stones*vec3(.41,.37,.29),edgeDust*.38);
   // Localised resurfacing. Derive an irregular repair and a narrow
   // sealed lip in road coordinates. Vary the length and lateral
   // placement across lanes so the joints never span the whole road.
   float band=floor((metres.x+1.85)/3.7);
   float along=metres.y*.019+band*.362;
   vec2 key=fract(vec2(floor(along),band)*vec2(.1031,.13787));
   key+=dot(key,key.yx+19.19);
   vec2 seed=fract((key.xx+key.yx)*key.xy);
   vec2 centre=vec2(band*3.7+1.45*(seed.x-.5),0.);
   vec2 repair=vec2(metres.x-centre.x,(fract(along)-.5)/.019);
   repair.x+=.029*repair.y+.065*warp.r+.11*gravel;
   repair.y+=repair.x*(seed.y-.5)+.3*gravel;
   vec2 sd=abs(repair)-vec2(.64+.81*seed.y,1.2+6.1*seed.x);
   float boundary=max(sd.x,sd.y);
   float visibleRepair=nearRoad*smoothstep(.45,.69,seed.y);
   float repairMask=(1.-smoothstep(-.05,.05,boundary))*visibleRepair;
   float lip=(1.-smoothstep(.003,.058,abs(boundary)))*visibleRepair;
   diffuseColor.rgb*=1.-repairMask*(.11+.12*seed.x)-lip*.27;
   // Fresh tar and tyre-polished grains both catch a soft grazing
   // highlight. At a distance only the broader ribbons remain visible.
   float exposed=${coordinates==='m'?'1.-bore':'1.-step(1.5,vRoad.w)*(1.-step(2.5,vRoad.w))'};
   float compact=clamp(.48+1.9*(machine.g-.31)+.16*lanes-.3*repairMask,0.,1.);
   mineral=cover*overcastDay*exposed;
   dryBinder=cover*exposed*(1.-waterFilm)*(1.-snowAmount)*smoothstep(.045,.23,weatherHorizon.g);
   dryGlint=mineral*(1.-shoulder*.81)*(.42+.56*compact+.31*seal);
   float ripple=(texture2D(asphaltNormal,uvRoad*.35).r-.5);
   roughnessFactor=clamp(roughnessFactor+cover*(-.048-.17*seal-.104*lanes+.087*ripple)+gravel*.68,.45,.92);
   roughnessFactor=clamp(roughnessFactor+.086*repairMask-.16*lip,.38,.95);
   // Water collects in depressions first and lingers after rain.
   float film=waterFilm*exposed;
   float pools=smoothstep(.26,.5,binder.g+.059*cracks.g-.091*lanes+.043*shoulder);
   float filmDepth=film*(.45+.55*pools);
   localFilm=filmDepth*(.72+.28*cover);
   diffuseColor.rgb*=1.-vec3(.51,.49,.46)*filmDepth*cover;
   roughnessFactor=mix(roughnessFactor,.114+.126*(1.-pools),filmDepth);
   float slush=snowAmount*shoulder*exposed*smoothstep(.27,.43,binder.g+.082*cracks.r);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.63,.69,.78),slush*.86);
   vec2 bump=texture2D(asphaltNormal,uvRoad).rg*2.-1.;
   bump*=1.-.77*filmDepth;
   // Expanding rings in shallow puddles. Terminate beyond a few metres
   // to avoid aliasing in the distance and in mirrors.
   if(rainAmount>.01&&nearRoad>.1){
    vec2 cell=metres*2.8;
    float age=fract(dot(floor(cell),vec2(.3287,.8563))+weatherTime*2.9);
    vec2 q=fract(cell)-.5;
    float arc=(length(q)-age*.43)*30.;
    bump+=q*arc*exp(-arc*arc)*rainAmount*filmDepth*(1.-age)*4.;
   }
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
   vec2 du=dFdx(uvRoad),dv=dFdy(uvRoad);
   vec3 side=cross(dy,normal),ahead=cross(normal,dx);
   vec3 tangent=side*du.x+ahead*dv.x;
   vec3 bitangent=side*du.y+ahead*dv.y;
   float scale=inversesqrt(max(1e-13,max(dot(tangent,tangent),dot(bitangent,bitangent))));
   normal=normalize(normal+(tangent*bump.x+bitangent*bump.y)*(.28*nearRoad*scale));
  }
 `).replace('#include <opaque_fragment>',`
  // Keep cool graphite in the travel lanes without tinting yellow paint,
  // kerbs or snow. This is surface scatter, independent of the wet probe.
  vec3 dryEye=normalize(vViewPosition);
  float grazing=1.-clamp(dot(dryEye,normal),0.,1.);
  float backscatter=grazing*grazing*grazing*grazing;
  // The direct ACES path and AgX post pass have different toe curves.
  vec3 graphite=mix(vec3(.565,.58,.615),vec3(.71,.68,.64),directOutput);
  outgoingLight*=mix(vec3(1.),graphite,mineral);
  // Black aggregate scatters some neutral light even in blue skylight.
  // Apply to dry asphalt only, preserving the colour of painted curbs.
  float grey=dot(outgoingLight,vec3(.245,.68,.075));
  outgoingLight=mix(outgoingLight,vec3(grey),dryBinder*mix(.57,.23,directOutput));
  outgoingLight+=weatherHorizon*dryGlint*backscatter*.014*(1.-localFilm);
  if(localFilm>.02){
   vec3 eyeRay=normalize(vViewPosition);
   vec3 bounceDir=inverseTransformDirection(reflect(-eyeRay,normal),viewMatrix);
   float angle=1.-max(0.,dot(eyeRay,normal));
   float gloss=.031+.46*pow(angle,4.);
   // At grazing incidence the reflected tree line matters more than the
   // colour of the tarmac. Low uses the live horizon without another pass.
   vec3 reflectedSky=weatherHorizon*(.13+.53*smoothstep(-.04,.24,bounceDir.y));
   if(hasWetView){
    vec3 scenery=textureCube(wetScenery,bounceDir).rgb;
    reflectedSky=mix(reflectedSky,min(scenery,vec3(2.6)),.81);
   }else if(hasCanopy){
    vec3 site=cameraPosition-vViewPosition*mat3(viewMatrix);
    float strength=1.-smoothstep(21.,55.,length(vViewPosition));
    reflectedSky*=1.-.79*strength*nearbyTrees(bounceDir,site);
   }
   outgoingLight=mix(outgoingLight,reflectedSky,gloss*localFilm);
  }
  if(beamStrength>.001){
   vec3 site=cameraPosition-vViewPosition*mat3(viewMatrix);
   vec3 deck=(roadToCar*vec4(site,1.)).xyz;
   float forward=-deck.z-1.9;
   if(forward>0.&&forward<83.){
    // Retain overlap beyond the bumper, taper the throw at a crest,
    // and never light the far side of an overpass.
    float side=abs(deck.x);
    float edge=abs(side-beamSpan-.028*forward);
    float core=1.-smoothstep(.21+.048*forward,1.13+.137*forward,edge);
    float skirt=1.-smoothstep(.32+forward*.112,1.86+forward*.33,side);
    float height=1.-smoothstep(.6,2.85+.031*forward,abs(deck.y));
    float distanceFalloff=smoothstep(0.,3.8,forward)*(1.-smoothstep(17.,83.,forward));
    float lamp=(.64*core+.36*skirt)*height*distanceFalloff*beamStrength;
    vec3 cool=mix(vec3(1.,.941,.813),vec3(.854,.947,1.06),smoothstep(1.,14.,forward));
    outgoingLight+=cool*lamp*(.005+.58*diffuseColor.rgb)*(1.-.34*localFilm);
   }
  }
  #include <opaque_fragment>
 `);
}

// Pigment wears through at the kerb noses. Anchor the scan to the world
// so changing an instance's pool slot never moves the surface detail.
export function weatherRoadParts(mat){
 mat.onBeforeCompile=shader=>{
  shader.uniforms.aggregateMap=aggregate;
  shader.uniforms.wearMap=wear;
  shader.vertexShader='varying vec3 partPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   partPosition=(instanceMatrix*vec4(position,1.)).xyz;
  `);
  shader.fragmentShader='varying vec3 partPosition;uniform sampler2D aggregateMap,wearMap;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 uvPart=partPosition.xz+vec2(.47,1.)*partPosition.y;
   float grit=texture2D(aggregateMap,uvPart*.57).r;
   vec3 residue=texture2D(wearMap,uvPart*vec2(.167,.125)).rgb;
   float chip=smoothstep(.383,.444,grit+residue.b*.084);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.24,.23,.215),chip*.78);
   diffuseColor.rgb*=clamp(.16+2.43*grit-.69*residue.r-.17*residue.g,.22,1.12);
  `);
 };
}
