import * as THREE from 'three';
import {EffectComposer} from './assets/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from './assets/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from './assets/jsm/postprocessing/UnrealBloomPass.js';
import {GTAOPass} from './assets/jsm/postprocessing/GTAOPass.js';
import {OutputPass} from './assets/jsm/postprocessing/OutputPass.js';
import {ShaderPass} from './assets/jsm/postprocessing/ShaderPass.js';

// Speed blur: the edges of the frame streak toward the point the road runs
// to (centre, in uv), more the further out and the faster the car goes; the
// middle, where the car and the road ahead are, stays sharp.
const SPEED_BLUR={
 uniforms:{tDiffuse:{value:null},amount:{value:0},centre:{value:new THREE.Vector2(.5,.56)},aspect:{value:16/9}},
 vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;uniform float amount,aspect;uniform vec2 centre;varying vec2 vUv;
  void main(){
   vec2 d=vUv-centre;float edge=smoothstep(.2,.8,length(d*vec2(aspect,1.)))*amount;vec4 c=texture2D(tDiffuse,vUv);
   if(edge>.002){vec2 step=d*edge*.018;for(int i=1;i<8;i++)c+=texture2D(tDiffuse,vUv-step*float(i));c/=8.;}
   gl_FragColor=c;
  }`
};

// The frame: straight to the screen on Low; otherwise a half-float,
// multisampled scene buffer, ambient occlusion (Ultra, MAX), bloom on
// everything brighter than white (lamps, headlights, tail lights, windows),
// the speed blur and the tone-mapping output pass.
export class Post {
 constructor(renderer,scene,camera){this.renderer=renderer;this.scene=scene;this.camera=camera;this.composer=null;this.key='';this.size=new THREE.Vector2();}
 configure(q){
  const key=[q.post,q.msaa,q.bloom,q.ao].join();if(key===this.key)return;this.key=key;
  this.composer?.dispose?.();this.composer=null;this.bloom=null;this.ao=null;this.blur=null;
  if(!q.post)return;
  this.renderer.getSize(this.size);const ratio=this.renderer.getPixelRatio(),w=Math.round(this.size.x*ratio),h=Math.round(this.size.y*ratio);
  const target=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:q.msaa||0});
  const composer=new EffectComposer(this.renderer,target);composer.setPixelRatio(ratio);composer.setSize(this.size.x,this.size.y);
  composer.addPass(new RenderPass(this.scene,this.camera));
  if(q.ao){const ao=new GTAOPass(this.scene,this.camera,w,h);ao.output=GTAOPass.OUTPUT.Default;ao.blendIntensity=.85;ao.updateGtaoMaterial({radius:.7,distanceExponent:1.4,thickness:1.2,scale:1,samples:12,distanceFallOff:1,screenSpaceRadius:false});ao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,rings:2,samples:12});composer.addPass(ao);this.ao=ao;}
  if(q.bloom){const bloom=new UnrealBloomPass(new THREE.Vector2(w,h),q.bloom,.55,1.05);
   // Bloom blurs over the whole frame, so one bad pixel (NaN) would black it
   // out and one sun glint would white it out: drop the first, cap the second
   // (at 8, above every lamp, so lamps keep their glow and glints stay small).
   const high=bloom.materialHighPassFilter;high.fragmentShader=high.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );','vec4 texel = texture2D( tDiffuse, vUv );\n\t\t\ttexel.rgb = ( any( isnan( texel.rgb ) ) || any( isinf( texel.rgb ) ) ) ? vec3( 0.0 ) : min( texel.rgb, vec3( 8.0 ) );');high.needsUpdate=true;
   composer.addPass(bloom);this.bloom=bloom;}
  const blur=new ShaderPass(SPEED_BLUR);blur.enabled=false;composer.addPass(blur);this.blur=blur;
  composer.addPass(new OutputPass());
  this.composer=composer;
 }
 setSize(width,height){if(this.composer){this.composer.setPixelRatio(this.renderer.getPixelRatio());this.composer.setSize(width,height);}}
 // How much the edges streak (0 to 1); off (no cost) when still.
 speedBlur(amount){const b=this.blur;if(!b)return;b.enabled=amount>.01;b.uniforms.amount.value=amount;b.uniforms.aspect.value=this.size.x/Math.max(1,this.size.y);}
 render(dt){if(this.composer)this.composer.render(dt);else this.renderer.render(this.scene,this.camera);}
}
