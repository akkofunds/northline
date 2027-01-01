import {shrubLeaves} from './understory.js';
import {groundLight,startWoodland} from './forest-light.js';
import {weatherUniforms} from './weather.js';
import {treeSites,growth,branching} from './woodland-layout.js';
import {woodedRidges} from './kaze-foothills.js';
import {oaks} from './trees.js';
import * as T from 'three';
import {uploadInstances} from './render-budget.js';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {assetURL} from './load-screen.js';
import {gpTurns,forestPass,passBank,TUNNEL_IN,TUNNEL_OUT} from './gp-path.js';
import {terraces} from './kaze-venue.js';
import {gp} from './course.js';

// A patch is aligned to the road tangent. Render all visible patches in
// one draw and keep them out of the clearcoat and shadow-map passes.
export function meadow(wild=false){
 let seed=9362;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const v=[],c=[],normals=[];
 const root=new T.Color(0x566634),tip=new T.Color();
 function blade(x,z,h,w,dx,dz){
  v.push(x-w,0,z-w*.38,x+w,0,z+w*.38,x+dx,h,z+dz);
  for(const color of [root,root,tip]){
   c.push(color.r,color.g,color.b);
   normals.push(0,1,0);
  }
 }
 if(wild){
  // Loose clusters of buttercups, rosebay and oxeye daisies. Draw petals
  // in the same opaque pass as the grass so the field needs no alpha sort.
  for(let i=0;i<17;i++){
   const x=random()*7.4-3.7,z=random()*1.4-.7;
   const tint=[0xf9b733,0xf9cf4f,0xfff8e9,0xdf84c6,0x9274ea][i%5];
   for(let j=0;j<3;j++){
    const a=x+random()*.43,b=z+random()*.24,h=.31+random()*.31;
    // Cross the two tapered stems so flower heads always have a stalk
    // in the silhouette, including when looking along the guardrail.
    tip.setHex(0x91a43c);blade(a,b,h,.018,0,0);
    v.push(a+.007,0,b-.018,a-.007,0,b+.018,a,h,b);
    c.push(root.r,root.g,root.b,root.r,root.g,root.b,tip.r,tip.g,tip.b);
    normals.push(0,1,0,0,1,0,0,1,0);
    tip.setHex(tint);
    const w=.021+random()*.018;
    for(let k=0;k<5;k++){
     const angle=k*Math.PI*.4+j;
     v.push(a,h,b);
     c.push(.83,.42,.047);normals.push(0,1,0);
     for(const side of [-.52,.52]){
      const dx=w*Math.cos(angle+side),dz=w*Math.sin(angle+side);
      v.push(a+dx,h+.56*dx+.31*dz,b+dz);
      c.push(tip.r,tip.g,tip.b);normals.push(0,1,0);
     }
    }
   }
  }
 }
 for(let clump=0;clump<106;clump++){
  const a=random()*7.6-3.8,b=random()*1.54-.77,height=.1+.26*random();
  tip.setHex(random()<.24?0xcbba77:0x98ac5c).multiplyScalar(.75+random()*.66);
  for(let j=0;j<7;j++){
   const x=a+random()*.18,z=b+random()*.14;
   blade(x,z,height*(.6+random()*.62),.013+random()*.024,(random()-.56)*.26,(random()-.5)*.16);
  }
 }
 // Low fans of broad leaves beneath the thin blades. Give each leaf a
 // midrib, a shaded underside and a soft fold towards the tip. These
 // share the grass batch and the gust field, including in the mirrors.
 const shade=new T.Color();
 for(let group=0;group<17;group++){
  const x=random()*7-3.5,z=random()*1.05-.525;
  const size=.16+random()*.33;
  for(let i=0;i<11;i++){
   const a=2.4*i+group*1.63,dx=Math.sin(a),dz=Math.cos(a);
   const len=size*(.53+.47*random()),h=len*(1.1-i*.044);
   const width=len*(.055+.132*random());
   shade.setHex([0x5d8139,0x9cb857,0x818f37,0x729d55][i%4]);
   const leaf=(t,side,scale)=>{
    const d=len*t;
    v.push(x+dx*d+dz*side*width,h*t*(1.82-1.04*t)-.038*Math.abs(side),z+dz*d-dx*side*width);
    c.push(scale*shade.r,scale*shade.g,scale*shade.b);
    normals.push(.39*dz*side,.92,-.39*dx*side);
   };
   for(const side of [-1,1]){
    const tone=side<0?.74:1.06;
    leaf(0,0,.22);leaf(.56,side,tone);leaf(.48,0,.91);
    leaf(.48,0,.91);leaf(.56,side,tone);leaf(1,0,1.28);
   }
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(c,3));
 geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
 // The blades share the turf normal. Facing away from the camera
 // shouldn't turn that normal down and black out a whole patch.
 mat.onBeforeCompile=shader=>{
  groundLight(shader);
  shader.uniforms.wind=weatherUniforms.wind;
  shader.uniforms.weatherTime=weatherUniforms.weatherTime;
  shader.uniforms.snowAmount=weatherUniforms.snowAmount;
  shader.uniforms.cloudCover=weatherUniforms.cloudCover;
  shader.vertexShader='uniform float wind,weatherTime,snowAmount;\n'+shader.vertexShader
   .replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 meadowPos=(instanceMatrix*vec4(position,1.)).xyz;
    float pulse=dot(meadowPos.xz,vec2(.34,.28))-weatherTime*2.5;
    float bend=wind*(.42+.23*sin(pulse)+.27*cos(pulse*1.47+position.x*6.));
    transformed.xz+=position.y*bend*vec2(.67,.26);
    // Small geographic changes in seed head height and density break
    // up the 7 m patch boundaries without consuming the terrain RNG.
    float sweep=sin(dot(meadowPos.xz,vec2(.77,.45)))+cos(dot(meadowPos.xz,vec2(.27,-1.173)));
    transformed.y*=(1.11+.26*sweep)*(1.-snowAmount*.53);
    transformed.x+=position.y*.23*sweep;
   `);
  shader.fragmentShader='uniform float snowAmount,cloudCover;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float dry=dot(diffuseColor.rgb,vec3(.27,.64,.09));
    diffuseColor.rgb=mix(diffuseColor.rgb,dry*vec3(.93,.82,.54),.67*cloudCover);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.47,.58,.65),.74*snowAmount);
   `)
   .replace('#include <normal_fragment_begin>',
   '#include <normal_fragment_begin>\nnormal *= faceDirection;');
 };
 const mesh=new T.InstancedMesh(geo,mat,144);
 mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 mesh.name=wild?'Alpine wildflowers':'Kaze verge';mesh.userData.closeDetail=true;
 mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
 return mesh;
}

