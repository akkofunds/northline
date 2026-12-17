import * as THREE from 'three';
import {EffectComposer} from './assets/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from './assets/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from './assets/jsm/postprocessing/UnrealBloomPass.js';
import {GTAOPass} from './assets/jsm/postprocessing/GTAOPass.js';
import {OutputPass} from './assets/jsm/postprocessing/OutputPass.js';
import {ShaderPass} from './assets/jsm/postprocessing/ShaderPass.js';

import {MotionExposure} from './performance.js';

// A short, symmetric shutter sweep. Perspective motion grows toward
// the road edges, with a sideways component when the car rotates.
// The HUD is rendered separately in HTML. No previous-frame ghosting.
const SPEED_BLUR={
 uniforms:{tDiffuse:{value:null},forward:{value:0},turn:{value:0},aspect:{value:16/9},view:{value:2}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;uniform float forward,turn,aspect,view;varying vec2 vUv;
  void main(){
   vec4 c=texture2D(tDiffuse,vUv);
   vec2 d=vUv-vec2(.5,.56);
   float edge=smoothstep(.13,.74,length(d*vec2(min(2.,aspect),1.)));
   // Keep the chase car, bonnet and dashboard inside the sharp zone.
   vec2 car=(vUv-vec2(.5,.32))*vec2(aspect,.93);
   if(view>1.5)edge*=smoothstep(.24,.44,length(car));
   else {
    edge*=smoothstep(.30,.49,vUv.y);
    if(view<.5)edge*=1.-smoothstep(.29,.47,abs(d.x));
   }
   vec2 span=edge*(d*forward*.031-vec2(.012*turn/aspect,0.));
   if(dot(span,span)>.00000015){
    for(int i=1;i<=PAIRS;i++){
     vec2 offset=span*(float(i)/float(PAIRS));
     c+=texture2D(tDiffuse,vUv+offset)+texture2D(tDiffuse,vUv-offset);
    }
    c/=float(2*PAIRS+1);
   }
   gl_FragColor=c;
  }`
};

// The frame: straight to the screen on Low; otherwise a half-float,
// multisampled scene buffer, ambient occlusion (Ultra, MAX), bloom on
// tagged lights and luminous signs,
// the speed blur and the tone-mapping output pass.
export class Post {
 constructor(renderer,scene,camera){this.renderer=renderer;this.scene=scene;this.camera=camera;this.composer=null;this.key='';this.size=new THREE.Vector2();this.exposure=new MotionExposure();}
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
  if(q.ao){const ao=new GTAOPass(this.scene,this.camera,w,h);ao.output=GTAOPass.OUTPUT.Default;ao.blendIntensity=.85;ao.updateGtaoMaterial({radius:.7,distanceExponent:1.4,thickness:1.2,scale:1,samples:12,distanceFallOff:1,screenSpaceRadius:false});ao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,rings:2,samples:12});composer.addPass(ao);this.ao=ao;}
  composer.addPass(this.blur);
  const output=new OutputPass();
  // Restore a little midtone colour after the AgX shoulder compresses bright paint.
  output.material.fragmentShader=output.material.fragmentShader.replace('gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );',
   'vec3 mapped=AgXToneMapping(gl_FragColor.rgb); gl_FragColor.rgb=pow(clamp(mix(vec3(dot(mapped,vec3(.2126,.7152,.0722))),mapped,1.13),0.,1.),vec3(1.09));');
  composer.addPass(output);
  this.composer=composer;
 }
 setSize(width,height){if(this.composer){this.composer.setPixelRatio(this.renderer.getPixelRatio());this.composer.setSize(width,height);}}
 speedBlur(speed,yaw=0,dt=.016,strength=0,view=2){
  const b=this.blur;
  b.enabled=this.exposure.update(speed,yaw,dt,strength);
  b.uniforms.forward.value=this.exposure.forward;b.uniforms.turn.value=this.exposure.turn;
  b.uniforms.aspect.value=this.camera.aspect;b.uniforms.view.value=view;
 }
 render(dt,warm=false){
  const renderer=this.renderer;
  if(this.composer){
   const enabled=this.blur.enabled;
   if(warm)this.blur.enabled=true;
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
