import * as THREE from './assets/three.module.js';
import {patch} from './material-patch.js';
// Every vehicle's lamps are its own: the faces of each model's lenses (tail
// lamps, indicators, headlights, the M4's light guides and light blades),
// picked by where they sit and which part of the texture they show, cut to
// the lens and lifted a few millimetres so they never fight the body for
// depth. Nothing is added to the model: an unlit lamp looks exactly like the
// model, a lit one adds its light on top (additive), so the lens keeps its
// texture by day and glows at night.

// What a lamp face does.
// tail: dim red at night, bright when braking. signal: amber, flashing on its
// side, sweeping from the inner end to the outer end (sequential). head: white
// headlight (a faint DRL by day). drl: a steady amber light guide that flashes
// on its side when indicating (the M4's front light guides). stopTurn: a red
// tail and brake lamp that flashes as the turn signal (US style). park: an
// amber parking lamp, lit at night, flashing when indicating. reverse: white
// when reversing. stop: a brake lamp only, dark until the brakes go on (a
// third brake lamp). blade: a white running light that flashes amber on its
// side when indicating (the P1's eyebrows).
export const LAMP=Object.freeze({tail:0,signal:1,head:2,drl:3,stopTurn:4,park:5,reverse:6,stop:7,blade:8});
// How much of a face glows, read from its texel: lens (all of it, with the
// lens texture's structure), red (the red parts only), bright (the bright
// parts only), flat (all of it, evenly).
export const MASK=Object.freeze({lens:0,red:1,bright:2,flat:3});
// Flashing: 0.7 s cycle (86 a minute), lit for 0.38 s; sequential lamps fill
// from the inner end in the first 0.24 s of each flash.
export const BLINK=Object.freeze({period:.7,on:.38,sweep:.24});
export function blink(clock,start){const t=Math.max(0,clock-start)%BLINK.period;return {on:t<BLINK.on,sweep:Math.min(1,t/BLINK.sweep),t};}
// The player's turn signal stalk: press a side to signal, press it again to
// cancel. It cancels itself like a real one: after a lane change that way
// (the car has moved 2.6 m across and runs straight again) or when the
// steering wheel comes back from a turn that way. x: across the road (right
// is positive), psi: heading to the road, hand: steering wheel (-1 to 1).
export class TurnSignal{
 constructor(){this.side=0;this.start=0;this.from=0;this.turned=false;}
 press(side,clock,x=0){if(this.side===side){this.side=0;return this;}this.side=side;this.start=clock;this.from=x;this.turned=false;return this;}
 update({x=0,psi=0,hand=0}={}){
  if(!this.side)return this.side;
  if((x-this.from)*this.side>2.6&&Math.abs(psi)<.03)this.side=0;
  else if(hand*this.side>.45)this.turned=true;
  else if(this.turned&&Math.abs(hand)<.08)this.side=0;
  return this.side;
 }
}
// Lamps that flash with the turn signal.
export const flashes=role=>role===LAMP.signal||role===LAMP.drl||role===LAMP.stopTurn||role===LAMP.park||role===LAMP.blade;

// Keep the part of a polygon where f(vertex) >= 0 (Sutherland-Hodgman);
// vertices are [x,y,z, nx,ny,nz, u,v].
export function clipPolygon(poly,f){
 const out=[];
 for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],fa=f(a),fb=f(b);
  if(fa>=0)out.push(a);
  if((fa>=0)!==(fb>=0)){const t=fa/(fa-fb);out.push(a.map((v,k)=>v+(b[k]-v)*t));}}
 return out;
}
const area=poly=>{let s=0;for(let i=1;i+1<poly.length;i++){const a=poly[0],b=poly[i],c=poly[i+1];
 const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
 s+=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/2;}return s;};