// The maple GLB marks its leaf cards as MASK, but the RGB atlas carries
// no alpha. Match the three clusters on the atlas with a lobed silhouette
// and slim stems. Only the maple needs this extra sampler.
function mapleMask(){
 const c=document.createElement('canvas');c.width=c.height=512;
 const pen=c.getContext('2d');pen.scale(2,2);
 pen.fillStyle='black';pen.fillRect(0,0,256,256);
 pen.fillStyle=pen.strokeStyle='white';pen.lineWidth=2.8;
 const blade=[[0,-1],[.1,-.73],[.19,-.79],[.15,-.48],[.33,-.57],[.27,-.26],
  [.66,-.63],[.59,-.46],[.87,-.47],[.69,-.12],[1,-.16],[.79,.02],[.94,.09],
  [.54,.23],[.8,.38],[.68,.43],[.74,.59],[.29,.53],[.39,.76],[0,.44]];
 const branch=(x,y,r,angle)=>{
  pen.beginPath();pen.moveTo(133,80);pen.lineTo(x,y);pen.stroke();
  pen.save();pen.translate(x,y);pen.rotate(angle);pen.scale(r,r);
  pen.beginPath();
  for(const [a,b] of blade)pen.lineTo(a,b);
  for(let i=blade.length-1;i>=0;i--)pen.lineTo(-blade[i][0],blade[i][1]);
  pen.closePath();pen.fill();pen.restore();
 };
 branch(84,47,68,-.94);branch(175,64,62,1.25);branch(109,163,67,-2.94);
 pen.beginPath();pen.moveTo(133,0);pen.lineTo(133,80);pen.stroke();
 const map=new T.CanvasTexture(c);map.flipY=false;map.anisotropy=2;
 return map;
}

