import * as T from './assets/three.module.js';

// Reuse the four silhouettes baked from the same trees as the near models.
// These small atlases replace additional scene cameras on lean presets.
function canvas(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 return c.getContext('2d');
}
function stamp(r,g,b){
 const ctx=canvas(64,64),fade=ctx.createRadialGradient(32,32,0,32,32,32);
 const tint='rgba('+r+','+g+','+b+',';
 for(const [radius,alpha] of [[0,1],[.35,.8],[.77,.17],[1,0]])fade.addColorStop(radius,tint+alpha+')');
 ctx.fillStyle=fade;ctx.fillRect(0,0,64,64);
 return ctx.canvas;
}

export function forestImprint(source){
 const atlas=canvas(source.width,source.height);
 atlas.drawImage(source,0,0);
 atlas.globalCompositeOperation='source-in';
 atlas.fillStyle='#00ff00';atlas.fillRect(0,0,source.width,source.height);
 const floor=canvas(768,768),sky=canvas(512,128);
 const shade=new T.CanvasTexture(floor.canvas);
 shade.flipY=false;shade.generateMipmaps=false;shade.minFilter=T.LinearFilter;
 const skyline=new T.CanvasTexture(sky.canvas);
 skyline.wrapS=T.RepeatWrapping;
 const crown=stamp(86,0,0),root=stamp(181,0,0),soft=stamp(0,104,0);
 const width=source.width/3.4,origin=new T.Vector3(Infinity,0,0);
 let cos=0,sin=0,stretch=0;
 function tree(ctx,variant,x,y,w,h){
  const u=variant<2?variant*.6:1.2+(variant-2)*1.1;
  ctx.drawImage(atlas.canvas,u*width,0,(variant<2?.6:1.1)*width,source.height,x,y,w,h);
 }
 return {
  shade,skyline,origin,
  clear(sx,sz){
   floor.setTransform(1,0,0,1,0,0);
   floor.globalCompositeOperation='copy';floor.fillStyle='#000';floor.fillRect(0,0,768,768);
   floor.globalCompositeOperation='lighter';
   const length=Math.hypot(sx,sz);
   cos=length?sz/length:1;sin=length?-sx/length:0;
   stretch=Math.min(2.95,length/.68);
  },
  cast(u,v,h,variant){
   const x=384+4*u,y=384+4*v;
   const r=h*1.72,foot=T.MathUtils.clamp(.57*h,5.4,10.8);
   floor.setTransform(1,0,0,1,x,y);
   floor.drawImage(crown,-r,-r,2*r,2*r);
   floor.drawImage(root,-foot,-foot,2*foot,2*foot);
   // Top of the original image projects down-sun. Blend the soft crown
   // with the branch layer to keep some canopy shadow even at solar noon.
   floor.setTransform(cos,sin,-sin,cos,x,y);
   const w=(variant<2?2.4:4.4)*h;
   const l=h*4*stretch;
   floor.drawImage(soft,-w*.47,l*.68-w*.39,w*.94,w*.78);
   floor.scale(1,-1);
   if(l>.05)tree(floor,variant,-w/2,-l,w,l);
  },
  beginPanorama(at){
   if(origin.distanceToSquared(at)<9)return false;
   origin.copy(at);
   sky.clearRect(0,0,512,128);
   return true;
  },
  reflect(dx,dz,base,h,variant){
   const range=Math.hypot(dx,dz);
   if(range>65||range<1)return;
   const span=512/Math.PI;
   const centre=256+span*.5*Math.atan2(dz,dx);
   const y=85-span*.5*Math.atan2(base,range);
   const top=85-span*.5*Math.atan2(base+h,range);
   const w=span*Math.atan2(h*(variant<2?.3:.55),range);
   const x=centre-.5*w;
   sky.globalAlpha=1-T.MathUtils.smoothstep(range,40,65);
   tree(sky,variant,x,top,w,y-top);
   if(x<0)tree(sky,variant,x+512,top,w,y-top);
   if(x+w>512)tree(sky,variant,x-512,top,w,y-top);
  },
  dispose(){shade.dispose();skyline.dispose();}
 };
}
