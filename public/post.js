import * as THREE from 'three';
import {EffectComposer} from './assets/jsm/postprocessing/EffectComposer.js';
import {RenderPass} from './assets/jsm/postprocessing/RenderPass.js';
import {UnrealBloomPass} from './assets/jsm/postprocessing/UnrealBloomPass.js';
import {GTAOPass} from './assets/jsm/postprocessing/GTAOPass.js';
import {OutputPass} from './assets/jsm/postprocessing/OutputPass.js';

// The frame: straight to the screen on Low; otherwise a half-float,
// multisampled scene buffer, ambient occlusion (Ultra, MAX), bloom on
// everything brighter than white (lamps, headlights, tail lights, windows)
// and the tone-mapping output pass.
export class Post {
 constructor(renderer,scene,camera){this.renderer=renderer;this.scene=scene;this.camera=camera;this.composer=null;this.key='';this.size=new THREE.Vector2();}
 configure(q){
  const key=[q.post,q.msaa,q.bloom,q.ao].join();if(key===this.key)return;this.key=key;
  this.composer?.dispose?.();this.composer=null;this.bloom=null;this.ao=null;
  if(!q.post)return;
  this.renderer.getSize(this.size);const ratio=this.renderer.getPixelRatio(),w=Math.round(this.size.x*ratio),h=Math.round(this.size.y*ratio);
  const target=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:q.msaa||0});
  const composer=new EffectComposer(this.renderer,target);composer.setPixelRatio(ratio);composer.setSize(this.size.x,this.size.y);
  composer.addPass(new RenderPass(this.scene,this.camera));
  if(q.ao){const ao=new GTAOPass(this.scene,this.camera,w,h);ao.output=GTAOPass.OUTPUT.Default;ao.blendIntensity=.85;ao.updateGtaoMaterial({radius:.7,distanceExponent:1.4,thickness:1.2,scale:1,samples:12,distanceFallOff:1,screenSpaceRadius:false});ao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,rings:2,samples:12});composer.addPass(ao);this.ao=ao;}
  if(q.bloom){const bloom=new UnrealBloomPass(new THREE.Vector2(w,h),q.bloom,.55,1.05);
   // Bloom blurs over the whole frame, so one bad pixel (NaN) would black it
   // out and one sun glint would white it out: drop the first, cap the second.
   const high=bloom.materialHighPassFilter;high.fragmentShader=high.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );','vec4 texel = texture2D( tDiffuse, vUv );\n\t\t\ttexel.rgb = ( any( isnan( texel.rgb ) ) || any( isinf( texel.rgb ) ) ) ? vec3( 0.0 ) : min( texel.rgb, vec3( 24.0 ) );');high.needsUpdate=true;
   composer.addPass(bloom);this.bloom=bloom;}
  composer.addPass(new OutputPass());
  this.composer=composer;
 }
 setSize(width,height){if(this.composer){this.composer.setPixelRatio(this.renderer.getPixelRatio());this.composer.setSize(width,height);}}
 render(dt){if(this.composer)this.composer.render(dt);else this.renderer.render(this.scene,this.camera);}
}