// The polygons of one lamp. geometry: in the vehicle's frame (x right, y up,
// z back). test(c, uv, n): which faces (centroid, UV centroid, face normal);
// test(c, uv, n, face): which faces (centroid, UV centroid, face normal, the
// face's vertices [x,y,z, nx,ny,nz, u,v]); rect: [u0,v0,u1,v1] cuts faces to
// that part of the texture; clip: extra cuts, functions of a vertex kept
// where >= 0. Faces are kept by their UVs
// as stored (no wrapping), so a rect only ever matches the lens it names.
export function lampPolygons(geometry,{test=()=>true,rect=null,overlap=false,clip=[]}={}){
 const p=geometry.attributes.position,n=geometry.attributes.normal,uv=geometry.attributes.uv,index=geometry.index,out=[];
 const count=index?index.count:p.count,c={x:0,y:0,z:0},t={u:0,v:0},fn={x:0,y:0,z:0};
 for(let i=0;i<count;i+=3){
  const ids=[0,1,2].map(j=>index?index.getX(i+j):i+j);
  const poly=ids.map(j=>[p.getX(j),p.getY(j),p.getZ(j),n?n.getX(j):0,n?n.getY(j):0,n?n.getZ(j):0,uv?uv.getX(j):0,uv?uv.getY(j):0]);
  c.x=(poly[0][0]+poly[1][0]+poly[2][0])/3;c.y=(poly[0][1]+poly[1][1]+poly[2][1])/3;c.z=(poly[0][2]+poly[1][2]+poly[2][2])/3;
  t.u=(poly[0][6]+poly[1][6]+poly[2][6])/3;t.v=(poly[0][7]+poly[1][7]+poly[2][7])/3;
  const ux=poly[1][0]-poly[0][0],uy=poly[1][1]-poly[0][1],uz=poly[1][2]-poly[0][2],vx=poly[2][0]-poly[0][0],vy=poly[2][1]-poly[0][1],vz=poly[2][2]-poly[0][2];
  fn.x=uy*vz-uz*vy;fn.y=uz*vx-ux*vz;fn.z=ux*vy-uy*vx;const l=Math.hypot(fn.x,fn.y,fn.z)||1;fn.x/=l;fn.y/=l;fn.z/=l;
  // Faces without normals are lifted along their own normal.
  if(!n)for(const q of poly){q[3]=fn.x;q[4]=fn.y;q[5]=fn.z;}
  if(!test(c,t,fn,poly))continue;
  // A face belongs to the lens its UV centre is in (overlap: any face that
  // reaches into the rect, for big faces that carry a small lens).
  if(rect&&!overlap&&!(t.u>=rect[0]&&t.u<=rect[2]&&t.v>=rect[1]&&t.v<=rect[3]))continue;
  let cut=poly;
  if(rect){const [u0,v0,u1,v1]=rect;for(const f of [q=>q[6]-u0,q=>u1-q[6],q=>q[7]-v0,q=>v1-q[7]]){cut=clipPolygon(cut,f);if(cut.length<3)break;}}
  for(const f of clip){if(cut.length<3)break;cut=clipPolygon(cut,f);}
  if(cut.length>=3&&area(cut)>1e-9)out.push(cut);
 }
 return out;
}

