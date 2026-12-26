import {sunPatches} from './sunlight.js';
import * as T from './assets/three.module.js';

// Load before shader warm-up. The two courses use the same measured
// aggregate and surface normals at the same scale, in their own road UVs.
const aggregate={value:null},surfaceNormal={value:null},wear={value:null};
export async function loadPavement(assetURL=url=>url){
 const loader=new T.TextureLoader();
 await Promise.all([[aggregate,'asphalt_01_diff_1k.jpg'],[surfaceNormal,'asphalt_01_nor_gl_1k.jpg'],[wear,'asphalt-wear.webp']].map(async ([target,name])=>{
  const map=await loader.loadAsync(assetURL('./assets/'+name));
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  // The diffuse scan is read as relative brightness around its mean.
  // Both textures therefore stay in their encoded numeric space.
  target.value=map;
 }));
}

export function pavementDetail(shader,coordinates){
 sunPatches(shader);
 Object.assign(shader.uniforms,{aggregateMap:aggregate,asphaltNormal:surfaceNormal,wearMap:wear});
 shader.fragmentShader='uniform sampler2D aggregateMap,asphaltNormal,wearMap;\n'+shader.fragmentShader
 .replace('#include <normal_fragment_maps>',`
  #include <normal_fragment_maps>
  {
   vec2 metres=(${coordinates});
   vec2 uvRoad=metres*.265;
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
   float tar=clamp(gravel*4.85,-.48,.55);
   float lightness=1.+tar+clamp((binder.g-.32)*1.63,-.13,.11);
   lightness*=1.-.52*seal-.67*marble-.165*lanes;
   diffuseColor.rgb*=mix(1.,lightness,cover);
   diffuseColor.rgb*=mix(vec3(1.),vec3(.78,.754,.70),cover*shoulder*(.44+.53*cracks.g));
   float ripple=(texture2D(asphaltNormal,uvRoad*.35).r-.5);
   roughnessFactor=clamp(roughnessFactor+cover*(-.084-.32*seal-.094*lanes+.19*ripple)+gravel*1.24,.32,.94);
   vec2 bump=texture2D(asphaltNormal,uvRoad).rg*2.-1.;
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
   vec2 du=dFdx(uvRoad),dv=dFdy(uvRoad);
   vec3 side=cross(dy,normal),ahead=cross(normal,dx);
   vec3 tangent=side*du.x+ahead*dv.x;
   vec3 bitangent=side*du.y+ahead*dv.y;
   float scale=inversesqrt(max(1e-13,max(dot(tangent,tangent),dot(bitangent,bitangent))));
   normal=normalize(normal+(tangent*bump.x+bitangent*bump.y)*(.56*nearRoad*scale));
  }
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
