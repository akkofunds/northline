// Graphics presets. Low runs without the HDR effects and with the nearest
// city only; Balanced adds bloom on the lamps and MSAA; High adds real lights
// at the nearest street lamps and sharper shadows; Ultra adds ambient
// occlusion; MAX renders at one and a half times the screen resolution with
// wet, reflective roads, for a fast desktop GPU. Towers: the modelled glass
// out to towerGlass metres (boxes beyond), frames out to towerFrames;
// reflections: the size of the city reflection probe in the tower glass (0: sky only).
// dynamic (Low): the lowest share of the resolution dynamic resolution may
// drop to when the frame rate falls (see DynamicResolution).
export const QUALITY=Object.freeze({
 low:Object.freeze({label:'Low',pixelRatio:1,scale:1,shadows:0,post:false,msaa:0,bloom:0,ao:false,traffic:110,trafficRange:560,worldRange:1500,cityRange:2400,outerCity:false,lampLights:0,headlights:false,lowCar:true,wet:0,glow:1,towerGlass:750,towerFrames:200,reflections:0,dynamic:.6}),
 balanced:Object.freeze({label:'Balanced',pixelRatio:1.25,scale:1,shadows:1024,post:true,msaa:4,bloom:.6,ao:false,traffic:140,trafficRange:820,worldRange:2600,cityRange:4200,outerCity:true,lampLights:0,headlights:true,lowCar:false,wet:0,glow:1,towerGlass:1400,towerFrames:450,reflections:0}),
 high:Object.freeze({label:'High',pixelRatio:1.5,scale:1,shadows:2048,post:true,msaa:4,bloom:.7,ao:false,traffic:160,trafficRange:1000,worldRange:3600,cityRange:6000,outerCity:true,lampLights:4,headlights:true,lowCar:false,wet:0,glow:1,towerGlass:2200,towerFrames:800,reflections:128}),
 ultra:Object.freeze({label:'Ultra',pixelRatio:2,scale:1,shadows:4096,post:true,msaa:4,bloom:.75,ao:true,traffic:180,trafficRange:1100,worldRange:5000,cityRange:9000,outerCity:true,lampLights:6,headlights:true,lowCar:false,wet:.15,glow:1,towerGlass:3600,towerFrames:1200,reflections:256}),
 max:Object.freeze({label:'MAX',pixelRatio:2,scale:1.5,shadows:4096,post:true,msaa:4,bloom:.8,ao:true,traffic:190,trafficRange:1100,worldRange:8000,cityRange:12000,outerCity:true,lampLights:8,headlights:true,lowCar:false,wet:.55,glow:1,towerGlass:5000,towerFrames:1800,reflections:512})
});
export const QUALITY_NAMES=Object.freeze(Object.keys(QUALITY));
// Pixel ratio a preset renders at on this screen.
export const renderScale=(q,devicePixelRatio=1)=>Math.min(devicePixelRatio,q.pixelRatio)*q.scale;

// Dynamic resolution. Weak GPUs (a Chromebook's) spend most of each frame
// shading pixels, so when the frame rate falls the render scale drops and the
// browser stretches the smaller image to the window. Every `every` seconds of
// play: below `low` fps the scale drops to where the frame rate would reach
// `target` if the frame time went with the number of pixels (at most 15% at a
// time, never below min); after `patience` windows in a row above `high` fps
// it climbs back 5%. A drop soon after a climb doubles the patience (up to
// 16 windows), so the scale settles instead of hunting. The scale moves in
// steps of 2.5%. Frames over half a second (a hidden tab, a stall) do not count.
export class DynamicResolution{
 constructor({min=.6,target=58,low=50,high=57,every=.6,patience=3}={}){Object.assign(this,{min,target,low,high,every,basePatience:patience});this.reset();}
 reset(min=this.min){this.min=min;this.scale=1;this.time=0;this.frames=0;this.calm=0;this.patience=this.basePatience;this.sinceClimb=1e9;}
 // dt: seconds since the last frame. Returns the new scale when it changes, else 0.
 update(dt){
  if(!(dt>0)||dt>.5)return 0;
  this.time+=dt;this.frames++;if(this.time<this.every)return 0;
  const fps=this.frames/this.time;this.time=0;this.frames=0;this.sinceClimb++;let next=this.scale;
  if(fps<this.low){
   this.calm=0;if(this.sinceClimb<=2)this.patience=Math.min(16,this.patience*2);
   next=Math.max(this.min,this.scale*Math.max(.85,Math.sqrt(fps/this.target)));
  }else if(fps>this.high){if(++this.calm>=this.patience){this.calm=0;this.sinceClimb=0;next=Math.min(1,this.scale*1.05);}}
  else this.calm=0;
  next=Math.min(1,Math.max(this.min,Math.round(next*40)/40));
  if(next===this.scale)return 0;this.scale=next;return next;
 }
}

// Approximate the distance travelled during one camera exposure. Filter
// frame times so a single slow frame doesn't flash a long streak on screen.
export class MotionExposure{
 constructor(){this.interval=1/60;this.forward=0;this.turn=0;}
 update(speed,yaw,dt,strength){
  this.interval+=(Math.min(.05,dt)-this.interval)*(1-Math.exp(-dt*5));
  const moving=Math.max(0,Math.min(1,(speed-3)/15));
  const shutter=strength*moving*(.35+this.interval*24);
  this.forward=shutter*Math.min(1,speed/58);
  this.turn=shutter*Math.max(-1,Math.min(1,yaw/.85));
  return this.forward>.008||Math.abs(this.turn)>.008;
 }
}
