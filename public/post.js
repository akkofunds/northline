import * as THREE from 'three';
import {EffectComposer} from './assets/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from './assets/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from './assets/jsm/postprocessing/UnrealBloomPass.js';
import {GTAOPass} from './assets/jsm/postprocessing/GTAOPass.js';
import {OutputPass} from './assets/jsm/postprocessing/OutputPass.js';
import {ShaderPass} from './assets/jsm/postprocessing/ShaderPass.js';

import {refraction,lensActive} from './windscreen.js';
import {weatherUniforms} from './weather.js';
import {MotionExposure} from './performance.js';

// A short, symmetric shutter sweep. Perspective motion grows toward
// the road edges, with a sideways component when the car rotates.
// The HUD is rendered separately in HTML. No previous-frame ghosting.
// Reuse the same projected glass for motion blur and ambient occlusion.
// Both shaders use screen UVs, independent of render resolution.
const GLASS_MASK=`
  float outsideGlass(vec4 pane){
   vec2 distanceToEdge=max(pane.xy-vUv,vUv-pane.zw);
   return max(distanceToEdge.x*aspect,distanceToEdge.y);
  }

  float mirrorGap(){
   return min(outsideGlass(glass0),min(outsideGlass(glass1),outsideGlass(glass2)));
  }
`;

