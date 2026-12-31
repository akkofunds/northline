import {valleyAir} from './mountain.js';
import {winterTwigs} from './winter-twigs.js';
import * as T from 'three';
import {growth,branching} from './woodland-layout.js';
import {weatherUniforms} from './weather.js';
import {uploadInstances} from './render-budget.js';

// The small cubemap sees the full silhouette, even within the near LOD.
export const canopyProbe={value:false};

// Keep roots fixed and move adjacent trees together in broad gusts. The
// same vertex transform runs in the depth pass so the shadows follow.
function motion(shader,far=false){
 const {weatherTime,wind}=weatherUniforms;
 Object.assign(shader.uniforms,{weatherTime,wind});
 shader.vertexShader=`uniform float weatherTime,wind;
  #ifdef FIT_ROOTS
   attribute vec2 rootGrade;
  #endif
 `+shader.vertexShader
  .replace('#include <begin_vertex>',`
   #include <begin_vertex>
   float treeHeight=1.;
   ${growth}
   ${far?'':branching}
   #ifdef FIT_ROOTS
    // Project the foot of each fir onto its own tangent plane. Fade the
    // displacement up the bole so the crowns and their shadows stay upright.
    if(position.y<.10){
     vec2 offset=(mat3(instanceMatrix)*transformed).xz;
     float grade=dot(offset,rootGrade)/length(instanceMatrix[1].xyz);
     // Bury the outer edge of the scanned soil disc, leaving the
     // root flare visible. Both fir models have a different footprint.
     float skirt=.024*smoothstep(.010,.031,length(position.xz));
     transformed.y+=(clamp(grade,-.085,.085)-skirt)*(1.-smoothstep(.008,.10,position.y));
    }
   #endif
   vec3 root=instanceMatrix[3].xyz;
   float phase=dot(root.xz,vec2(.058,.039))-weatherTime*1.68;
   float gust=wind*pow(max(position.y,0.),2.)*(.61+.36*sin(phase)+.17*cos(phase*2.43+position.y*4.));
   vec2 east=normalize(instanceMatrix[0].xz);
   transformed.xz+=mat2(east.x,-east.y,east.y,east.x)*vec2(.021,.009)*gust;
  `);
}