export async function forest(root,kit,landscape,reserve=treeSites(startWoodland(kit.canopy))){
 // Partition by world position once. A tight bend can show two different
 // parts of the circuit at once, so distance along the centreline isn't enough.
 const loader=new GLTFLoader(),cells=new Map(),meshes=new Map();
 const tile=128;
 const key=(ix,iz)=>ix+iz*1024;
 const {groups,grove,mirror,bare}=oaks(root,kit);
 meshes.set('limbs',bare[0]);meshes.set('shoots',bare[1]);
 meshes.set('oak',groups[0]);meshes.set('ash',groups[1]);
 meshes.set('grove',[{mesh:grove,leaf:true}]);
 meshes.set('reflection',[{mesh:mirror,leaf:true}]);
 await Promise.all(['maple','bush'].map(async name=>{
  const file=await loader.loadAsync(assetURL('./assets/city/'+name+'.glb'));
  for(const node of file.scene.children){
   const kind=node.userData.name||node.name,list=[];
   if(name==='bush'){
    const crown=shrubLeaves(node);
    root.add(crown);list.push({mesh:crown,leaf:true});
   }
   node.traverse(o=>{
    if(!o.isMesh)return;
    // The maple was packed for a night scene with a bright emissive leaf
    // texture. Light it from the circuit sky so the edges don't glow.
    const leaf=!!o.material.alphaTest;
    if(leaf&&name==='bush')return;
    const maple=leaf&&name==='maple';
    const m=new T.MeshLambertMaterial({map:o.material.map,side:T.DoubleSide,alphaTest:leaf?.32:0,alphaToCoverage:leaf});
    if(maple){
     m.alphaMap=mapleMask();
     // The leaf UVs span -1 to 0. Match the colour texture's wrap mode.
     m.alphaMap.wrapS=m.map.wrapS;m.alphaMap.wrapT=m.map.wrapT;
     m.color.setRGB(2.45,1.56,1.15);
    }
    // Fade only nearby foliage if an orbit goes through the roadside
    // canopy. Dither the transition without sorting transparent trees.
    m.customProgramCacheKey=()=>name;
    const variation=shader=>{
     if(name==='maple')shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float treeHeight=9.17;
      ${growth}
      ${branching}
     `);
    };
    m.onBeforeCompile=shader=>{
     variation(shader);
     shader.uniforms.cloudCover=weatherUniforms.cloudCover;
     shader.uniforms.snowAmount=weatherUniforms.snowAmount;
     shader.fragmentShader='uniform float snowAmount,cloudCover;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      if(gl_FragCoord.w>.19){
       float cover=smoothstep(3.4,5.3,1./gl_FragCoord.w);
       float screenDoor=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
       if(cover<=screenDoor)discard;
      }
      #include <map_fragment>
      #ifdef USE_ALPHATEST
       float leafLuma=dot(diffuseColor.rgb,vec3(.23,.66,.11));
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(leafLuma),.56*cloudCover)*(1.-.62*cloudCover);
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.57,.66,.75),snowAmount*smoothstep(.026,.24,diffuseColor.g)*.8);
      #endif
     `).replace('#include <opaque_fragment>',`
      #if defined(USE_ALPHATEST) && NUM_DIR_LIGHTS > 0
       // A little transmitted daylight on backlit leaves.
       outgoingLight=mix(outgoingLight,vec3(dot(outgoingLight,vec3(.24,.65,.11))),.21);
       float backlit=max(0.,-dot(normal,directionalLights[0].direction));
       outgoingLight+=diffuseColor.rgb*directionalLights[0].color*(.035+.12*backlit);
      #endif
      #include <opaque_fragment>
     `);
    };
    if(leaf&&m.map)m.map.anisotropy=2;
    const mesh=new T.InstancedMesh(o.geometry,m,kind==='grove'?1200:360);
    if(name==='maple'){
     mesh.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,map:m.map,alphaMap:m.alphaMap,alphaTest:m.alphaTest,side:T.DoubleSide});
     mesh.customDepthMaterial.onBeforeCompile=variation;
    }
    mesh.castShadow=kind!=='grove';mesh.name=(landscape?'Alpenpass ':'Kaze ')+kind;mesh.frustumCulled=false;mesh.count=0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if(leaf)mesh.setColorAt(0,new T.Color());
    root.add(mesh);list.push({mesh,leaf});
   });
   meshes.set(kind,list);
  }
 }));
 let seed=91277;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const pink=[0xffc3d0,0xff92ad,0xffd8dc,0xf687ae];
 const summer=[0x87a75c,0x99b46a,0x63855a,0x7ba460],autumn=[0xff8a39,0xff5322,0xffbf4e,0xee4123];
 function plant(p,offset,h,kind,fall,bank=null){
  const x=p.x-offset*p.uz,z=p.z+offset*p.ux,d=Math.abs(offset);
  if(!landscape&&d>26&&gp.near(x,z)<13)return;
  let y=landscape?p.y:Math.max(d<43?p.y+p.bank*offset-3.5*Math.max(0,d-20)/23:-Infinity,-3);
  if(bank&&d>=20&&d<43){
   if(d<bank.shoulder)y=bank.base*(d-20)/(bank.shoulder-20);
   else if(d<bank.crest)y=bank.base+(bank.top-bank.base)*(d-bank.shoulder)/(bank.crest-bank.shoulder);
   else y=bank.top+(-3.5-bank.top)*(d-bank.crest)/(43-bank.crest);
  }
  const bush=kind==='bush',width=h*(.88+random()*.4);
  // Bush spread and height are independent. The source has a 1.45 m
  // upright silhouette. Tuck the roots into the slope under the canopy.
  if(bush)h=.66+.29*Math.min(4,h);
  // Cold pockets form stands of bare hardwoods along the cut.
  // Use the site itself so a graphics or weather change never swaps species.
  const winter=kind==='bare'||(kind==='oak'&&Math.cos(x*.029+z*.037)+.65*Math.sin(x*.084-z*.021)>1.04);
  const span=kind==='oak'||kind==='grove'||winter?8.7:1;
  if(!bush&&!reserve(x,z,h*(kind==='maple'?9.17:span),y,true))return;
  const spread=bush?Math.min(2.6,width*.78):width*span*(span>1?1.15:1);
  const matrix=new T.Matrix4().makeRotationY(random()*Math.PI*2)
   .scale(new T.Vector3(spread,h*span,spread)).setPosition(x,y-(bush?.37*h:.58),z);
  const palette=fall==='pink'?pink:fall?autumn:summer;
  const color=new T.Color(palette[Math.floor(random()*palette.length)]).multiplyScalar(.86+random()*.4);
  if(bush)color.setRGB(.65+color.r,.63+color.g,.72+color.b);
  if(winter)kind=matrix.elements[0]<0?'shoots':'limbs';
  else if(kind==='oak'&&matrix.elements[0]<0)kind='ash';
  if(span>1){
   if(fall)color.setRGB(1.58+color.r*.44,.35+.58*color.g,.39+.42*color.b);
   else color.setRGB(.68+.89*color.r,.57+.92*color.g,.87+1.57*color.b);
  }
  const cell=key(Math.floor(x/tile),Math.floor(z/tile));
  if(!cells.has(cell))cells.set(cell,[]);
  cells.get(cell).push({x,z,matrix,kind,color});
 }
 if(landscape)landscape(plant);
 else for(let s=0;s<gp.length;s+=3.6+random()*6.5){
  if(s<370||s>gp.length-230||s>TUNNEL_IN-12&&s<TUNNEL_OUT+12)continue;
  const ridge=s>5530&&s<11110;
  for(const side of [-1,1]){
   const at=s+(random()-.5)*4.2,p=gp.section(at);
   if(forestPass(s)){
    // Leave clear sightlines to brake markers and occasional gaps for rock faces.
    const marker=gpTurns.some(t=>Math.sign(t.angle)===-side&&Math.abs(t.angle)>=1.08&&t.entry-s>42&&t.entry-s<170);
    const bank=passBank(at,side);
    if(!marker&&Math.sin(.013*s)*side<.72){
     const distance=bank.top>1.2?bank.crest+.6+random()*3.8:18.9+random()*5.4;
     const shade=Math.sin(s*.019+side)+Math.cos(.061*s);
     if(shade>-.98)plant(p,side*distance,.96+random()*1.11,'oak',false,bank);
     if(shade>.05){
      // Young trees fill gaps under older crowns with a different scale.
      const scale=.48+random()*.53;
      const shoot=at+1.9+random()*3.75;
      plant(gp.section(shoot),side*(distance+1.7+random()*2.82),scale,'oak',false,passBank(shoot,side));
     }
    }
    const stand=at+random()*9-4.5;
    plant(gp.section(stand),side*(26+random()*15),1.43+random()*1.71,'grove',false,passBank(stand,side));
    plant(gp.section(at+random()*11-5.5),side*(42+random()*28),1.64+random()*1.84,'grove',false);
    // Irregular layers of scrub around the foot of the cutting. Leave
    // patches of dry grass and low growth in front of marker boards.
    const thicket=Math.sin(.095*s+side)+.45*Math.cos(.23*s);
    if(bank.top>1.2&&thicket>-.24){
     // Grow across shelves as well as the flat strip beneath the hill.
     plant(p,side*(bank.shoulder+.28),2.9+random()*2.8,'bush',false,bank);
     plant(p,side*bank.crest,2.05+random()*2.41,'bush',false,bank);
    }
    const count=marker?2:thicket>.43?5:thicket>-.8?3:1;
    for(let j=0;j<count;j++){
     const h=marker?.58:1.21+random()*1.52+Math.max(0,thicket)*.89;
     plant(gp.section(s+random()*7),side*(16.5+random()*3.4),h,'bush',false);
    }
    continue;
   }
   if(terraces.some(([at,n,count])=>side===n&&s>at-11&&s<at+count*7+11))continue;
   const view=side>0&&s>7360&&s<8120;
   if(!view){
    const fall=ridge&&random()<.36||random()<.1;
    if(random()<.85)plant(p,side*(23+random()*12),1.05+random()*.77,fall?'maple':'oak',fall);
    plant(p,side*(40+random()*40),1.3+random()*1.1,'grove',ridge&&random()<.34);
   }
   if(random()<.64)for(let k=0;k<3;k++)plant(gp.section(s+k*1.65),side*(16+random()*3.6),1.04+random()*1.08,'bush',false);
  }
 }
 // Plant the visible roadside first. Ridge candidates at the edge of
 // the distance field must respect those same trunk positions.
 const hills=landscape?null:woodedRidges(root,grove,reserve);
 reserve=null;
 // Build only once, on the first visit to a detailed preset. Use a
 // separate pass so toggling grass cannot move any of the existing trees.
 function seedVerge(){
  const mesh=meadow();
  meshes.set('verge',[{mesh,leaf:false}]);root.add(mesh);
  for(let s=0;s<gp.length;s+=7){
   if(!forestPass(s))continue;
   const p=gp.section(s);
   for(const side of [-1,1]){
    const r=side*(13.48+random()*.48);
    const x=p.x-r*p.uz,z=p.z+r*p.ux;
    const matrix=new T.Matrix4().makeRotationY(Math.atan2(-p.uz,p.ux)+(side<0?Math.PI:0))
     .scale(new T.Vector3(1.09,.91+.81*random(),1.26+.66*random())).setPosition(x,p.y-.03,z);
    const k=key(Math.floor(x/tile),Math.floor(z/tile));
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push({x,z,matrix,kind:'verge'});
   }
  }
 }
 let cx=Infinity,cz=Infinity,low,highest,aspect=0,angle=0;
 const view=new T.Vector3(),lastView=new T.Vector3();
 function add(tree,kind,branchesOnly=false){
  const parts=meshes.get(kind);
  for(let i=0;i<(branchesOnly?1:parts.length);i++){
   const {mesh,leaf}=parts[i];
   if(mesh.count===mesh.instanceMatrix.count)continue;
   mesh.setMatrixAt(mesh.count,tree.matrix);
   if(leaf)mesh.setColorAt(mesh.count,tree.color);
   mesh.count++;
  }
 }
 return (camera,lightweight,max=false)=>{
  const {x,z}=camera.position;
  view.set(0,0,-1).applyQuaternion(camera.quaternion);
  if(low===lightweight&&highest===max&&aspect===camera.aspect&&Math.abs(angle-camera.fov)<3&&
     (cx-x)**2+(cz-z)**2<100&&view.dot(lastView)>.993)return;
  cx=x;cz=z;low=lightweight;highest=max;hills?.(camera.position,low);aspect=camera.aspect;angle=camera.fov;lastView.copy(view);
  // Include trees just outside the lens for camera rotation between
  // cell updates. Keep a full ring nearby for shadows and paint reflections.
  const half=Math.atan(Math.tan(angle*Math.PI/360)*Math.hypot(1,aspect));
  const pitch=Math.acos(Math.min(1,Math.hypot(view.x,view.z)));
  const threshold=Math.cos(Math.min(Math.PI,half+pitch+.43))*Math.hypot(view.x,view.z);
  if(!landscape&&!low&&!meshes.has('verge'))seedVerge();
  for(const list of meshes.values())for(const {mesh} of list)mesh.count=0;
  for(const group of groups)for(const {mesh} of group)mesh.castShadow=!low;
  for(const group of bare)group[0].mesh.castShadow=!low;
  const close=low?43:max?112:78,far=low?230:max?518:395,bush=low?65:max?149:109;
  const endX=Math.floor((x+far)/tile),endZ=Math.floor((z+far)/tile);
  for(let iz=Math.floor((z-far)/tile);iz<=endZ;iz++){
   for(let ix=Math.floor((x-far)/tile);ix<=endX;ix++){
    const cell=cells.get(key(ix,iz));
    if(!cell)continue;
    for(const t of cell){
     const d=(t.x-x)**2+(t.z-z)**2;
     if(d>108*108&&(t.x-x)*view.x+(t.z-z)*view.z<Math.sqrt(d)*threshold)continue;
     if(t.kind==='verge'){
      if(!low&&d<86*86)add(t,t.kind);
     }else if(t.kind==='bush'){
      if(d<bush*bush)add(t,t.kind);
     }else if(t.kind==='limbs'||t.kind==='shoots'){
      // The second batch holds only fine shoots. Allow for the 10 m
      // between cell updates so the fade always ends before culling.
      if(d<(low?155:238)**2)add(t,t.kind,d>120*120);
     }else if(t.kind==='maple'){
      if(d<(low?130:210)**2)add(t,'maple');
     }else if(d<far*far){
      const near=d<close*close&&t.kind!=='grove';
      add(t,near?t.kind:'grove');
      if(near&&!low)add(t,'reflection');
     }
    }
   }
  }
  for(const list of meshes.values())for(const {mesh} of list){
   uploadInstances(mesh.instanceMatrix,mesh.count);
   uploadInstances(mesh.instanceColor,mesh.count);
  }
 };
}
