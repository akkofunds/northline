import {weatherUniforms} from './weather.js';
import {sunPatches} from './sunlight.js';
import * as T from 'three';

// Shared relief for the Swiss survey and the volcanic slopes at Kaze.
// The texture holds two derivatives, height and accumulated drainage.
// It is data, so keep it linear. The mountain meshes provide the larger
// forms and their real silhouettes, parallax and lighting.
export async function mountainSurface(volcano=false){
 const {assetURL}=await import('./load-screen.js');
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
    // Project a second, shorter grain down the face, across the
    // contours. Keep shaded fissures visible through the snow fields.
    vec3 fracture=texture2D(cliff,strata*vec2(.015,.026)+cuts.rg*.12).rgb;
    float fissure=smoothstep(.065,.36,fracture.g*.75+seams.r*.38);
    rock*=mix(vec3(.45,.49,.54),vec3(1.32,1.27,1.18),fissure);
    ice*=1.-.61*(1.-fissure)*(1.-smoothstep(.57,.88,pitch));
    // Bounce from the sky and snowfields picks out exposed granite.
    // Keep the broad mineral faces legible beneath the low cloud deck.
    float ribs=smoothstep(-.24,.38,split+.38*(channels-.5)+.21*(detail.y-.5));
    rock+=vec3(.11,.128,.152)*(.29+1.45*ribs)*(.63+.65*fissure);
    vec3 soil=mix(rock,pine*(1.03+.63*split),woods);
    diffuseColor.rgb=mix(soil*(.55+1.08*basin),snow,ice);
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
     // Under overcast light the contrast comes from how much open
     // sky each facet sees. Model it before adding the aerial haze.
     float aperture=clamp(.65*detail.y+.28*detail.x-.24*detail.z+.34,.19,1.);
     float shelterAO=clamp(.44+.8*aperture-.34*trough,.32,1.16);
     outgoingLight*=mix(vec3(.55,.67,.86),vec3(1.16,1.1,1.02),sunlit)*shelterAO;
    #endif
    #include <opaque_fragment>
   `).replace('#include <fog_fragment>',valleyAir);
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

// Tree crowns and rock at the same world position must see the same air.
// Reconstruct world position in view space so this also works for instances.
export const valleyAir=`
 #ifdef USE_FOG
  float range=length(vViewPosition);
  vec3 site=cameraPosition-vViewPosition*mat3(viewMatrix);
  float foot=1.-smoothstep(290.,1660.,site.y);
  float path=range*(.000046+foot*.000086);
  vec3 air=fogColor*mix(vec3(.45,.61,.84),vec3(.91,.955,1.),smoothstep(850.,14700.,range));
  gl_FragColor.rgb=mix(gl_FragColor.rgb,air,1.-exp(-path*(.68+.21*path)));
  if(mistDensity>.00001){
   // Slowly moving pockets of mist collect at the base of each valley.
   vec2 wind=site.xz*vec2(.0027,.0031)+weatherTime*vec2(.026,.011);
   float layer=.5+.29*sin(wind.x+.8*cos(wind.y*1.63))+.21*cos(wind.y+.5*wind.x);
   float wet=smoothstep(.00153,.0037,mistDensity);
   float scatter=mix(.048+.142*foot+.072*layer,.46+.49*foot+.48*layer,wet);
   float column=range/(1.+range*.00039);
   float optical=column*mistDensity*scatter*(.79+.83*smoothstep(180.,1200.,range));
   vec3 light=fogColor*mix(vec3(.79,.85,.92),vec3(1.02),layer);
   gl_FragColor.rgb=mix(gl_FragColor.rgb,light,1.-exp(-optical));
  }
 #endif
`;
