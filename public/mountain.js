import * as T from 'three';
import {assetURL} from './load-screen.js';

// Shared relief for the Swiss survey and the volcanic slopes at Kaze.
// The texture holds two derivatives, height and accumulated drainage.
// It is data, so keep it linear. The mountain meshes provide the larger
// forms and their real silhouettes, parallax and lighting.
export async function mountainSurface(volcano=false){
 const relief=await new T.TextureLoader().loadAsync(assetURL('./assets/alpine/relief.webp'));
 relief.wrapS=relief.wrapT=T.RepeatWrapping;
 relief.anisotropy=2;
 const material=new T.MeshLambertMaterial({side:T.DoubleSide});
 if(!volcano)material.userData.land=surveyUniforms();
 material.defines={...material.defines,VOLCANO:volcano?1:0};
 material.onBeforeCompile=shader=>{
  shader.uniforms.relief={value:relief};
  if(!volcano)Object.assign(shader.uniforms,material.userData.land);
  shader.vertexShader='varying vec3 terrainPos,terrainUp;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   terrainPos=position;
   terrainUp=normal.y<0.?-normal:normal;
  `);
  shader.fragmentShader=(volcano?'':heightGLSL)+'varying vec3 terrainPos,terrainUp; uniform sampler2D relief;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`
    vec3 p=terrainPos;
    vec3 slope=normalize(terrainUp);
    float altitude=p.y;
    vec2 uv=p.xz;
    #if VOLCANO==1
     vec2 delta=p.xz-vec2(5480.,-606.);
     // Stretch the drainage channels towards the crater. Use a periodic
     // angular coordinate, so both sides of the western flank join.
     uv=vec2(atan(-delta.y,-delta.x)*651.8986469,length(delta)*.7);
    #endif
    vec4 folds=texture2D(relief,uv*.00048828125);
    vec4 cuts=texture2D(relief,uv*.0009765625+folds.bb*vec2(.078,.024));
    vec2 grain=vec2(.8*p.x-.6*p.z,p.y+.6*p.x+.8*p.z);
    vec4 talus=texture2D(relief,grain*.0034+cuts.rb*.059);
    vec2 grad=(folds.rg-.5)*1.14+(cuts.rg-.5)*.74;
    #if VOLCANO==1
     vec2 radial=normalize(delta);
     grad=vec2(-radial.y,radial.x)*grad.x*.88+radial*grad.y*.46;
    #endif
    vec3 detail=normalize(slope+vec3(grad.x,0.,grad.y));
    float trough=clamp(.6*folds.a+.53*cuts.a+.39*talus.a,0.,1.);
    float variation=(folds.b-.5)*.67+(cuts.b-.5)*.54+(talus.b-.5)*.4;
    float dust=clamp(.55*talus.b+.48*cuts.b,0.,1.);
    float pitch=detail.y;
    float basin=clamp(.56+variation-.54*trough,.14,.94);
    float bed=altitude+353.*variation+72.*cos(.003*p.x+.002*p.z)+128.*slope.z;
    #if VOLCANO==1
     float snowLine=801.;
     float timber=378.;
     float threshold=.795;
    #else
     float snowLine=1210.;
     float timber=620.;
     float threshold=.714;
    #endif
    // Low-angle slopes retain snow. Exposed ribs lose it even above
    // the snow line. Dirty snow in the gullies takes on the sky colour.
    float cap=smoothstep(snowLine-210.,snowLine+440.,bed);
    float shelter=pitch+.25*trough+.09*(talus.r-.5)+.18*(cap-1.);
    float ice=cap*smoothstep(threshold-.088,threshold+.09,shelter);
    float woods=(1.-smoothstep(timber-130.,timber+188.,bed))*smoothstep(.53,.87,pitch);
    vec3 rock=mix(vec3(.036,.043,.054),vec3(.235,.218,.206),dust);
    vec3 pine=mix(vec3(.008,.036,.031),vec3(.122,.171,.066),smoothstep(.31,.86,dust+.28*variation));
    vec3 snow=mix(vec3(.285,.435,.65),vec3(.94,.98,1.04),clamp(.39+basin,0.,1.));
    vec3 soil=mix(rock,pine,woods);
    diffuseColor.rgb=mix(soil*(.39+1.08*basin),snow,ice);
   `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    normal=normalize(mat3(viewMatrix)*mix(detail,slope,.14+.4*ice));
   `).replace('#include <opaque_fragment>',`
    #if NUM_DIR_LIGHTS > 0
     // Occlusion from larger landforms softens the transition between
     // sun-facing shoulders and blue, shaded cirques.
     float sunlit=smoothstep(-.23,.56,dot(mat3(viewMatrix)*slope,directionalLights[0].direction));
     #if VOLCANO==0
      vec3 dir=directionalLights[0].direction*mat3(viewMatrix);
      float shade=0.;
      // Test successively larger footprints of the elevation mip chain.
      // Local relief shadows extend beyond the vehicle shadow camera.
      for(int i=0;i<5;i++){
       float reach=104.*exp2(float(i));
       vec3 ray=p+reach*dir;
       float lip=(groundY(ray.xz,float(i)*.72)-ray.y)/reach;
       shade=max(shade,smoothstep(.006,.183,lip));
      }
      sunlit*=1.-.92*shade;
     #endif
     outgoingLight*=mix(vec3(.47,.63,.91),vec3(1.18,1.12,1.04),sunlit);
    #endif
    #include <opaque_fragment>
   `).replace('#include <fog_fragment>',`
    #ifdef USE_FOG
     float range=length(vViewPosition);
     float foot=1.-smoothstep(375.,1700.,altitude);
     float path=range*(.000052+foot*.000135);
     float stratus=(altitude-490.+195.*variation)/179.;
     float pocket=exp(-stratus*stratus);
     float veil=1.-exp(-path*(.86+.27*path)-pocket*.52*smoothstep(1080.,4610.,range));
     vec3 air=fogColor*mix(vec3(.45,.61,.84),vec3(.91,.955,1.),smoothstep(850.,14700.,range));
     gl_FragColor.rgb=mix(gl_FragColor.rgb,air,veil);
    #endif
   `);
 };
 return material;
}

export function surveyUniforms(){
 return {terrainMap:{value:null},terrainGrid:{value:new T.Vector4()}};
}
export function setElevation(uniforms,{heights,n,x0,z0,pitch,extent}){
 // An eight-bit, mipmapped elevation field is enough for soft shadows and
 // distant lake reflections. Preserve the original heights in the map.
 const pixels=new Uint8Array(n*n);
 for(let z=0;z<n;z++)for(let x=0;x<n;x++){
  const y=heights[Math.min(x,extent)+n*Math.min(z,extent)];
  pixels[x+z*n]=Math.max(0,Math.min(255,Math.round((y+128)/14)));
 }
 const texture=new T.DataTexture(pixels,n,n,T.RedFormat);
 texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;
 uniforms.terrainGrid.value.set(x0,z0,1/(pitch*n),.5/n);
 uniforms.terrainMap.value=texture;
}
export const heightGLSL=`
 uniform sampler2D terrainMap;
 uniform vec4 terrainGrid;
 float groundY(vec2 at,float level){
  vec2 uv=(at-terrainGrid.xy)*terrainGrid.z+terrainGrid.w;
  return 3570.*textureLod(terrainMap,uv,level).r-128.;
 }
`;