// Merge lamps into one geometry. lamps: [{polygons, role, mask, outer:{role,
// at}, sequential}]: each lamp is split by side (left, right, or centre for
// lamps across the middle) and, with outer, cut at a fraction of its width
// into an inner lamp (role) and an outer one (outer.role). Each vertex carries aLampPart:
// role, side (-1 left, 1 right, 0 centre), seq (sequential lamps: 0 at the
// inner end, 1 at the outer end; 0 for the others) and mask. Returns the geometry and the glow points
// (where each lamp is, which way it faces and how big it is).
export function buildLamps(lamps,{lift=.004,uv=null}={}){
 const pos=[],nor=[],uvs=[],part=[],glows=[];
 for(const lamp of lamps){
  const bySide=new Map();
  for(const poly of lamp.polygons){
   let cx=0;for(const q of poly)cx+=q[0]/poly.length;
   const side=Math.abs(cx)<.1?0:Math.sign(cx);if(!bySide.has(side))bySide.set(side,[]);bySide.get(side).push(poly);
  }
  for(const [side,polys] of bySide){
   let lo=Infinity,hi=-Infinity;for(const poly of polys)for(const q of poly){const ax=Math.abs(q[0]);lo=Math.min(lo,ax);hi=Math.max(hi,ax);}
   const width=hi-lo,pieces=[];
   if(lamp.outer&&side!==0&&width>.02){const at=lo+width*lamp.outer.at;
    for(const poly of polys){const inner=clipPolygon(poly,q=>at-Math.abs(q[0])),outer=clipPolygon(poly,q=>Math.abs(q[0])-at);
     if(inner.length>=3&&area(inner)>1e-9)pieces.push([inner,lamp.role]);if(outer.length>=3&&area(outer)>1e-9)pieces.push([outer,lamp.outer.role]);}}
   else for(const poly of polys)pieces.push([poly,lamp.role]);
   const sums=new Map();
   for(const [poly,role] of pieces){
    const a=area(poly);
    for(let i=1;i+1<poly.length;i++)for(const q of [poly[0],poly[i],poly[i+1]]){
     const nl=Math.hypot(q[3],q[4],q[5])||1;
     pos.push(q[0]+q[3]/nl*lift,q[1]+q[4]/nl*lift,q[2]+q[5]/nl*lift);nor.push(q[3]/nl,q[4]/nl,q[5]/nl);
     uvs.push(uv?uv[0]:q[6],uv?uv[1]:q[7]);part.push(role,side,lamp.sequential&&width>.02?(Math.abs(q[0])-lo)/width:0,lamp.mask??MASK.lens);
    }
    // Glow points: one per lamp, side and role, at the lit area's centre.
    let s=sums.get(role);if(!s){s={a:0,x:0,y:0,z:0,min:[Infinity,Infinity,Infinity],max:[-Infinity,-Infinity,-Infinity]};sums.set(role,s);}
    let cx=0,cy=0,cz=0;for(const q of poly){cx+=q[0]/poly.length;cy+=q[1]/poly.length;cz+=q[2]/poly.length;for(let k=0;k<3;k++){s.min[k]=Math.min(s.min[k],q[k]);s.max[k]=Math.max(s.max[k],q[k]);}}
    s.a+=a;s.x+=cx*a;s.y+=cy*a;s.z+=cz*a;
   }
   for(const [role,s] of sums)if(s.a>0){const ext=Math.hypot(s.max[0]-s.min[0],s.max[1]-s.min[1]);
    glows.push({role,side,pos:[s.x/s.a,s.y/s.a,s.z/s.a],dir:[0,0,s.z>0?1:-1],size:Math.max(.16,Math.min(.46,ext*.75))});}
  }
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));g.setAttribute('aLampPart',new THREE.Float32BufferAttribute(part,4));
 g.computeBoundingBox();g.computeBoundingSphere();
 return {geometry:g,glows};
}
// Split a lamp geometry by role: the steady lamps (drawn for every vehicle)
// and the indicators that are dark unless flashing (drawn only for vehicles
// that are indicating).
export function splitLamps(geometry,test){
 const part=geometry.attributes.aLampPart,keep=[[],[]];
 for(let i=0;i<part.count;i+=3)keep[test(part.getX(i))?1:0].push(i,i+1,i+2);
 return keep.map(ids=>{if(!ids.length)return null;const g=geometry.clone();g.setIndex(ids);const out=g.toNonIndexed();g.dispose();out.computeBoundingSphere();return out;});
}

