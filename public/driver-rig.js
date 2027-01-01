import * as T from './assets/three.module.js';

// Radius and axial centre of the leather section, measured normal to each
// wheel's column. The P1 and SVJ have a flatter lower edge than the M4.
// Stations run from twelve to six o'clock at 30 degree intervals.
const profile={
 bmw:{pod:'M4Pod',r:[160,160,160,161,162,161,160],z:[5,4,3,3,1,0,-1]},
 aventador:{pod:'SVJPod',r:[158,159,160,161,165,167,153],z:[-29,-29,-28,-28,-26,-25,-24]},
 p1:{pod:'P1Pod',r:[164,165,166,168,169,156,132],z:[5,5,4,4,4,3,3]}
};
const turnAxis=new T.Vector3(0,0,1);
const sample=(a,i,f)=>.001*(a[i]+(a[i+1]-a[i])*f);

// A single driver lives in the sprung frame of the local car. The sleeves
// pivot separately at the wrists. No bones, geometry uploads or allocations
// are needed as the elbows follow the rim.
export function fitDriver(ride,kit,material){
 const wheel=ride.cabin.wheel,shape=profile[ride.id],dash=ride.display;
 const hub=wheel.position;
 const root=new T.Group();
 root.name='First person driver';
 const tilt=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.asin(wheel.userData.axis?.[1]??.39));
 const make=name=>{
  const mesh=new T.Mesh(kit.getObjectByName(name).geometry,material);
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
  return {hand,arm,side,wrist:new T.Vector3(.020*side,-.020,.081),
   elbow:new T.Vector3(hub.x+side*.251,hub.y-.173,hub.z+.381)};
 });
 const direction=new T.Vector3(),twist=new T.Quaternion();
 // The hands track the rim until the driver reaches the natural end
 // of forearm rotation. Let the rim feed through the gloves at high
 // lock. Sample the rotating rim below the fingers, even during slip.
 function update(angle){
  const limit=.68;
  const excess=Math.max(0,Math.abs(angle)-limit);
  const reach=Math.sign(angle)*(Math.min(Math.abs(angle),limit)+.35*Math.tanh(excess/.35));
  for(let n=0;n<2;n++){
   const {hand,arm,side,wrist,elbow}=hands[n];
   const a=reach+.097*side;
   const station=Math.acos(T.MathUtils.clamp(side*Math.sin(a-angle),-1,1))*6/Math.PI;
   const i=Math.min(5,Math.floor(station)),f=station-i;
   const r=sample(shape.r,i,f)*side;
   hand.position.set(Math.cos(a)*r,Math.sin(a)*r,sample(shape.z,i,f)).applyQuaternion(tilt).add(hub);
   hand.quaternion.copy(tilt).multiply(twist.setFromAxisAngle(turnAxis,a));
   arm.position.copy(wrist).applyQuaternion(hand.quaternion).add(hand.position);
   direction.subVectors(elbow,arm.position);
   // Flex the elbow toward the wheel when the driver's hand is low.
   direction.y+=Math.max(0,hub.y-hand.position.y)*.42;
   direction.x+=side*.12*Math.max(0,hand.position.y-hub.y);
   arm.quaternion.setFromUnitVectors(turnAxis,direction.normalize())
    .multiply(twist.setFromAxisAngle(turnAxis,.46*reach));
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