// The Blender bake packs two 0.6-wide firs and two 1.1-wide broadleaves.
// Its orthographic frame has 4.5% headroom above the roots.
function distantGeometry(oak){
 const pos=[],uv=[],idx=[],normal=[];
 const w=(oak?.55:.3)/.955;
 for(let i=0;i<3;i++){
  const a=i*Math.PI/3,x=w*Math.sin(a),z=w*Math.cos(a),j=pos.length/3;
  pos.push(-x,0,-z,x,0,z,x,1/.955,z,-x,1/.955,-z);
  const u=(oak?1.2:0)/3.4+.001,v=(oak?2.3:.6)/3.4-.001;
  uv.push(u,1,v,1,v,0,u,0);
  idx.push(j,j+1,j+2,j,j+2,j+3);
  normal.push(-x/w,.34,-z/w,x/w,.34,z/w,x,.96,z,-x,.96,-z);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
 g.setIndex(idx);
 return g;
}

function treeMaterial(map,variant){
 const far=variant==='ridge'||variant==='grove';
 const green=variant!=='wood'&&variant!=='trunk';
 const mat=new T.MeshLambertMaterial({map,vertexColors:!far,alphaTest:green?(far?.22:.26):0,
  alphaToCoverage:green,side:T.DoubleSide});
 const line={value:65};
 mat.userData.radius=line;
 mat.customProgramCacheKey=()=>variant;
 mat.onBeforeCompile=s=>{
  motion(s,far);
  s.uniforms.treeLine=line;
  s.uniforms.canopyProbe=canopyProbe;
  s.uniforms.snowAmount=weatherUniforms.snowAmount;
  s.uniforms.cloudCover=weatherUniforms.cloudCover;
  const conifer=variant==='ridge'||variant==='fir'||variant==='trunk';
  s.vertexShader='varying float canopyHeight,treeFade; varying vec3 barkPos;uniform float treeLine;uniform bool canopyProbe;\n'+s.vertexShader
   .replace('#include <project_vertex>',`
    canopyHeight=position.y;
    barkPos=position;
    treeFade=${conifer?'canopyProbe?1.:smoothstep(treeLine-19.,treeLine-6.,distance(root,cameraPosition))':'0.'};
    ${variant==='ridge'?`
     if(instanceMatrix[0].x<-.24*length(instanceMatrix[0].xyz))vMapUv.x+=.6/3.4;
     if(treeFade==0.)transformed=vec3(0.);
    `:''}
    ${variant==='grove'?'if(instanceMatrix[0].x<0.)vMapUv.x+=1.1/3.4;':''}
    #include <project_vertex>
   `);
  if(green&&!far)s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>',`
   #include <beginnormal_vertex>
   objectNormal=normalize(vec3(position.x,.065+.12*position.y,position.z)+objectNormal*.021);
  `);
  s.fragmentShader='varying float canopyHeight,treeFade; varying vec3 barkPos;uniform float snowAmount,cloudCover;\n'+s.fragmentShader
   .replace('#include <map_fragment>',`
    ${conifer?`
     float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
     if(${far?'threshold>=treeFade':'threshold<treeFade'})discard;
    `:''}
    #include <map_fragment>
    ${!green?`
     vec3 strand=barkPos*vec3(1238.,83.,1131.);
     float furrow=sin(strand.x+cos(strand.y)+sin(strand.z*1.43));
     float ridge=cos(strand.z*1.78+sin(strand.x*.69+strand.y*.72));
     float textureFade=1.-smoothstep(29.,63.,length(vViewPosition));
     diffuseColor.rgb*=(1.+.29*textureFade*(furrow+ridge))*mix(.52,1.3,smoothstep(.0,.22,barkPos.y));
    `:''}
    ${green?`
     // Skylight in the canopy and muted undersides soften hard leaf-card
     // shadows. Preserve the separate conifer and deciduous tints.
     float luma=dot(diffuseColor.rgb,vec3(.23,.66,.11));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(luma),.19+.36*cloudCover);
     diffuseColor.rgb*=mix(vec3(.86,.88,.95),vec3(.51,.537,.462),cloudCover);
     diffuseColor.rgb*=mix(vec3(.66,.79,.96),vec3(1.15,1.15,1.02),smoothstep(.14,.85,canopyHeight));
     float frost=smoothstep(.04,.29,diffuseColor.g)*smoothstep(.08,.8,canopyHeight);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.78,.86),frost*snowAmount*.74);
    `:''}
   `);
  // A distant conifer stands on the mountain, which has height-
  // dependent haze. Exponential scene fog alone makes crowns turn
  // white against their own slope at the far end of the valley.
  if(variant==='ridge'){
   s.uniforms.mistDensity=weatherUniforms.mistDensity;
   s.fragmentShader='uniform float mistDensity,weatherTime;\n'+s.fragmentShader.replace('#include <fog_fragment>',valleyAir);
  }
  if(green)s.fragmentShader=s.fragmentShader
   .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;')
   .replace('#include <opaque_fragment>',`
    #if NUM_DIR_LIGHTS > 0
     float through=max(0.,-dot(normal,directionalLights[0].direction));
     // Transmitted light peaks when looking from shade towards the sun.
     vec3 sunDir=directionalLights[0].direction;
     float rim=pow(max(0.,-dot(normalize(vViewPosition),sunDir)),4.);
     float tip=smoothstep(.21,.91,canopyHeight);
     vec3 transmission=vec3(1.17,1.08,.67)*(.064+.15*through+.19*rim*tip);
     outgoingLight+=diffuseColor.rgb*directionalLights[0].color*transmission;
    #endif
    #include <opaque_fragment>
   `);
 };
 return mat;
}

function part(root,name,geometry,material,n){
 const mesh=new T.InstancedMesh(geometry,material,n);
 mesh.name=name;mesh.userData.closeDetail=true;mesh.count=0;mesh.frustumCulled=false;
 mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:material.map,
  alphaTest:material.alphaTest,side:material.side});
 depth.onBeforeCompile=shader=>motion(shader,name==='Forest canopy'||name==='Canopy reflections');mesh.customDepthMaterial=depth;
 root.add(mesh);
 return mesh;
}

export function oaks(root,kit){
 const bark=treeMaterial(kit.bark,'wood'),leaves=treeMaterial(kit.branches,'oak');
 const groups=['Oak','Ash'].map(name=>{
  const wood=part(root,name+' trunk',kit[name+'Wood'],bark,84);
  const crown=part(root,name+' sprays',kit[name+'Leaves'],leaves,84);
  crown.setColorAt(0,new T.Color());
  return [{mesh:wood,leaf:false},{mesh:crown,leaf:true}];
 });
 const grove=part(root,'Forest canopy',distantGeometry(true),treeMaterial(kit.canopy,'grove'),1200);
 grove.setColorAt(0,new T.Color());
 // Trees replaced by near geometry still need silhouettes in the paint.
 const mirror=part(root,'Canopy reflections',grove.geometry,grove.material,168);
 mirror.layers.set(2);mirror.receiveShadow=false;
 mirror.setColorAt(0,new T.Color());
 grove.layers.enable(2);
 // The hardwood models carry complete, tapered branches beneath
 // their leaves. Let bare trees keep that silhouette at all distances.
 // A distant twig is thinner than a pixel. Let its coverage fall with
 // projected width instead of writing a solid black pixel on every hit.
 const shoots=new T.MeshBasicMaterial({color:0x332f2b,side:T.DoubleSide,transparent:true,depthWrite:false});
 shoots.forceSinglePass=true;
 const viewport=new T.Vector4(),pixels={value:720};
 shoots.onBeforeRender=renderer=>{pixels.value=renderer.getCurrentViewport(viewport).w;};
 shoots.onBeforeCompile=s=>{
  motion(s);
  s.uniforms.twigScreen=pixels;
  s.vertexShader='attribute float twigWidth;uniform float twigScreen;varying float twigAlpha;\n'+s.vertexShader
   .replace('#include <project_vertex>',`
    #include <project_vertex>
    float twigSpan=twigWidth*length(instanceMatrix[1].xyz);
    float widthPx=twigSpan*projectionMatrix[1][1]*twigScreen/max(1.,-mvPosition.z);
    twigAlpha=smoothstep(.08,1.2,widthPx)*(1.-smoothstep(48.,108.,distance(root,cameraPosition)));
   `);
  s.fragmentShader='varying float twigAlpha;\n'+s.fragmentShader
   .replace('#include <opaque_fragment>','diffuseColor.a*=twigAlpha;\n#include <opaque_fragment>');
 };
 const bare=['Oak','Ash'].map((name,i)=>{
  const wood=part(root,name+' winter branches',kit[name+'Wood'],bark,64);
  wood.layers.enable(2);
  const fine=part(root,name+' terminal shoots',winterTwigs(kit[name+'Wood'],145+i),shoots,64);
  return [{mesh:wood,leaf:false},{mesh:fine,leaf:false}];
 });
 return {groups,grove,mirror,bare};
}

export function firs(root,kit){
 const far={g:distantGeometry(false),mat:treeMaterial(kit.canopy,'ridge')};
 const bark=treeMaterial(kit.bark,'trunk'),leaves=treeMaterial(kit.needles,'fir');
 bark.defines={...bark.defines,FIT_ROOTS:1};
 const groups=['Fir','Silver'].map(name=>({
  bark:part(root,name+' trunk',kit[name+'Wood'],bark,256),
  crown:part(root,name+' shoots',kit[name+'Leaves'],leaves,256)
 }));
 for(const {bark} of groups){
  const grade=new T.InstancedBufferAttribute(new Float32Array(bark.instanceMatrix.count*2),2);
  bark.geometry.setAttribute('rootGrade',grade.setUsage(T.DynamicDrawUsage));
  bark.customDepthMaterial.defines={...bark.customDepthMaterial.defines,FIT_ROOTS:1};
 }
 const m=new T.Matrix4(),size=new T.Vector3(),tint=new T.Color();
 const centre=new T.Vector3(Infinity,Infinity,Infinity);
 let tier,range;
 function update(camera,lean,cells,key,max){
  const at=camera.position;
  const r=lean?31:max?62:48;
  if(tier===lean&&range===r&&centre.distanceToSquared(at)<25)return;
  tier=lean;range=r;centre.copy(at);
  for(const mat of [far.mat,bark,leaves])mat.userData.radius.value=r;
  for(const pair of groups){
   pair.bark.count=pair.crown.count=0;
   pair.bark.castShadow=pair.crown.castShadow=!lean;
  }
  for(let ix=-1;ix<=1;ix++)for(let iz=-1;iz<=1;iz++){
   const trees=cells.get(key(at.x+ix*260,at.z+iz*260));
   if(!trees)continue;
   for(const t of trees){
    if((t.x-at.x)**2+(t.y-at.y)**2+(t.z-at.z)**2>r*r)continue;
    const pair=groups[Math.cos(t.rotation)<-.24?1:0];
    if(pair.bark.count>=256)continue;
    m.makeRotationY(t.rotation).scale(size.set(t.w,t.h,t.w)).setPosition(t.x,t.y,t.z);
    pair.crown.setColorAt(pair.crown.count,tint.setScalar(t.tint*1.17));
    pair.crown.setMatrixAt(pair.crown.count++,m);
    pair.bark.geometry.attributes.rootGrade.setXY(pair.bark.count,t.gradeX,t.gradeZ);
    pair.bark.setMatrixAt(pair.bark.count++,m);
   }
  }
  for(const pair of groups){
   uploadInstances(pair.bark.geometry.attributes.rootGrade,pair.bark.count);
   uploadInstances(pair.bark.instanceMatrix,pair.bark.count);
   uploadInstances(pair.crown.instanceMatrix,pair.crown.count);
   uploadInstances(pair.crown.instanceColor,pair.crown.count);
  }
 }
 return {...far,update};
}