// Shared lamp light: the clock the flashing runs on, the night level (0 by
// day, 1 at night), fog and the lamp colours (linear, above 1 for bloom).
export const lampUniforms={
 lampClock:{value:0},lampNight:{value:0},lampFog:{value:0},
 lampTail:{value:new THREE.Color().setRGB(.55,.012,.006)},lampBrake:{value:new THREE.Color().setRGB(2.6,.05,.02)},
 lampAmber:{value:new THREE.Color().setRGB(1.7,.32,0)},lampHead:{value:new THREE.Color().setRGB(2.2,2.1,1.95)},
 lampDrl:{value:new THREE.Color().setRGB(.9,.24,.005)},lampReverse:{value:new THREE.Color().setRGB(1.6,1.6,1.55)}
};
const VERTEX_HEAD=`attribute vec4 aLampPart;attribute vec4 aLampState;
uniform float lampClock;uniform float lampNight;uniform float lampFog;
uniform vec3 lampTail;uniform vec3 lampBrake;uniform vec3 lampAmber;uniform vec3 lampHead;uniform vec3 lampDrl;uniform vec3 lampReverse;
varying vec3 vLamp;varying float vLampSweep;varying float vLampMask;`;
// aLampState (per vehicle): braking, signal side (-1 left, 1 right, 0 off),
// when the signal came on (lampClock seconds), flags (1 headlights, 2 reverse).
const VERTEX=`{
 float role=aLampPart.x,side=aLampPart.y,seq=aLampPart.z;
 float sideOn=step(.5,aLampState.y*side),cyc=mod(max(0.,lampClock-aLampState.z),${BLINK.period.toFixed(3)});
 float flash=sideOn*step(cyc,${BLINK.on.toFixed(3)});
 vec3 tail=mix(lampTail*lampNight,lampBrake,step(.5,aLampState.x));
 float head=mod(aLampState.w,2.),reversing=step(1.5,aLampState.w);
 vec3 c=tail;
 if(role>.5&&role<1.5)c=lampAmber*flash;
 else if(role>1.5&&role<2.5)c=lampHead*(.1+.9*lampNight)*head;
 else if(role>2.5&&role<3.5)c=sideOn>.5?lampAmber*1.15*flash:lampDrl*(.55+.45*lampNight);
 else if(role>3.5&&role<4.5)c=sideOn>.5?lampBrake*flash:tail;
 else if(role>4.5&&role<5.5)c=sideOn>.5?lampAmber*flash:lampDrl*.55*lampNight;
 else if(role>5.5&&role<6.5)c=lampReverse*reversing;
 else if(role>6.5&&role<7.5)c=lampBrake*step(.5,aLampState.x);
 else if(role>7.5)c=sideOn>.5?lampAmber*1.15*flash:lampHead*(.3+.2*lampNight);
 // Sequential (the M4): while flashing, the lit part runs from the inner end
 // outwards.
 bool sweeps=sideOn>.5&&((role>.5&&role<1.5)||(role>2.5&&role<3.5));
 vLampSweep=sweeps?clamp(cyc/${BLINK.sweep.toFixed(3)},0.,1.)*1.04-seq:1.;
 float d=length(mvPosition.xyz);vLamp=c*exp(-lampFog*lampFog*d*d);vLampMask=aLampPart.w;
}`;
const FRAGMENT_HEAD='varying vec3 vLamp;varying float vLampSweep;varying float vLampMask;';
const FRAGMENT=`{
 vec3 texel=diffuseColor.rgb;float peak=max(texel.r,max(texel.g,texel.b));
 float m=vLampMask<.5?mix(.38,1.,smoothstep(.02,.5,peak)):vLampMask<1.5?smoothstep(.03,.2,texel.r-max(texel.g,texel.b)):vLampMask<2.5?smoothstep(.22,.6,dot(texel,vec3(.333))):1.;
 diffuseColor=vec4(vLamp*m*step(0.,vLampSweep),1.);
}`;
// The material of a vehicle's lamps: its texture (for the masks), drawn
// after glass and added on top.
export function lampMaterial(map=null){
 const m=new THREE.MeshBasicMaterial({map,color:'#ffffff',toneMapped:false,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4});
 m.name='vehicle-lamps';
 return patch(m,'vehicle-lamps',shader=>{
  Object.assign(shader.uniforms,lampUniforms);
  shader.vertexShader=VERTEX_HEAD+'\n'+shader.vertexShader.replace('#include <fog_vertex>','#include <fog_vertex>\n'+VERTEX);
  shader.fragmentShader=FRAGMENT_HEAD+'\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n'+FRAGMENT);
 });
}
// An instanced lamp mesh: one instance per vehicle, with its lamp state
// (takes the geometry over).
export function lampMesh(geometry,material,capacity){
 const g=geometry,state=new THREE.InstancedBufferAttribute(new Float32Array(capacity*4),4);state.setUsage(THREE.DynamicDrawUsage);g.setAttribute('aLampState',state);
 const mesh=new THREE.InstancedMesh(g,material,capacity);mesh.count=0;mesh.frustumCulled=false;mesh.renderOrder=12;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);mesh.name='vehicle-lamps';
 return mesh;
}

