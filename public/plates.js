import * as THREE from './assets/three.module.js';
import {drawPlate,cleanPlate,PLATE_STYLES} from './garage.js';
import {patch} from './material-patch.js';

// Number plates for every car on the road.
//
// Cars whose models came without a plate get plate faces of their own
// (PLATE_MOUNTS, in each model's frame: front towards -z, x to the right, y
// up): a US plate, 305 x 152 mm, 6 mm proud of the bumper, leaning and bowed
// with it. Traffic draws every plate from one atlas: made-up plates for the
// traffic and the race rivals, and each other driver's own plate, the text
// and style they chose in their garage.
export const PLATE_SIZE=Object.freeze([.305,.152]);
// y: the plate's centre height; z: [bottom, top] edge, from the bumper's
// lean; facing: -1 at the front (faces -z), 1 at the back; bow: how far the
// ends sit back towards the car, following a curved bumper.
const mount=(y,z,facing,bow=0)=>Object.freeze({x:0,y,z:Object.freeze(z),facing,bow});
export const PLATE_MOUNTS=Object.freeze({
 hatch:Object.freeze([mount(.515,[-2.192,-2.192],-1,.02),mount(.84,[2.134,2.125],1)]),     // the bumper's plate panel; the tailgate's recess
 pickup:Object.freeze([mount(.56,[-2.911,-2.935],-1,.005),mount(.57,[2.9,2.9],1)]),       // the chrome bumpers (the notch at the back)
 p1:Object.freeze([mount(.375,[-2.25,-2.25],-1,.012),mount(.375,[2.218,2.24],1,.005)])    // the nose under the badge; the panel under the tail lamps
});
// (The semis came with plates of their own, in their texture: the tractor's on
// its front bumper, the trailer's pair on the back. They keep those.)

// A plate's face: a strip across its width (texture u from the left edge as
// you look at it to the right, v from the top down, as glTF has them), facing
// out from the car.
export function plateFace({x=0,y,z:[bottom,top],facing,bow=0},[w,h]=PLATE_SIZE,segments=6){
 const position=[],uv=[],index=[];
 for(let i=0;i<=segments;i++){
  const t=i/segments,px=x+facing*(t-.5)*w,back=-facing*bow*(2*t-1)**2;
  position.push(px,y+h/2,top+back, px,y-h/2,bottom+back);uv.push(t,0,t,1);
  if(i<segments){const a=i*2,b=a+1,c=a+2,d=a+3;index.push(a,b,d,a,d,c);}
 }
 return {position,uv,index};
}
export function plateGeometry(m,size=PLATE_SIZE){
 const f=plateFace(m,size),g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(f.position,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(f.uv,2));g.setIndex(f.index);g.computeVertexNormals();
 return g;
}
// The plates of a car whose model has none, as meshes with a plate material
// of their own (the garage draws the driver's plate on it).
export function plateMeshes(mounts,name='Number plate'){
 const material=new THREE.MeshStandardMaterial({name,color:'#ffffff',roughness:.5,metalness:0});
 return mounts.map((m,i)=>{const mesh=new THREE.Mesh(plateGeometry(m),material);mesh.name=name+(m.facing<0?' (front)':' (rear)');mesh.userData.plateMount=i;return mesh;});
}

