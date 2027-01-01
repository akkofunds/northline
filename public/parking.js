import * as T from 'three';
import {bloomSource} from './material-patch.js';
import {noise} from './night-materials.js';
import {bakedMaterial} from './traffic-lod.js';

// The parked car shares the driving rig, including its real lights, plates
// and wheel meshes. Repeating architectural details share a draw per finish.
export function parkingDeck(scene,renderer){
 const root=new T.Group();root.name='Tokyo underground · P2';scene.add(root);
 const cube=new T.BoxGeometry(),batches=new Map(),matrix=new T.Matrix4();
 const box=(m,x,y,z,w,h,d)=>{
  if(!batches.has(m))batches.set(m,[]);
  batches.get(m).push(new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
 };
 const basic=(color,gain=1)=>new T.MeshBasicMaterial({color:new T.Color(color).multiplyScalar(gain)});
 const cement=new T.MeshStandardMaterial({color:0x444951,roughness:.88});
 cement.onBeforeCompile=shader=>{
  shader.uniforms.cementGrain={value:noise()};
  shader.vertexShader='varying vec3 vConcrete;\n'+shader.vertexShader.replace('#include <project_vertex>',
   '#include <project_vertex>\n vConcrete=(instanceMatrix*vec4(transformed,1.)).xyz;');
  shader.fragmentShader='uniform sampler2D cementGrain;varying vec3 vConcrete;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 uv=vec2(vConcrete.x+.89*vConcrete.z,vConcrete.y);
   vec4 stain=texture2D(cementGrain,uv*vec2(.22,.056));
   float pores=texture2D(cementGrain,uv*1.6).r;
   float joint=abs(fract(vConcrete.y*.73)-.5);
   diffuseColor.rgb*=(.22+.64*pores+.69*stain.g)*(.6+.4*smoothstep(.001,.009+fwidth(joint),joint));
  `);
 };
 const graphite=new T.MeshStandardMaterial({color:0x14171d,roughness:.66});
 const aluminum=new T.MeshStandardMaterial({color:0x596471,metalness:.7,roughness:.32});
 const white=new T.MeshStandardMaterial({color:0xc8c3b6,roughness:.61});
 const red=new T.MeshStandardMaterial({color:0xa32c1d,roughness:.63});
 const strip=basic('#ffe7cb',7),cool=basic('#d3efff',5.6),tail=basic('#ff250b',3.5);
 for(const m of [strip,cool,tail])bloomSource(m);
 strip.fog=cool.fog=false;strip.toneMapped=cool.toneMapped=false;
 // Translucent light spread on the fixtures also works in the direct renderer.
 const flare=document.createElement('canvas');flare.width=flare.height=128;
 const ctx=flare.getContext('2d'),spread=ctx.createRadialGradient(64,64,1,64,64,64);
 spread.addColorStop(0,'#ffead9b0');spread.addColorStop(.2,'#ffe2cb45');spread.addColorStop(1,'#ffe3db00');
 ctx.fillStyle=spread;ctx.fillRect(0,0,128,128);
 const glow=new T.CanvasTexture(flare);
 const halo=new T.SpriteMaterial({map:glow,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:.44,toneMapped:false});
 function lightSpread(x,y,z){const s=new T.Sprite(halo);s.position.set(x,y,z);s.scale.set(4.3,1.5,1);root.add(s);}
 // Fine aggregate, oil patches, expansion cuts, pools from the strip lights
 // and smeared light reflections. The spots remain fixed in world space.
 const mirror=new T.PerspectiveCamera(),axis=new T.Vector3(),focus=new T.Vector3();
 const shine={value:null},project={value:new T.Matrix4()},reflectance={value:0};
 let pool=null,refresh=0;
 const floor=new T.Mesh(new T.PlaneGeometry(86,32),new T.ShaderMaterial({
 uniforms:{shine,project,reflectance},
 vertexShader:`varying vec3 wp;
 void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
 fragmentShader:`varying vec3 wp;
 uniform sampler2D shine;uniform mat4 project;uniform float reflectance;
 float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 float noise2(vec2 p){vec2 c=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(c),hash(c+vec2(1,0)),f.x),mix(hash(c+vec2(0,1)),hash(c+1.),f.x),f.y);}
 void main(){
  vec2 p=wp.xz;
  float d=length(cameraPosition-wp),grain=mix(hash(floor(p*265.)),.5,smoothstep(4.,17.,d));
  float pat=.1*noise2(p*7.)+.4*noise2(p*.73)+.5*grain;
  float bay=abs(mod(p.x+3.4,6.8)-3.4),lane=abs(p.y+5.8);
  float light=exp(-.2*bay*bay)*(.6+1.2*exp(-.7*pow(abs(lane-3.),2.)));
  vec3 col=mix(vec3(.012,.014,.017),vec3(.029,.037,.046),pat)*(.4+light);
  vec2 seam=abs(mod(p+vec2(1.7,2.5),vec2(3.4,5.))-vec2(1.7,2.5));
  col*=.59+.41*smoothstep(.0,.013,min(seam.x,seam.y)+.22*fwidth(p.x));
  col+=vec3(.035,.085,.113)*exp(-.39*pow(abs(p.y+4.5),2.)-.25*p.x*p.x)*(.45+pat);
  vec2 hi=p-vec2(.9,-2.6);
  col+=vec3(.07,.065,.054)*exp(-.55*hi.y*hi.y-.20*hi.x*hi.x);
  float line=(1.-smoothstep(.033,.045+fwidth(p.x),abs(bay-1.7)))*step(3.12,lane)*step(lane,8.7);
  line=max(line,1.-smoothstep(.028,.047+fwidth(p.y),abs(lane-3.12)));
  col=mix(col,vec3(.34,.32,.28)*(.42+light),line*(.4+pat));
  col*=.48+.76*pat;
  // Broom marks break up the reflected strips at grazing angles.
  float brush=noise2(p*vec2(2.,34.));
  float sheen=.36*brush+.64*noise2(p*vec2(1.3,.85));
  vec3 eye=normalize(wp-cameraPosition);
  vec2 hit=p-eye.xz*3.08/min(-.03,eye.y);
  float strip=exp(-abs(hit.y+3.13)*1.15)*exp(-.073*hit.x*hit.x);
  col+=vec3(.56,.69,.84)*strip*(.13+.38*sheen);
  col+=vec3(.39,.026,.009)*exp(-abs(p.y-1.8)-.14*abs(p.x))*(.3+.3*brush);
  if(reflectance>0.){
   vec4 projected=project*vec4(wp,1.);
   vec2 uv=.5+.5*projected.xy/projected.w;
   vec2 skew=vec2(grain-.5,brush-.5)*vec2(.005,.016)+.008*(pat-.5);
   vec3 mirrored=texture2D(shine,uv+skew).rgb*.4;
   mirrored+=.3*(texture2D(shine,uv-skew*.72).rgb+texture2D(shine,uv+skew*.38).rgb);
   float fresnel=pow(1.-abs(eye.y),3.);
   float poolMask=smoothstep(.2,.84,sheen)*(.35+fresnel);
   col+=min(mirrored,vec3(1.72))*reflectance*(.105+.52*poolMask);
  }
  col*=mix(.16,1.,smoothstep(.7,1.56,max(abs(p.x),abs(p.y)*.45)));
  col*=mix(.22,1.,smoothstep(.6,1.35,max(abs(mod(p.x+1.7,3.4)-1.7),abs(lane-5.8)*.47)));
  gl_FragColor=vec4(col*exp(-.052*max(0.,d-6.)),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`}));
 floor.rotation.x=-Math.PI/2;floor.position.set(-13,-.018,-5);root.add(floor);
 // Cable trays, perimeter strip and suspended fluorescent housings.
 for(const z of [1.8,1.96,-6.4,-6.64]){
  box(z>0?red:aluminum,-13,3.02,z,78,.077,.082);
  for(let x=-42;x<12;x+=2.9)box(graphite,x,3.13,z,.045,.36,.19);
 }
 for(const z of [2.77,-14.44])box(tail,-11,.93,z,70,.028,.04);
 for(let i=-6;i<3;i++){
  const x=6.8*i;
  for(const z of [-5.28,-6.79]){
   box(aluminum,x,3.15,z,5.6,.16,.26);
   box(cool,x,3.055,z,5.51,.04,.091);
  }
  for(const side of [-1,1]){
   box(graphite,x+side*2.61,3.2,-6.04,.055,.08,1.96);
   box(aluminum,x+side*2.48,3.25,-6.04,.05,.1,1.96);
  }
 }
 box(graphite,-13,3.46,-5,82,.22,24);
 for(const z of [3.1,-14.7]){
  box(cement,-13,1.68,z,82,3.4,.2);
  box(graphite,-13,.55,z-.02,82,1.1,.3);
  box(red,-13,1.1,z,82,.14,.32);
 }
 box(graphite,-48,1.66,-5,.3,3.4,24);
 for(const z of [-3.4,-4.2,-8.3,.5,2.5]){
  box(aluminum,-13,3.17,z,76,.09,.13);
  box(graphite,-13,3.24,z+.18,76,.17,.16);
 }
 for(let i=-7;i<4;i++){
  const x=i*6.8;
  box(cement,x+1.7,3.18,-5,.49,.4,23);
  for(const z of [-2.08,-9.52]){
   const px=x-1.7;
   box(cement,px,1.6,z,.62,3.25,.76);
   box(graphite,px,.68,z,.64,1.36,.78);
   for(const h of [.98,1.29])box(white,px,h,z,.65,.125,.79);
   box(graphite,x,3.13,z-1.05,4.56,.115,.19);
   box((i+7)%3===0?cool:strip,x,3.065,z-1.05,4.46,.037,.127);
   box(aluminum,x,3.2,z-.74,4.9,.035,.05);
  }
  box(strip,x+1.9,3.1,2.7,2.75,.05,.06);
  lightSpread(x+1.9,3.05,2.63);lightSpread(x,3,-3.13);
  for(const dx of [-.47,.47])box(tail,x+dx,.57,-13.6,.39,.045,.08);
 }
 // Stencilled concrete and painted zone marker on the rear wall.
 const board=document.createElement('canvas');board.width=1024;board.height=256;
 const c=board.getContext('2d');c.fillStyle='#46494c';c.fillRect(0,0,1024,256);
 c.fillStyle='#d6d6cf';c.font='italic 900 185px Barlow, sans-serif';c.fillText('P2',60,192);
 c.fillStyle='#ee5a30';
 for(let i=0;i<3;i++){c.beginPath();const x=340+i*68;c.moveTo(x,75);c.lineTo(x+37,75);c.lineTo(x+2,183);c.lineTo(x-35,183);c.fill();}
 c.fillStyle='#ddd';c.font='bold 64px Barlow,sans-serif';c.fillText('東京   TOKYO',573,150);
 const signs=new T.CanvasTexture(board);signs.colorSpace=T.SRGBColorSpace;
 const sign=new T.Mesh(new T.PlaneGeometry(4,1),new T.MeshStandardMaterial({map:signs}));
 sign.rotation.y=Math.PI;sign.position.set(-1,2.08,2.985);root.add(sign);
 for(const [material,items] of batches){
  const group=new T.InstancedMesh(cube,material,items.length);
  items.forEach((m,i)=>group.setMatrixAt(i,m));root.add(group);
 }
 const key=(color,power,x,y,z,dist)=>{
  const light=new T.PointLight(color,power,dist,2);light.position.set(x,y,z);root.add(light);
 };
 key('#ffebcf',54,1.2,3,-1.65,8);
 key('#c0eaff',48,-3.2,2.5,-3.3,9);
 key('#ffa46a',17,1.4,2.7,2.32,5);
 key('#ff2f19',13,.3,.8,2.5,4);
 // A local HDR light rig creates long moving reflections along the paint.
 const env=new T.Scene();env.background=new T.Color(.014,.019,.029);
 const card=(x,y,z,w,h,colour,intensity)=>{
  const m=new T.Mesh(new T.PlaneGeometry(w,h),basic(colour,intensity));
  m.position.set(x,y,z);m.lookAt(0,0,0);env.add(m);
 };
 for(const x of [-9,-4,0,5,10])for(const z of [-7,-2,3])card(x,3,z,4.5,.14,'#fff1df',9);
 card(5,1,-4,6,.32,'#c5e9ff',4);card(-5,1,0,5,.26,'#ffd2a5',5);
 card(-3,2,3,3,1.3,'#e1f0ff',1.8);card(1,.45,4,5,.21,'#ff391c',2.6);
 const pm=new T.PMREMGenerator(renderer),reflection=pm.fromScene(env,0,.05,30);
 env.children.forEach(m=>{m.geometry.dispose();m.material.dispose();});pm.dispose();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let phase=0;
 return {
  populate(traffic){
   const sets=traffic.models[1].sets,paint=bakedMaterial();
   const parked=new T.InstancedMesh(sets.mid[0].mesh.geometry,paint,32);
   const front=new T.InstancedMesh(sets.near[0].mesh.geometry,paint,4);front.count=0;
   const tint=new T.Color();let n=0;
   for(let i=-12;i<=3;i++){
    for(let row=0;row<2;row++){
     if(!row&&i===0||i===-3&&row)continue;
     matrix.makeRotationY(row?Math.PI:0);matrix.scale(new T.Vector3(1,.94+.04*(n%4),1));
     matrix.setPosition(i*3.4,.01,row?-11.5:1.02+(n%4)*.10);
     const batch=!row&&Math.abs(i)<=2?front:parked;
     const k=batch===front?front.count++:n++;
     batch.setMatrixAt(k,matrix);batch.setColorAt(k,tint.set([0x3a4148,0x191d24,0x899399,0x122d40,0x323c49][k%5]));
    }
   }
   parked.count=n;root.add(parked,front);
  },
  light(){
   scene.environment=reflection.texture;scene.environmentIntensity=1.03;
   renderer.toneMappingExposure=1.06;
   scene.fog.color.set('#090f18');scene.fog.density=.078;
  },
  frame(camera,dt){
   if(!reduced.matches)phase+=Math.min(.05,dt)*.25;
   const narrow=camera.aspect<1.06,a=.83+.145*Math.sin(phase),r=7.3+.31*Math.cos(phase);
   camera.position.set(Math.sin(a)*r,1.23+.22*Math.sin(.75*phase),-Math.cos(a)*r);
   camera.up.set(0,1,0);
   const pan=narrow?0:1.22;
   camera.lookAt(-Math.cos(a)*pan,narrow?-.84:.88,-Math.sin(a)*pan);
   camera.fov=2*Math.atan((narrow?6.7:9.1)/(2*r*camera.aspect))*180/Math.PI;
   camera.near=.08;camera.updateProjectionMatrix();
  },
  // One low-resolution view for the rough deck. Reproject the last
  // capture in world space as the showroom camera moves between frames.
  reflect(camera,dt,enabled){
   if(!enabled){
    reflectance.value=0;
    if(pool){pool.dispose();pool=shine.value=null;}
    return;
   }
   if(!pool){
    pool=new T.WebGLRenderTarget(544,Math.max(180,Math.round(544/Math.max(.72,camera.aspect))),{type:T.HalfFloatType});
    shine.value=pool.texture;refresh=0;
   }
   refresh-=dt;if(refresh>0)return;
   refresh=1/18;
   mirror.projectionMatrix.copy(camera.projectionMatrix);
   mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
   mirror.position.copy(camera.position);mirror.position.y=2*floor.position.y-mirror.position.y;
   camera.getWorldDirection(axis);axis.y*=-1;
   mirror.up.set(0,1,0).applyQuaternion(camera.quaternion);mirror.up.y*=-1;
   mirror.lookAt(focus.copy(mirror.position).add(axis));mirror.updateMatrixWorld(true);
   project.value.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
   const target=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
   floor.visible=false;renderer.shadowMap.autoUpdate=false;
   try{
    renderer.setRenderTarget(pool);
    renderer.render(scene,mirror);reflectance.value=1;
   }finally{
    renderer.setRenderTarget(target);renderer.shadowMap.autoUpdate=shadows;floor.visible=true;
   }
  },
  close(){
   pool?.dispose();pool=shine.value=null;
   scene.remove(root);reflection.dispose();
   root.traverse(o=>{if(o.isMesh){if(!o.geometry.attributes.surface)o.geometry.dispose();o.material.dispose();if(o.isInstancedMesh)o.dispose();}});
   signs.dispose();halo.dispose();glow.dispose();
  }
 };
}