// ------------------------------------------------------------------ the models
// Each model's lamps, in the traffic frame (x right, y up, z back; the
// models are loaded as traffic-render.js loads them). Every rect is a lens in
// that model's own texture.
const rear=z=>c=>c.z>z,front=z=>c=>c.z<-z,BODY=/^Body$/,SEMI=/^semi_body$/;
export const HATCH_LAMPS=[
 // Subaru-style tail lamps: the red outer lens; the clear inner lens holds the indicator.
 {name:'tail',role:LAMP.tail,mask:MASK.lens,material:BODY,test:rear(1.5),rect:[.67,.46,.92,.53]},
 {name:'rear signal',role:LAMP.signal,mask:MASK.lens,material:BODY,test:rear(1.5),rect:[.68,.39,.91,.455]},
 // The headlights; the front indicators are the outer end of each.
 {name:'head',role:LAMP.head,mask:MASK.lens,material:BODY,test:front(1.5),rect:[.70,.715,.915,.78],outer:{role:LAMP.signal,at:.68}}
];
export const SEMI_LAMPS=[
 // Two boxes of round lamps on each side of the rear frame: the inner pair is
 // tail and stop, the outer pair stop, tail and turn (US style).
 {name:'tail',role:LAMP.tail,mask:MASK.red,material:SEMI,test:rear(7.9),rect:[.39,.645,.525,.672],outer:{role:LAMP.stopTurn,at:.5}},
 // The headlight panels; the front indicators are the outer end of each.
 {name:'head',role:LAMP.head,mask:MASK.lens,material:SEMI,test:front(7.9),rect:[.52,.58,.79,.62],outer:{role:LAMP.signal,at:.72}}
];

