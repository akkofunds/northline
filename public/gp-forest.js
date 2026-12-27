import {weatherUniforms} from './weather.js';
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
    tip.setHex(0x91a43c);blade(a,b,h,.012,0,0);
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
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(c,3));
 geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 const mat=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true});
 // The blades share the turf normal. Facing away from the camera
 // shouldn't turn that normal down and black out a whole patch.
 mat.onBeforeCompile=shader=>{
  shader.uniforms.wind=weatherUniforms.wind;
  shader.uniforms.weatherTime=weatherUniforms.weatherTime;
  shader.uniforms.snowAmount=weatherUniforms.snowAmount;
  shader.vertexShader='uniform float wind,weatherTime,snowAmount;\n'+shader.vertexShader
   .replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 meadowPos=(instanceMatrix*vec4(position,1.)).xyz;
    float pulse=dot(meadowPos.xz,vec2(.34,.28))-weatherTime*2.5;
    float bend=wind*(.42+.23*sin(pulse)+.27*cos(pulse*1.47+position.x*6.));
    transformed.xz+=position.y*bend*vec2(.67,.26);
    transformed.y*=1.-snowAmount*.53;
   `);
  shader.fragmentShader='uniform float snowAmount;\n'+shader.fragmentShader.replace('#include <color_fragment>',
   '#include <color_fragment>\n diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.47,.58,.65),.74*snowAmount);')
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

export async function forest(root,kit,landscape){
 // Partition by world position once. A tight bend can show two different
 // parts of the circuit at once, so distance along the centreline isn't enough.
 const loader=new GLTFLoader(),cells=new Map(),meshes=new Map();
 const tile=128;
 const key=(ix,iz)=>ix+iz*1024;
 const {bark,crown,grove}=oaks(root,kit);
 meshes.set('oak',[{mesh:bark,leaf:false},{mesh:crown,leaf:true}]);
 meshes.set('grove',[{mesh:grove,leaf:true}]);
 await Promise.all(['maple','bush'].map(async name=>{
  const file=await loader.loadAsync(assetURL('./assets/city/'+name+'.glb'));
  for(const node of file.scene.children){
   const kind=node.userData.name||node.name,list=[];
   node.traverse(o=>{
    if(!o.isMesh)return;
    // The maple was packed for a night scene with a bright emissive leaf
    // texture. Light it from the circuit sky so the edges don't glow.
    const leaf=!!o.material.alphaTest;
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
    m.onBeforeCompile=shader=>{
     shader.uniforms.snowAmount=weatherUniforms.snowAmount;
     shader.fragmentShader='uniform float snowAmount;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      if(gl_FragCoord.w>.19){
       float cover=smoothstep(3.4,5.3,1./gl_FragCoord.w);
       float screenDoor=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
       if(cover<=screenDoor)discard;
      }
      #include <map_fragment>
      #ifdef USE_ALPHATEST
       diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.57,.66,.75),snowAmount*smoothstep(.026,.24,diffuseColor.g)*.8);
      #endif
     `).replace('#include <opaque_fragment>',`
      #if defined(USE_ALPHATEST) && NUM_DIR_LIGHTS > 0
       // A little transmitted daylight on backlit leaves.
       float backlit=max(0.,-dot(normal,directionalLights[0].direction));
       outgoingLight+=diffuseColor.rgb*directionalLights[0].color*(.035+.12*backlit);
      #endif
      #include <opaque_fragment>
     `);
    };
    if(leaf&&m.map)m.map.anisotropy=2;
    const mesh=new T.InstancedMesh(o.geometry,m,kind==='grove'?1200:360);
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
  if(bank&&d>=bank.crest&&d<43){
   y=bank.top+(-3.5-bank.top)*(d-bank.crest)/(43-bank.crest);
  }
  const bush=kind==='bush',width=h*(.88+random()*.4);
  const span=kind==='oak'||kind==='grove'?8.7:1;
  const matrix=new T.Matrix4().makeRotationY(random()*Math.PI*2)
   .scale(new T.Vector3(width*span,h*span,width*span)).setPosition(x,y-(bush?.22:.55),z);
  const palette=fall==='pink'?pink:fall?autumn:summer;
  const color=new T.Color(palette[Math.floor(random()*palette.length)]).multiplyScalar(.86+random()*.4);
  if(span>1){
   if(fall)color.setRGB(1.95,.75,.42);
   else color.setRGB(.68+.89*color.r,.57+.92*color.g,.87+1.57*color.b);
  }
  const cell=key(Math.floor(x/tile),Math.floor(z/tile));
  if(!cells.has(cell))cells.set(cell,[]);
  cells.get(cell).push({x,z,matrix,kind,color});
 }
 if(landscape)landscape(plant);
 else for(let s=0;s<gp.length;s+=5+random()*4){
  if(s<370||s>gp.length-230||s>TUNNEL_IN-12&&s<TUNNEL_OUT+12)continue;
  const p=gp.section(s),ridge=s>5530&&s<11110;
  for(const side of [-1,1]){
   if(forestPass(s)){
    // Leave clear sightlines to brake markers and occasional gaps for rock faces.
    const marker=gpTurns.some(t=>Math.sign(t.angle)===-side&&Math.abs(t.angle)>=1.08&&t.entry-s>42&&t.entry-s<170);
    const bank=passBank(s,side);
    if(!marker&&Math.sin(.013*s)*side<.72){
     const distance=(bank.top>1.2?bank.crest+.58:18.1)+random()*1.3;
     plant(p,side*distance,1.56+random()*.73,'oak',false,bank);
    }
    plant(p,side*(28+random()*7),2.25+random()*.83,'grove',false,bank);
    plant(p,side*(42+random()*18),2.5+random(),'grove',false);
    for(let j=0;j<3;j++)plant(gp.section(s+2.1*j),side*(16.4+random()*1.8),marker?.72:1.18+random()*1.25,'bush',false);
    continue;
   }
   if(terraces.some(([at,n,count])=>side===n&&s>at-11&&s<at+count*7+11))continue;
   const view=side>0&&s>7360&&s<8120;
   if(!view){
    const fall=ridge&&random()<.72||random()<.18;
    if(random()<.85)plant(p,side*(23+random()*12),1.05+random()*.77,fall?'maple':'oak',fall);
    plant(p,side*(40+random()*40),1.3+random()*1.1,'grove',ridge&&random()<.34);
   }
   if(random()<.64)for(let k=0;k<3;k++)plant(gp.section(s+k*1.65),side*(16+random()*3.6),1.04+random()*1.08,'bush',false);
  }
 }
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
     .scale(new T.Vector3(1.09,.74+.62*random(),.8+.35*random())).setPosition(x,p.y-.03,z);
    const k=key(Math.floor(x/tile),Math.floor(z/tile));
    if(!cells.has(k))cells.set(k,[]);
    cells.get(k).push({x,z,matrix,kind:'verge'});
   }
  }
 }
 let cx=Infinity,cz=Infinity,low,aspect=0,angle=0;
 const view=new T.Vector3(),lastView=new T.Vector3();
 function add(tree,kind){
  for(const {mesh,leaf} of meshes.get(kind)){
   if(mesh.count===mesh.instanceMatrix.count)continue;
   mesh.setMatrixAt(mesh.count,tree.matrix);
   if(leaf)mesh.setColorAt(mesh.count,tree.color);
   mesh.count++;
  }
 }
 return (camera,lightweight)=>{
  const {x,z}=camera.position;
  view.set(0,0,-1).applyQuaternion(camera.quaternion);
  if(low===lightweight&&aspect===camera.aspect&&Math.abs(angle-camera.fov)<3&&
     (cx-x)**2+(cz-z)**2<100&&view.dot(lastView)>.993)return;
  cx=x;cz=z;low=lightweight;aspect=camera.aspect;angle=camera.fov;lastView.copy(view);
  // Include trees just outside the lens for camera rotation between
  // cell updates. Keep a full ring nearby for shadows and paint reflections.
  const half=Math.atan(Math.tan(angle*Math.PI/360)*Math.hypot(1,aspect));
  const pitch=Math.acos(Math.min(1,Math.hypot(view.x,view.z)));
  const threshold=Math.cos(Math.min(Math.PI,half+pitch+.43))*Math.hypot(view.x,view.z);
  if(!landscape&&!low&&!meshes.has('verge'))seedVerge();
  for(const list of meshes.values())for(const {mesh} of list)mesh.count=0;
  bark.castShadow=crown.castShadow=!low;
  const close=low?48:107,far=low?230:430,bush=low?65:124;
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
     }else if(t.kind==='maple'){
      if(d<(low?130:210)**2)add(t,'maple');
     }else if(d<far*far)add(t,d<close*close?t.kind:'grove');
    }
   }
  }
  for(const list of meshes.values())for(const {mesh} of list){
   uploadInstances(mesh.instanceMatrix,mesh.count);
   uploadInstances(mesh.instanceColor,mesh.count);
  }
 };
}
