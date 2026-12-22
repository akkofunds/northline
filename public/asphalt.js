import * as T from './assets/three.module.js';

// Load before shader warm-up. The two courses use the same measured
// aggregate and surface normals at the same scale, in their own road UVs.
const aggregate={value:null},surfaceNormal={value:null};
export async function loadPavement(){
 const loader=new T.TextureLoader();
 await Promise.all([[aggregate,'diff'],[surfaceNormal,'nor_gl']].map(async ([target,name])=>{
  const map=await loader.loadAsync('./assets/asphalt_01_'+name+'_1k.jpg');
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.anisotropy=4;
  // The diffuse scan is read as relative brightness around its mean.
  // Both textures therefore stay in their encoded numeric space.
  target.value=map;
 }));
}

export function pavementDetail(shader,coordinates){
 Object.assign(shader.uniforms,{aggregateMap:aggregate,asphaltNormal:surfaceNormal});
 shader.fragmentShader='uniform sampler2D aggregateMap,asphaltNormal;\n'+shader.fragmentShader
 .replace('#include <normal_fragment_maps>',`
  #include <normal_fragment_maps>
  {
   vec2 uvRoad=(${coordinates})*.265;
   vec3 sampleRoad=texture2D(aggregateMap,uvRoad).rgb;
   float gravel=dot(sampleRoad,vec3(.29,.57,.14))-.319;
   // Preserve the painted lines. Fade small highlights as the footprint
   // of a pixel grows, before they can shimmer on the far lanes.
   float cover=1.-smoothstep(.22,.52,diffuseColor.g);
   float nearRoad=cover*(1.-smoothstep(16.,69.,length(vViewPosition)));
   diffuseColor.rgb*=1.+clamp(gravel*4.6,-.42,.53)*cover;
   roughnessFactor=clamp(roughnessFactor-.062*cover+gravel*.92,.38,.96);
   vec2 bump=texture2D(asphaltNormal,uvRoad).rg*2.-1.;
   vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
   vec2 du=dFdx(uvRoad),dv=dFdy(uvRoad);
   vec3 side=cross(dy,normal),ahead=cross(normal,dx);
   vec3 tangent=side*du.x+ahead*dv.x;
   vec3 bitangent=side*du.y+ahead*dv.y;
   float scale=inversesqrt(max(1e-13,max(dot(tangent,tangent),dot(bitangent,bitangent))));
   normal=normalize(normal+(tangent*bump.x+bitangent*bump.y)*(.34*nearRoad*scale));
  }
 `);
}