const SPEED_BLUR={
 uniforms:{tDiffuse:{value:null},forward:{value:0},turn:{value:0},aspect:{value:16/9},view:{value:2},
  glass0:{value:new THREE.Vector4()},glass1:{value:new THREE.Vector4()},glass2:{value:new THREE.Vector4()},
  boost:{value:0},clock:{value:0},heat:{value:0},jetL:{value:new THREE.Vector4()},jetR:{value:new THREE.Vector4()}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;uniform float forward,turn,aspect,view,boost,clock,heat;
  uniform vec4 jetL,jetR,glass0,glass1,glass2;
  varying vec2 vUv;
  ${GLASS_MASK}
  float plume(vec2 uv,vec4 jet){
   vec2 axis=jet.zw-jet.xy;
   float t=clamp(dot(uv-jet.xy,axis)/max(dot(axis,axis),.00001),0.,1.);
   vec2 v=uv-jet.xy-axis*t;
   return (1.-smoothstep(.006,.036,length(v)))*(.42+.58*t);
  }
  void main(){
   vec2 uv=vUv;
   // Refract only the air above the actual exhaust. Reuse this pass,
   // so heat haze needs no additional render target or screen copy.
   if(heat>.001){
    vec2 u=uv*vec2(aspect,1.)-vec2(0.,.018);
    float wave=max(plume(u,jetL),plume(u,jetR));
    if(wave>.001){
     vec2 f=u*vec2(340.,245.)+vec2(clock*32.,-clock*22.);
     uv+=vec2(sin(f.y+sin(f.x)),sin(f.x+cos(f.y)))*vec2(.0016/aspect,.0022)*heat*wave;
    }
   }
   vec4 c=texture2D(tDiffuse,uv);
   vec2 d=vUv-vec2(.5,.56);
   float edge=smoothstep(.13,.74,length(d*vec2(min(2.,aspect),1.)));
   // Keep the chase car, bonnet and dashboard inside the sharp zone.
   vec2 car=(vUv-vec2(.5,.32))*vec2(aspect,.93);
   if(view>1.5)edge*=smoothstep(.24,.44,length(car));
   else {
    edge*=smoothstep(.30,.49,vUv.y);
    // Through the windscreen, motion radiates from the vanishing
    // point. Keep the dash and lower cabin still at speed.
    if(view<.5){
     float glass=smoothstep(.445,.55,vUv.y)*(1.-smoothstep(.83,.98,vUv.y));
     // The panorama in the mirrors has its own perspective. Never
     // smear rear traffic with the forward shutter or boost streaks.
     float gap=mirrorGap();
     edge*=glass*(1.-smoothstep(.37,.5,abs(d.x)))*1.87*smoothstep(.002,.024,gap);
    }
   }
   float rush=boost*edge;
   vec2 span=edge*(d*(forward*.031+rush*.035)-vec2(.012*turn/aspect,0.));
   if(dot(span,span)>.00000015){
    for(int i=1;i<=PAIRS;i++){
     vec2 offset=span*(float(i)/float(PAIRS));
     c+=texture2D(tDiffuse,uv+offset)+texture2D(tDiffuse,uv-offset);
    }
    c/=float(2*PAIRS+1);
   }
   if(rush>.02){
    // Stretch specular streaks into the edges during the power surge.
    vec2 u=d*vec2(aspect,1.);
    float r=length(u);
    float angle=atan(u.y,u.x)*173.;
    float lane=floor(angle);
    float seed=fract(sin(lane*15.343)*413.74);
    float head=fract(r*.92-clock*(1.74+seed)+seed*81.);
    float trail=smoothstep(.52,1.,head)*smoothstep(.89,1.,seed);
    float strip=1.-smoothstep(.04,.44,abs(fract(angle)-.5));
    float fringe=rush*rush;
    c.rgb+=vec3(.13,.32,.57)*fringe*(.04+.84*trail*strip);
    #if PAIRS > 2
     c.rb=mix(c.rb,vec2(texture2D(tDiffuse,uv+span*.38).r,texture2D(tDiffuse,uv-span*.38).b),fringe*.31);
    #endif
   }
   gl_FragColor=c;
  }`
};

// The geometry override in GTAOPass would turn transparent overlays,
// sprites and the bounds of a flame volume into opaque occluders. Exclude
// them in the normal/depth pass only. Cutout leaves would cast boxy shadows.
class SolidAO extends GTAOPass{
 // The normal pass never samples lights. Reusing the colour pass shadows
 // avoids rendering the entire shadow atlas a second time every frame.
 renderOverride(renderer,...args){
  const previous=renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate=false;
  try{super.renderOverride(renderer,...args);}
  finally{renderer.shadowMap.autoUpdate=previous;}
 }
 setSize(w,h){
  const ratio=this.scaleFactor??1;
  super.setSize(Math.max(1,Math.round(w*ratio)),Math.max(1,Math.round(h*ratio)));
 }
 overrideVisibility(){
  const hidden=this._visibilityCache;
  this.scene.traverseVisible(o=>{
   const m=o.material;
   if(o.name==='Valais'||o.name==='Kaze highlands'||o.name==='sky'||o.isPoints||o.isLine||(o.isMesh&&(m.depthWrite===false||m.alphaTest>0||o.userData.playerEffect))){
    hidden.set(o,true);o.visible=false;
   }
  });
 }
 restoreVisibility(){
  this._visibilityCache.forEach((visible,o)=>{o.visible=visible;});
  this._visibilityCache.clear();
 }
}

// The frame: straight to the screen on Low; otherwise a half-float,
// multisampled scene buffer, ambient occlusion (Ultra, MAX), bloom on
// tagged lights and luminous signs,
// the speed blur and the tone-mapping output pass.
export class Post {
 constructor(renderer,scene,camera){this.renderer=renderer;this.scene=scene;this.camera=camera;this.composer=null;this.key='';this.size=new THREE.Vector2();this.exposure=new MotionExposure();this.projected=new THREE.Vector3();}
 configure(q){
  const key=[q.post,q.msaa,q.bloom,q.ao].join();if(key===this.key)return;this.key=key;
  for(const pass of this.composer?.passes||[])pass.dispose?.();
  if(!this.composer)this.blur?.dispose();
  this.frame?.dispose();this.frame=null;
  this.composer?.dispose();this.composer=null;this.bloom=null;this.ao=null;
  this.blur=new ShaderPass({...SPEED_BLUR,defines:{PAIRS:q.post?4:2}});
  this.blur.enabled=false;
  if(!q.post){this.blur.renderToScreen=true;return;}
  this.renderer.getSize(this.size);const ratio=this.renderer.getPixelRatio(),w=Math.round(this.size.x*ratio),h=Math.round(this.size.y*ratio);
  const target=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:q.msaa||0});
  const composer=new EffectComposer(this.renderer,target);composer.setPixelRatio(ratio);composer.setSize(this.size.x,this.size.y);
  composer.addPass(new RenderPass(this.scene,this.camera));
  this.lens=new ShaderPass(refraction);composer.addPass(this.lens);
  if(q.bloom){const bloom=new UnrealBloomPass(new THREE.Vector2(w,h),q.bloom*.64,.26,.84);
   // Bloom blurs over the whole frame, so one bad pixel (NaN) would black it
   // out and one sun glint would white it out: drop the first, cap the second
   // (at 8, above every lamp, so lamps keep their glow and glints stay small).
   const high=bloom.materialHighPassFilter;high.fragmentShader=high.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );','vec4 texel = texture2D( tDiffuse, vUv );\n\t\t\ttexel.rgb = ( any( isnan( texel.rgb ) ) || any( isinf( texel.rgb ) ) ) ? vec3( 0.0 ) : min( texel.rgb, vec3( 8.0 ) );');
   // Restrict glow to tagged signs and additive lights, even when the sky
   // and metallic highlights are brighter. Use peak colour for red LEDs.
   high.fragmentShader=high.fragmentShader.replace('float v = luminance( texel.xyz );',
    'float v = max(texel.r,max(texel.g,texel.b))*smoothstep(1.01,1.18,texel.a); texel.a=1.;');
   high.needsUpdate=true;
   composer.addPass(bloom);this.bloom=bloom;}
  if(q.ao){const ao=new SolidAO(this.scene,this.camera,w,h);ao.scaleFactor=q.reflections>=512?.83:.68;ao.output=GTAOPass.OUTPUT.Default;ao.blendIntensity=.79;ao.updateGtaoMaterial({radius:.7,distanceExponent:1.4,thickness:1.2,scale:1,samples:12,distanceFallOff:1,screenSpaceRadius:false});ao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,rings:2,samples:12});
   // The housing casts contact shadows. The scenery reflected inside
   // it must not be darkened by the car roof or the dashboard.
   const mix=ao.blendMaterial;
   for(const name of ['view','aspect','glass0','glass1','glass2'])mix.uniforms[name]=this.blur.uniforms[name];
   mix.fragmentShader=mix.fragmentShader.replace('void main() {',`
    uniform vec4 glass0,glass1,glass2;
    uniform float view,aspect;
    ${GLASS_MASK}
    void main() {
     float shade=view<.5?smoothstep(.0,.009,mirrorGap()):1.;
   `).replace('texel.rgb, intensity)','texel.rgb, intensity*shade)');
   composer.addPass(ao);this.ao=ao;
  }
  composer.addPass(this.blur);
  const output=new OutputPass();
  this.pixel=new THREE.Vector2(1/w,1/h);
  output.uniforms.pixel={value:this.pixel};
  output.uniforms.cloudCover=weatherUniforms.cloudCover;
  output.uniforms.overcastDay=weatherUniforms.overcastDay;
  output.material.fragmentShader=output.material.fragmentShader.replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse;uniform vec2 pixel;uniform float cloudCover,overcastDay;');
  // Reuse the output pass for bounded local contrast and film response.
  // Work on luminance so the edge of a headlight can't tint adjacent paint.
  output.material.fragmentShader=output.material.fragmentShader.replace('gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );',`
   vec3 src=max(vec3(0.),gl_FragColor.rgb);
   vec3 weights=vec3(.2126,.7152,.0722);
   float y=dot(src,weights);

   vec3 blur=.25*(texture2D(tDiffuse,vUv+vec2(pixel.x,0.)).rgb
    +texture2D(tDiffuse,vUv-vec2(pixel.x,0.)).rgb
    +texture2D(tDiffuse,vUv+vec2(0.,pixel.y)).rgb
    +texture2D(tDiffuse,vUv-vec2(0.,pixel.y)).rgb);
   float detail=clamp((y-dot(blur,weights))/(y+.08),-.22,.22);
   src*=1.+.64*detail;
   // Protect specular highlights while preserving coloured material
   // midtones in the HDR buffer before the AgX display transform.
   float chroma=max(src.r,max(src.g,src.b))-min(src.r,min(src.g,src.b));
   float vibrance=mix(.18,.01,cloudCover)*(1.-smoothstep(.18,.85,chroma/(.024+y)));
   src=max(vec3(0.),mix(vec3(dot(src,weights)),src,1.+vibrance));
   vec3 film=AgXToneMapping(src);
   float mid=dot(film,weights);
   float lift=1.-smoothstep(.05,.44,mid);
   vec3 balance=mix(vec3(1.047,1.025,.987),vec3(.92,.993,1.09),lift);
   vec3 graded=mix(vec3(mid),film,1.+mix(.24,.015,cloudCover)*(1.-smoothstep(.26,.8,mid)));
   graded=pow(clamp(graded*balance,0.,1.),vec3(1.02));
   // A gentle toe below mid-grey, neutral whites in the shoulder.
   graded+=.275*graded*(1.-graded)*(2.*graded-1.);
   // Hold lamp colour and the warm reflective road paint while
   // shifting neutral midtones toward cool blue-grey on cloudy days.
   float neutral=1.-smoothstep(.19,.72,chroma/(.02+y));
   vec3 slate=film*mix(vec3(.925,.956,1.035),vec3(.983,.993,1.01),overcastDay);
   slate*=mix(.97,1.,overcastDay)-mix(.16,.107,overcastDay)*(1.-smoothstep(.018,.21,mid));
   graded=mix(graded,slate,cloudCover*(.45+.55*neutral));
   gl_FragColor.rgb=mix(graded,film,smoothstep(.72,.995,mid));
  `);
  composer.addPass(output);
  this.composer=composer;
 }
 setSize(width,height){if(this.composer){this.composer.setPixelRatio(this.renderer.getPixelRatio());this.composer.setSize(width,height);this.pixel.set(1/this.composer.readBuffer.width,1/this.composer.readBuffer.height);}}
 speedBlur(speed,yaw=0,dt=.016,strength=0,view=2){
  const b=this.blur;
  b.enabled=this.exposure.update(speed,yaw,dt,strength);
  b.uniforms.clock.value=(b.uniforms.clock.value+dt)%1024;
  b.uniforms.boost.value=b.uniforms.heat.value=0;
  b.uniforms.forward.value=this.exposure.forward;b.uniforms.turn.value=this.exposure.turn;
  b.uniforms.aspect.value=this.camera.aspect;b.uniforms.view.value=view;
 }
 projectJet(out,world,x,y,z,extent){
  const v=this.projected.set(x,y,z).applyMatrix4(world).project(this.camera);
  const a=(v.x+1)*.5*this.camera.aspect,b=(v.y+1)*.5;
  v.set(x*1.18,y+.08,z+extent).applyMatrix4(world).project(this.camera);
  out.set(a,b,(v.x+1)*.5*this.camera.aspect,(v.y+1)*.5);
 }
 exhaust(body,plume,boost,eye,strength){
  if(!this.blur.enabled||!strength)return;
  const u=this.blur.uniforms;
  u.boost.value=boost*strength;
  if(!this.composer||!plume.active||eye.z<1.85||u.view.value!==2)return;
  body.updateWorldMatrix(true,false);this.camera.updateMatrixWorld();
  const tip=plume.tip;
  const x=Math.abs(tip.x[0]),length=plume.length;
  this.projectJet(u.jetL.value,body.matrixWorld,-x,tip.y,tip.z,length);
  this.projectJet(u.jetR.value,body.matrixWorld, x,tip.y,tip.z,length);
  u.heat.value=plume.intensity*strength;
 }
 render(dt,warm=false){
  const renderer=this.renderer;
  if(this.composer){
   const enabled=this.blur.enabled;
   if(warm)this.blur.enabled=true;
   this.lens.enabled=warm||lensActive()&&this.blur.uniforms.view.value===0;
   this.composer.render(dt);
   this.blur.enabled=enabled;
   return;
  }
  renderer.render(this.scene,this.camera);
  if(!this.blur.enabled&&!warm)return;
  // Low and Balanced need one byte-per-channel copy at the current
  // resolution. The framebuffer is already tone mapped and display encoded.
  const {x:w,y:h}=renderer.getDrawingBufferSize(this.size);
  if(this.frame?.image.width!==w||this.frame.image.height!==h){
   this.frame?.dispose();
   this.frame=new THREE.FramebufferTexture(w,h);
   this.frame.magFilter=this.frame.minFilter=THREE.LinearFilter;
  }
  renderer.copyFramebufferToTexture(this.frame);
  this.blur.render(renderer,null,{texture:this.frame});
 }
}
