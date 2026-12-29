import {weatherUniforms} from './weather.js';
import {sunPatches} from './sunlight.js';
import * as T from 'three';
import {assetURL} from './load-screen.js';

// Shared relief for the Swiss survey and the volcanic slopes at Kaze.
// The texture holds two derivatives, height and accumulated drainage.
// It is data, so keep it linear. The mountain meshes provide the larger
// forms and their real silhouettes, parallax and lighting.
export async function mountainSurface(volcano=false){
 const loader=new T.TextureLoader();
 const [relief,cliff]=await Promise.all(['relief','gneiss'].map(name=>loader.loadAsync(assetURL('./assets/alpine/'+name+'.webp'))));
 cliff.wrapS=cliff.wrapT=T.RepeatWrapping;cliff.colorSpace=T.SRGBColorSpace;
 relief.wrapS=relief.wrapT=T.RepeatWrapping;
 relief.anisotropy=2;
 const material=new T.MeshLambertMaterial({side:T.DoubleSide});
 material.userData.land=surveyUniforms();
 material.defines={...material.defines,VOLCANO:volcano?1:0};
 material.onBeforeCompile=shader=>{
  sunPatches(shader);
  shader.uniforms.weatherTime=weatherUniforms.weatherTime;
  shader.uniforms.mistDensity=weatherUniforms.mistDensity;
  shader.uniforms.relief={value:relief};shader.uniforms.cliff={value:cliff};
  Object.assign(shader.uniforms,material.userData.land);
  shader.vertexShader='varying vec3 terrainPos,terrainUp;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   terrainPos=position;
   terrainUp=normal.y<0.?-normal:normal;
  `);
  shader.fragmentShader='uniform float mistDensity,weatherTime;\n'+heightGLSL+'varying vec3 terrainPos,terrainUp; uniform sampler2D relief,cliff;\n'+shader.fragmentShader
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
    float bed=altitude+172.*variation+42.*cos(.003*p.x+.002*p.z)+84.*slope.z;
    #if VOLCANO==1
     float snowLine=775.;
     float timber=378.;
     float threshold=.836;
    #else
     float snowLine=1075.;
     float timber=620.;
     float threshold=.714;
    #endif
    // Low-angle slopes retain snow. Exposed ribs lose it even above
    // the snow line. Dirty snow in the gullies takes on the sky colour.
    float cap=smoothstep(snowLine-210.,snowLine+440.,bed);
    float shelter=pitch+.25*trough+.09*(talus.r-.5)+.18*(cap-1.);
    // Resolve vertical ribs on the cliff face instead of stretching
    // the summit texture down it. Mineral veins interrupt the snow edge.
    vec2 strata=vec2(p.x*.78+p.z*.625,p.y+.17*p.x-.21*p.z);
    vec3 faults=texture2D(cliff,strata*.0021+.037*talus.rb).rgb;
    // Narrow ravines and talus fans break up otherwise regular flanks.
    vec3 seams=texture2D(cliff,grain*.0082+folds.ba*.21+talus.rg*.017).rgb;
    float split=clamp(faults.r*2.06+seams.g*.93-.57,-.44,.56);
    float channels=clamp(.53+.92*(cuts.a-.31)+.89*(seams.g-.25)+.55*variation,0.,1.);
    shelter+=.21*(channels-.48);
    detail=normalize(detail+vec3(talus.r-.5,0.,talus.g-.5)*.32);
    float ice=cap*smoothstep(threshold-.068,threshold+.081,shelter+.24*split);
    ice=max(ice,.72*smoothstep(.60,.86,trough+.35*split)*smoothstep(snowLine-520.,snowLine+130.,bed));
    float woods=(1.-smoothstep(timber-130.,timber+188.,bed))*smoothstep(.53,.87,pitch);
    vec3 rock=mix(vec3(.062,.073,.081),vec3(.225,.218,.201),dust);
    vec3 pine=mix(vec3(.008,.036,.031),vec3(.122,.171,.066),smoothstep(.31,.86,dust+.28*variation));
    vec3 snow=mix(vec3(.285,.435,.65),vec3(.94,.98,1.04),clamp(.39+basin,0.,1.));
    rock*=vec3(.77,.84,.92)*clamp(.84+1.41*split,.28,1.46);
    pine*=mix(.41,1.25,channels);
    rock*=.5+.66*channels;
    snow*=mix(.88+split*.48,1.14,smoothstep(.78,.97,pitch));
    vec3 soil=mix(rock,pine*(.84+.63*split),woods);
    diffuseColor.rgb=mix(soil*(.39+1.08*basin),snow,ice);
   `).replace('#include <normal_fragment_maps>',`
    #include <normal_fragment_maps>
    normal=normalize(mat3(viewMatrix)*mix(detail,slope,.14+.4*ice));
   `).replace('#include <opaque_fragment>',`
    #if NUM_DIR_LIGHTS > 0
     // Occlusion from larger landforms softens the transition between
     // sun-facing shoulders and blue, shaded cirques.
     float sunlit=smoothstep(-.23,.56,dot(mat3(viewMatrix)*slope,directionalLights[0].direction));
     {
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
      sunlit*=1.-.91*shade;
     }
     outgoingLight*=mix(vec3(.47,.63,.91),vec3(1.18,1.12,1.04),sunlit);
    #endif
    #include <opaque_fragment>
   `).replace('#include <fog_fragment>',`
    #ifdef USE_FOG
     float range=length(vViewPosition);
     float foot=1.-smoothstep(375.,1700.,altitude);
     float path=range*(.000052+foot*.000135);
     // Broken banks of low cloud wrap the shoulders behind the trees.
     vec4 cloud=texture2D(relief,grain*vec2(.00026,.00092)+cuts.bb*.036);
     float stratus=(altitude-535.+135.*variation+265.*(cloud.b-.5)+91.*sin(p.z*.002+p.x*.003))/131.;
     float pocket=exp(-stratus*stratus);
     float curl=smoothstep(.33,.76,cloud.b+.21*(talus.r-.5)+.27*variation);
     float fogBank=pocket*(.13+1.16*curl)*smoothstep(590.,3600.,range);
     float veil=1.-exp(-path*(.68+.21*path)-fogBank);
     vec3 air=fogColor*mix(vec3(.45,.61,.84),vec3(.91,.955,1.),smoothstep(850.,14700.,range));
     air=mix(air,fogColor*vec3(1.19,1.16,1.13),clamp(fogBank,0.,1.));
     gl_FragColor.rgb=mix(gl_FragColor.rgb,air,veil);
     // Thin out the humid boundary layer with elevation. Moving wisps
     // obscure the shoulders while leaving glimpses of the ridge above.
     if(mistDensity>.00001){
      vec2 wisps=vec2(p.x*.00077+p.z*.00045,p.y*.0018)+vec2(weatherTime*.004,0.);
      float bank=texture2D(relief,wisps+variation*.087).b;
      float layer=smoothstep(.17,.86,bank+.25*(cloud.b-.5));
      float column=range/(1.+range*.00039);
      float reach=column*mistDensity*(.42+.53*foot+.48*layer);
      float veil2=1.-exp(-reach*(.79+.83*smoothstep(180.,1200.,range)));
      vec3 colour=fogColor*mix(vec3(.83,.88,.95),vec3(1.044),layer);
      gl_FragColor.rgb=mix(gl_FragColor.rgb,colour,veil2);
     }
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