// The M4: the white light blade in each tail lamp (tail and brake), the
// centre light in the diffuser (a third brake lamp), the tail lamps' inner
// chamber (the sequential indicator, under the red glass), the amber light
// guides around the headlights (lit as a DRL, flashing when indicating), the
// blue accents in the headlights (the headlight) and the LED strips low in
// the rear bumper (reversing). By material and by the swatch of the lamp
// texture each face shows.
const LIGHT=/LightA_Material1$/,BLADE=[.905,0,.955,.043],inBlade=t=>t.u>BLADE[0]&&t.u<BLADE[2]&&t.v>BLADE[1]&&t.v<BLADE[3];
export const BMW_LAMPS=[
 {name:'tail',role:LAMP.tail,mask:MASK.flat,material:LIGHT,test:c=>c.z>1.7&&c.y>.7,rect:BLADE},
 {name:'centre',role:LAMP.tail,mask:MASK.flat,material:/^wmit_red$/,test:rear(1.7)},
 {name:'rear signal',role:LAMP.signal,mask:MASK.lens,material:LIGHT,sequential:true,test:(c,t)=>c.z>1.7&&c.y>.72&&c.y<.87&&Math.abs(c.x)>.24&&!inBlade(t)},
 {name:'front signal',role:LAMP.drl,mask:MASK.flat,material:/^emit$/,test:front(1.7),sequential:true},
 {name:'head',role:LAMP.head,mask:MASK.flat,material:LIGHT,test:front(1.7),rect:[.905,.043,.955,.095]},
 {name:'reverse',role:LAMP.reverse,mask:MASK.bright,material:LIGHT,test:c=>c.z>1.7&&c.y<.5,rect:[.8,.13,.96,.2]}
];
// The Aventador SVJ (in its own frame, as aventador.glb has it): the red
// glass over the three Y-shaped chevrons of each tail lamp (tail and brake),
// the amber strip along the top of each chevron (the rear indicators), the
// LED strip across the top of the tail (the third brake lamp), the amber
// side markers in the front bumper (the front indicators) and the LEDs of
// the headlights, the Y-shaped running lights included (the bright parts of
// the lamp texture).
const SVJ_LIGHT=/^LightA$/;
export const AVENTADOR_LAMPS=[
 {name:'tail',role:LAMP.tail,mask:MASK.flat,material:/^RED_GLASS$/,test:rear(1.9)},
 {name:'centre',role:LAMP.stop,mask:MASK.flat,material:SVJ_LIGHT,test:c=>c.z>2.3&&c.y>.82&&Math.abs(c.x)<.3},
 {name:'rear signal',role:LAMP.signal,mask:MASK.flat,material:/^ORANGE_GLASS$/,test:rear(1.9)},
 {name:'front signal',role:LAMP.signal,mask:MASK.flat,material:/^ORANGE_GLASS$/,test:front(1.5)},
 {name:'head',role:LAMP.head,mask:MASK.bright,material:SVJ_LIGHT,test:c=>c.z<-1.65&&c.y>.44&&Math.abs(c.x)>.5&&Math.abs(c.x)<.9}
];
// The McLaren P1 (in its own frame, as p1.glb has it, where its lamp faces
// are split by what they light): the red C-shaped LED strips (tail, brake
// and, US spec, the turn signals), the third brake lamp at the back of the
// roof snorkel, the reversing lamp in the middle of the diffuser, the LED
// modules of the headlamps and the eyebrow blades over them (white running
// lights, flashing amber as the front indicators).
export const P1_LAMPS=[
 {name:'tail',role:LAMP.stopTurn,mask:MASK.flat,material:/^TailLamp$/,test:rear(1.8)},
 {name:'centre',role:LAMP.stop,mask:MASK.flat,material:/^StopLamp$/},
 {name:'reverse',role:LAMP.reverse,mask:MASK.flat,material:/^ReverseLamp$/,test:rear(1.8)},
 {name:'head',role:LAMP.head,mask:MASK.flat,material:/^HeadLamp$/,test:front(1.5)},
 {name:'front signal',role:LAMP.blade,mask:MASK.flat,material:/^Eyebrow$/,test:front(1.5)}
];
// The pickup: its lamps are in its emissive texture (red tail lamps, white
// headlights); sample(u, v) reads it ([r, g, b], 0-1). The parking lamps
// under the headlights are lenses in the colour texture.
const anyTexel=(sample,test)=>(c,t,n,face)=>{
 const pts=[...face.map(q=>[q[6],q[7]]),[t.u,t.v]];for(let i=0;i<3;i++)pts.push([(face[i][6]+face[(i+1)%3][6])/2,(face[i][7]+face[(i+1)%3][7])/2]);
 return pts.some(([u,v])=>test(...sample(u,v)));};
export const pickupLamps=sample=>[
 // 1980s GM pickup: the tail lamps are also the brake lamps and the turn signals.
 {name:'tail',role:LAMP.stopTurn,mask:MASK.red,test:(c,t,n,f)=>c.z>2.3&&anyTexel(sample,(r,g,b)=>r>.18&&r>g*1.6)(c,t,n,f)},
 {name:'head',role:LAMP.head,mask:MASK.bright,test:(c,t,n,f)=>c.z<-2.3&&anyTexel(sample,(r,g,b)=>Math.min(r,g,b)>.5)(c,t,n,f)},
 {name:'front signal',role:LAMP.park,mask:MASK.flat,test:c=>c.z<-2.3&&c.x>0,rect:[.437,.918,.449,.953],overlap:true},
 {name:'front signal',role:LAMP.park,mask:MASK.flat,test:c=>c.z<-2.3&&c.x<0,rect:[.437,.695,.449,.726],overlap:true}
];

// Pick a model's lamps from its parts: [{geometry, material}] in the traffic
// frame. spec.material picks the part by material name.
export function modelLamps(parts,spec,options){
 const lamps=[];
 for(const s of spec){const polygons=[];for(const part of parts)if(!s.material||s.material.test(part.material?.name||''))polygons.push(...lampPolygons(part.geometry,s));
  if(polygons.length)lamps.push({polygons,role:s.role,mask:s.mask,outer:s.outer,sequential:s.sequential});}
 return buildLamps(lamps,options);
}