// The atlas: 2,048 x 1,024, eight plates across. Plate slot i is drawn in
// two shapes: tall (the US plate, 2:1, 256 x 128, five rows at the top) and
// wide (4:1, 256 x 64, five rows below, for the M4's rear plate). Slots 0-19
// are the traffic's plates, 20-39 other drivers' own.
export const ATLAS=Object.freeze({width:2048,height:1024,columns:8,cell:256,tall:128,wide:64,wideTop:640,slots:40,traffic:20});
export function plateCell(slot,wide=false){
 const col=slot%ATLAS.columns,row=Math.floor(slot/ATLAS.columns);
 return wide?{x:col*ATLAS.cell,y:ATLAS.wideTop+row*ATLAS.wide,w:ATLAS.cell,h:ATLAS.wide}:{x:col*ATLAS.cell,y:row*ATLAS.tall,w:ATLAS.cell,h:ATLAS.tall};
}
// Made-up plates: three letters and four digits, a few personalised ones, a
// fifth of them black; the same twenty every time.
const VANITY=['GO FAST','LATE APX','WEAVE','HWY 61','4 LANES','TORQUE','REDLINE','OVRTAKE'];
export const TRAFFIC_PLATES=Object.freeze(Array.from({length:ATLAS.traffic},(_,i)=>{
 let seed=(i+1)*2654435761>>>0;const next=n=>{seed=(Math.imul(seed^seed>>>15,2246822519)+0x9e3779b9)>>>0;seed=(seed^seed>>>13)>>>0;return seed%n;};
 for(let k=0;k<4;k++)next(1);   // stir the seed: the first draws after it barely differ
 const letters='ABCDEFGHJKLMNPRSTVWXYZ',text=i%7===5?VANITY[Math.floor(i/7)%VANITY.length]:Array.from({length:3},()=>letters[next(letters.length)]).join('')+' '+String(1000+next(9000));
 return Object.freeze({text:cleanPlate(text).trim(),style:i%5===3?'black':'white'});
}));
// A car's slot: other drivers (t.plate, their own text) get one of their own
// while they are about; everyone else a traffic plate picked by their id.
// The atlas's texture: read top-down, as the plate material maps it.
const atlasTexture=canvas=>{const t=new THREE.CanvasTexture(canvas);t.flipY=false;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;};
const hash=s=>{let h=2166136261;for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0;};
export class PlateAtlas{
 constructor({makeCanvas=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h}),makeTexture=atlasTexture}={}){
  this.canvas=makeCanvas(ATLAS.width,ATLAS.height);this.texture=makeTexture(this.canvas);
  this.drivers=new Map();this.clock=0;this.draw();
 }
 // Draws every plate again (once the plate font has loaded, say).
 draw(){
  const ctx=this.canvas.getContext('2d');ctx.fillStyle=PLATE_STYLES.white.ground;ctx.fillRect(0,0,ATLAS.width,ATLAS.height);
  TRAFFIC_PLATES.forEach((p,i)=>this.drawSlot(ctx,i,p));
  for(const d of this.drivers.values())this.drawSlot(ctx,d.slot,d);
  this.texture.needsUpdate=true;
 }
 drawSlot(ctx,slot,{text,style}){for(const wide of [false,true]){const c=plateCell(slot,wide);drawPlate(ctx,{x:c.x,y:c.y,w:c.w,h:c.h,text,style});}}
 slotFor(t){
  if(typeof t.plate!=='string')return hash(t.id)%ATLAS.traffic;
  const text=cleanPlate(t.plate).trim(),style=Object.hasOwn(PLATE_STYLES,t.plateStyle)?t.plateStyle:'white';let d=this.drivers.get(t.id);
  if(!d){const used=new Set([...this.drivers.values()].map(o=>o.slot));let slot=-1;for(let s=ATLAS.traffic;s<ATLAS.slots;s++)if(!used.has(s)){slot=s;break;}
   // Every driver slot taken: the one seen longest ago gives way.
   if(slot<0){const [id,oldest]=[...this.drivers.entries()].sort((a,b)=>a[1].seen-b[1].seen)[0];this.drivers.delete(id);slot=oldest.slot;}
   d={slot,text:null,style:null,seen:0};this.drivers.set(t.id,d);}
  d.seen=++this.clock;
  if(d.text!==text||d.style!==style){d.text=text;d.style=style;this.drawSlot(this.canvas.getContext('2d'),d.slot,d);this.texture.needsUpdate=true;}
  return d.slot;
 }
}

// The traffic's plate material: the atlas, at the slot each instance carries
// (aPlate). band: where the plate's face sits in the model's texture
// coordinates [u0, v0, u1, v1] (as for the garage); wide: the 4:1 shape.
export function plateMaterial(atlas,{band=[0,0,1,1],wide=false}={}){
 const m=new THREE.MeshStandardMaterial({name:'Traffic plate',map:atlas.texture,emissiveMap:atlas.texture,emissive:'#ffffff',emissiveIntensity:.12,roughness:.5,metalness:0});
 const plateBand=new THREE.Vector4(...band),plateWide=wide?1:0;
 return patch(m,'plate-atlas',shader=>{
  shader.uniforms.plateBand={value:plateBand};shader.uniforms.plateWide={value:plateWide};
  shader.vertexShader='#ifdef USE_INSTANCING\nattribute float aPlate;\n#endif\nuniform vec4 plateBand;uniform float plateWide;\n'+shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
#ifdef USE_INSTANCING
 {vec2 face=clamp((uv-plateBand.xy)/(plateBand.zw-plateBand.xy),0.,1.);float col=mod(aPlate,${ATLAS.columns}.),row=floor(aPlate/${ATLAS.columns}.+.01);
  float h=plateWide>.5?${ATLAS.wide}.:${ATLAS.tall}.;vec2 origin=vec2(col*${ATLAS.cell}.,(plateWide>.5?${ATLAS.wideTop}.:0.)+row*h);
  vec2 atlasUv=(origin+1.+face*(vec2(${ATLAS.cell}.,h)-2.))/vec2(${ATLAS.width}.,${ATLAS.height}.);
  #ifdef USE_MAP
  vMapUv=atlasUv;
  #endif
  #ifdef USE_EMISSIVEMAP
  vEmissiveMapUv=atlasUv;
  #endif
 }
#endif`);
 });
}
