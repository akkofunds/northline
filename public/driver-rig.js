import * as T from './assets/three.module.js';

// Centre of the leather in the steering column frame, in mm. Ten-degree
// stations from twelve to six o'clock, from the actual packed meshes.
// Sampling both faces avoids mistaking a spoke for the inner rim.
const profile={
 bmw:{pod:'M4Pod',
  r:[157,156,156,156,157,157,157,158,159,159,159,160,160,160,160,160,161,161,161],
  z:[7.5,7.5,7.5,7,6.5,6,5,5,4,4.5,4,3.5,3,2.5,2.5,1.5,1,0,.5]},
 aventador:{pod:'SVJPod',
  r:[156,156,157,157,158,159,159,159,160,161,162,163,163,165,165,166,163,157,155],
  z:[-30,-30,-29.5,-30,-29.5,-29,-29,-28,-28.5,-27.5,-27,-26,-26,-24.5,-23.5,-23.5,-23.5,-24,-24]},
 p1:{pod:'P1Pod',
  r:[159,159,159,158,158,158,159,160,161,162,163,165,166,168,170,168,161,156,155],
  z:[3.5,3.5,3.5,3,2.5,2.5,2,2.5,2.5,2.5,2,1.5,2,1.5,1.5,2,3.5,4.5,5]}
};
const turnAxis=new T.Vector3(0,0,1);
const step=Math.PI/18;
function sample(data,x){
 const n=Math.min(17,Math.floor(x)),f=x-n;
 const a=data[n],b=data[n+1];
 const l=n===0?0:(b-data[n-1])*.5,r=n===17?0:(data[n+2]-a)*.5;
 return .001*(a+(b-a)*f*f*(3-2*f)+f*(1-f)*((1-f)*l-f*r));
}

// Push-pull steering. Start with both hands planted, then alternate
// which hand turns the wheel and which feeds it through the fingers.
// Round the direction changes to avoid a wrist snap on countersteer.
function gripAngle(angle,side){
 const lock=Math.abs(angle),sign=Math.sign(angle),limit=.84,stroke=.51,blend=.09;
 const offset=.145*side;
 const t=lock-limit;
 if(t<=-blend||side*sign<0&&t<stroke-blend)return angle+offset;
 const phase=Math.abs(t%(2*stroke));
 const arc=Math.min(phase,2*stroke-phase);
 const edge=Math.min(arc,stroke-arc);
 const eased=edge<blend?(blend-edge)**2/(2*blend):0;
 const travel=arc+(arc<stroke*.5?eased:-eased);
 return sign*limit+offset-side*travel;
}

// Curl the four finger contacts around the rim once, using the same
// fitted geometry for both hands. Keep the cuff and wrist pivot intact.
function fitGlove(source,scale){
 const g=source.clone(),p=g.attributes.position;
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const curl=1-T.MathUtils.smoothstep(z,.021,.059);
  const fit=1-(1-scale)*curl;
  p.setXYZ(i,x*fit-curl*y*y/.321,y,z*fit);
 }
 g.computeBoundingSphere();
 return g;
}

