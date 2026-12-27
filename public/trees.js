import * as T from 'three';
import {weatherUniforms} from './weather.js';
import {uploadInstances} from './render-budget.js';

// Keep roots fixed and move adjacent trees together in broad gusts. The
// same vertex transform runs in the depth pass so the shadows follow.
function motion(shader){
 const {weatherTime,wind}=weatherUniforms;
 Object.assign(shader.uniforms,{weatherTime,wind});
 shader.vertexShader='uniform float weatherTime,wind;\n'+shader.vertexShader
  .replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 root=instanceMatrix[3].xyz;
   float phase=dot(root.xz,vec2(.058,.039))-weatherTime*1.68;
   float gust=wind*pow(max(position.y,0.),2.)*(.61+.36*sin(phase)+.17*cos(phase*2.43+position.y*4.));
   transformed.xz+=vec2(.021,.009)*gust;
  `);
}

// Three species share one distance bake. Blender frames each
// tree at 96% height. Leave a few pixels of gutter between silhouettes.
function distantGeometry(oak){
 const pos=[],uv=[],idx=[],normal=[];
 const w=(oak?.6:.3)/.96;
 for(let i=0;i<3;i++){
  const a=i*Math.PI/3,x=w*Math.sin(a),z=w*Math.cos(a),j=pos.length/3;
  pos.push(-x,0,-z,x,0,z,x,1/.96,z,-x,1/.96,-z);
  const u=oak?.501:.001,v=oak?.999:.249;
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
 const mat=new T.MeshLambertMaterial({map,vertexColors:!far,alphaTest:map?(far?.28:.31):0,
  alphaToCoverage:!!map,side:map?T.DoubleSide:T.FrontSide});
 const line={value:65};
 mat.userData.radius=line;
 mat.customProgramCacheKey=()=>variant;
 mat.onBeforeCompile=s=>{
  motion(s);
  s.uniforms.treeLine=line;
  s.uniforms.snowAmount=weatherUniforms.snowAmount;
  const conifer=variant==='ridge'||variant==='fir'||variant==='trunk';
  s.vertexShader='varying float canopyHeight,treeFade; varying vec3 barkPos;uniform float treeLine;\n'+s.vertexShader
   .replace('#include <project_vertex>',`
    canopyHeight=position.y;
    barkPos=position;
    treeFade=${conifer?'smoothstep(treeLine-19.,treeLine-6.,distance(root,cameraPosition))':'0.'};
    ${variant==='ridge'?`
     if(instanceMatrix[0].x<-.65*length(instanceMatrix[0].xyz))vMapUv.x+=.25;
     if(treeFade==0.)transformed=vec3(0.);
    `:''}
    #include <project_vertex>
   `);
  if(map&&!far)s.vertexShader=s.vertexShader.replace('#include <beginnormal_vertex>',`
   #include <beginnormal_vertex>
   objectNormal=normalize(vec3(position.x,.065+.12*position.y,position.z)+objectNormal*.021);
  `);
  s.fragmentShader='varying float canopyHeight,treeFade; varying vec3 barkPos;uniform float snowAmount;\n'+s.fragmentShader
   .replace('#include <map_fragment>',`
    ${conifer?`
     float threshold=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
     if(${far?'threshold>=treeFade':'threshold<treeFade'})discard;
    `:''}
    #include <map_fragment>
    ${!map?`
     vec3 strand=barkPos*vec3(1238.,83.,1131.);
     float furrow=sin(strand.x+cos(strand.y)+sin(strand.z*1.43));
     float ridge=cos(strand.z*1.78+sin(strand.x*.69+strand.y*.72));
     float textureFade=1.-smoothstep(29.,63.,length(vViewPosition));
     diffuseColor.rgb*=(1.+.29*textureFade*(furrow+ridge))*mix(.52,1.3,smoothstep(.0,.22,barkPos.y));
    `:''}
    ${map?`
     float frost=smoothstep(.04,.29,diffuseColor.g)*smoothstep(.08,.8,canopyHeight);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.78,.86),frost*snowAmount*.74);
    `:''}
   `);
  if(map)s.fragmentShader=s.fragmentShader
   .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;')
   .replace('#include <opaque_fragment>',`
    #if NUM_DIR_LIGHTS > 0
     float through=max(0.,-dot(normal,directionalLights[0].direction));
     outgoingLight+=diffuseColor.rgb*directionalLights[0].color*(.042+.105*through);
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
 depth.onBeforeCompile=motion;mesh.customDepthMaterial=depth;
 root.add(mesh);
 return mesh;
}

export function oaks(root,kit){
 const bark=part(root,'Oak trunks',kit.OakWood,treeMaterial(null,'wood'),128);
 const crown=part(root,'Oak sprays',kit.OakLeaves,treeMaterial(kit.branches,'oak'),128);
 const grove=part(root,'Oak stand',distantGeometry(true),treeMaterial(kit.canopy,'grove'),1200);
 bark.castShadow=crown.castShadow=true;
 for(const mesh of [crown,grove])mesh.setColorAt(0,new T.Color());
 return {bark,crown,grove};
}

export function firs(root,kit){
 const far={g:distantGeometry(false),mat:treeMaterial(kit.canopy,'ridge')};
 const bark=treeMaterial(null,'trunk'),leaves=treeMaterial(kit.branches,'fir');
 const groups=['Spruce','Larch'].map((name,i)=>({
  bark:part(root,name+' trunk',i?kit.LarchWood:kit.Bark,bark,256),
  crown:part(root,name+' shoots',i?kit.LarchLeaves:kit.Sprays,leaves,256)
 }));
 const m=new T.Matrix4(),size=new T.Vector3(),tint=new T.Color();
 const centre=new T.Vector3(Infinity,Infinity,Infinity);
 let tier;
 function update(camera,lean,cells,key){
  const at=camera.position;
  if(tier===lean&&centre.distanceToSquared(at)<25)return;
  tier=lean;centre.copy(at);
  const r=lean?41:86;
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
    const pair=groups[Math.cos(t.rotation)<-.65?1:0];
    if(pair.bark.count>=256)continue;
    m.makeRotationY(t.rotation).scale(size.set(t.w,t.h,t.w)).setPosition(t.x,t.y,t.z);
    pair.crown.setColorAt(pair.crown.count,tint.setScalar(t.tint*1.39));
    pair.crown.setMatrixAt(pair.crown.count++,m);
    pair.bark.setMatrixAt(pair.bark.count++,m);
   }
  }
  for(const pair of groups){
   uploadInstances(pair.bark.instanceMatrix,pair.bark.count);
   uploadInstances(pair.crown.instanceMatrix,pair.crown.count);
   uploadInstances(pair.crown.instanceColor,pair.crown.count);
  }
 }
 return {...far,update};
}