// A single driver lives in the sprung frame of the local car. The sleeves
// pivot separately at the wrists. No bones, geometry uploads or allocations
// are needed as the elbows follow the rim.
export function fitDriver(ride,kit,material){
 const wheel=ride.cabin.wheel,shape=profile[ride.id],dash=ride.display;
 const hub=wheel.position;
 const root=new T.Group();
 root.name='First person driver';
 const axis=wheel.userData.axis;
 const tilt=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.atan2(axis?.[1]??.39,axis?.[2]??.921));
 const glove=fitGlove(kit.getObjectByName('Gauntlet').geometry,ride.id==='aventador'?.87:ride.id==='bmw'?.92:.975);
 const make=name=>{
  const mesh=new T.Mesh(name==='Gauntlet'?glove:kit.getObjectByName(name).geometry,material);
  mesh.name=name;mesh.receiveShadow=true;
  return mesh;
 };
 const bezel=make(shape.pod);
 dash.add(bezel);
 if(ride.id==='bmw'){
  const grille=make('M4Speaker');
  grille.quaternion.copy(dash.quaternion).invert();
  grille.position.copy(dash.position).negate().applyQuaternion(grille.quaternion);
  dash.add(grille);
 }
 ride.parts.add(root);
 const hands=[-1,1].map(side=>{
  const hand=make('Gauntlet'),arm=make('Sleeve');
  hand.scale.x=arm.scale.x=side;
  root.add(hand,arm);
  return {hand,arm,side,angle:0,wrist:new T.Vector3(.020*side,-.020,.081),
   elbow:new T.Vector3(hub.x+side*.251,hub.y-.173,hub.z+.381)};
 });
 const direction=new T.Vector3(),twist=new T.Quaternion();
 function update(angle,dt){
  for(let n=0;n<2;n++){
   const {hand,arm,side,wrist,elbow}=hands[n];
   const target=gripAngle(angle,side);
   // The rack can snap through several radians on a keyboard reversal.
   // Bound the wrists in real time while sampling the current rim below
   // them. Do not queue extra hand movements when the rack settles.
   const maxStep=dt==null||!root.visible?Infinity:Math.max(0,dt)*5.4;
   const a=hands[n].angle+=T.MathUtils.clamp(target-hands[n].angle,-maxStep,maxStep);
   // The glove and wheel can move at different rates. Use the contact
   // point in the wheel's own rotating frame, including its tangent.
   const station=Math.acos(T.MathUtils.clamp(side*Math.sin(a-angle),-1,1))/step;
   const r=sample(shape.r,station);
   const slope=sample(shape.r,18-Math.abs(17.5-station))-sample(shape.r,Math.abs(station-.5));
   const tangent=a+Math.atan2(side*Math.sign(Math.cos(a-angle))*slope,step*r);
   hand.position.set(Math.cos(a)*r*side,Math.sin(a)*r*side,sample(shape.z,station)).applyQuaternion(tilt).add(hub);
   hand.quaternion.copy(tilt).multiply(twist.setFromAxisAngle(turnAxis,tangent));
   arm.position.copy(wrist).applyQuaternion(hand.quaternion).add(hand.position);
   direction.subVectors(elbow,arm.position);
   // Flex the elbow toward the wheel when the driver's hand is low.
   direction.y+=Math.max(0,hub.y-hand.position.y)*.42;
   direction.x+=side*.12*Math.max(0,hand.position.y-hub.y);
   arm.quaternion.setFromUnitVectors(turnAxis,direction.normalize())
    .multiply(twist.setFromAxisAngle(turnAxis,.46*a));
  }
 }
 update(0);
 root.visible=false;
 return {root,update};
}

// Blender reconstructs the trim in sprung body coordinates. Its material
// keeps the vehicle's original UV maps and shares the garage paint swatch.
// Do not change shared geometry or capture the animated steering wheel.
export function fitCabin(ride,kit){
 const originals=[],inside=new T.Group();
 inside.name='Detailed '+ride.id+' interior';
 ride.parts.traverse(o=>{
  if(!o.isMesh||!o.material?.name)return;
  const trim=o.material.name.match(/InteriorA|CabinTrim|INT_Interior/);
  if(!trim)return;
  for(let parent=o;parent;parent=parent.parent)if(parent===ride.cabin.wheel)return;
  const part=kit.getObjectByName(ride.id+trim[0]);
  if(!part)return;
  const src=o.material,m=src.clone();
  // The M4's interior atlas is tagged BLEND, including the solid
  // dashboard. Write its depth so the engine bay never shows through.
  m.transparent=false;m.depthWrite=true;m.alphaTest=0;
  m.vertexColors=true;
  m.onBeforeCompile=src.onBeforeCompile;
  m.customProgramCacheKey=src.customProgramCacheKey;
  m.color=src.color;
  const mesh=new T.Mesh(part.geometry,m);
  mesh.name=part.name;mesh.receiveShadow=true;
  inside.add(mesh);
  originals.push(o);
 });
 inside.visible=false;
 ride.parts.add(inside);
 return visible=>{
  if(inside.visible===visible)return;
  inside.visible=visible;
  for(let i=0;i<originals.length;i++)originals[i].visible=!visible;
 };
}
