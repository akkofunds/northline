import * as THREE from './assets/three.module.js';

// Split the two mirrored wheel sets in the supplied BMW into four independent
// hubs. Bake transforms before reparenting to preserve the imported appearance.
export function rigBMW(model, player) {
  player.updateMatrixWorld(true);
  const inversePlayer = player.matrixWorld.clone().invert();
  const axles=[];
  model.traverse(o=>{if(/^Circle\.?(001_43|004_44)$/.test(o.name))axles.push(o);});
  const wheels=[];
  for(const axle of axles){
    const sides=[[],[]];
    axle.traverse(mesh=>{
      if(!mesh.isMesh)return;
      const baked=mesh.geometry.clone().applyMatrix4(inversePlayer.clone().multiply(mesh.matrixWorld));
      const pos=baked.attributes.position,indices=baked.index;
      const split=[[],[]];const length=indices?indices.count:pos.count;
      for(let i=0;i<length;i+=3){const a=indices?indices.getX(i):i,b=indices?indices.getX(i+1):i+1,c=indices?indices.getX(i+2):i+2;const side=pos.getX(a)+pos.getX(b)+pos.getX(c)<0?0:1;split[side].push(a,b,c);}
      for(let side=0;side<2;side++){if(!split[side].length)continue;const geometry=baked.clone();geometry.setIndex(split[side]);
        // Bounds must only include referenced vertices; attributes contain both sides.
        const bounds=new THREE.Box3();for(const i of split[side])bounds.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos,i));
        sides[side].push({geometry,material:mesh.material,bounds});
      }baked.dispose();
    });
    for(const parts of sides){if(!parts.length)continue;const bounds=new THREE.Box3();for(const part of parts)bounds.union(part.bounds);const center=bounds.getCenter(new THREE.Vector3());const radius=(bounds.max.y-bounds.min.y)/2;
      const steer=new THREE.Group(),spin=new THREE.Group();steer.position.copy(center);steer.add(spin);player.add(steer);
      for(const part of parts){part.geometry.translate(-center.x,-center.y,-center.z);const mesh=new THREE.Mesh(part.geometry,part.material);mesh.castShadow=true;mesh.receiveShadow=true;spin.add(mesh);}
      steer.userData.wheelHub={radius,front:center.z<0,x:center.x,z:center.z};wheels.push({steer,spin,...steer.userData.wheelHub,angle:0});
    }
    axle.removeFromParent();
  }
  if(wheels.length!==4)throw new Error(`BMW wheel rig expected 4 wheels, found ${wheels.length}`);
  return animateWheels(wheels);
}
// Wheels on hubs ({steer, spin, radius, front, x, z}): spin with the distance
// rolled, and the fronts steer with Ackermann geometry (the inside wheel
// turns more).
export function animateWheels(wheels){
  const fronts=wheels.filter(w=>w.front),rears=wheels.filter(w=>!w.front);
  const wheelbase=Math.abs(fronts[0].z-rears[0].z),track=Math.abs(fronts[0].x-fronts[1].x);
  for(const w of wheels)w.restY=w.steer.position.y;
  // The body rides on the mean of all four contact patches. Individual
  // hubs take up the remaining twist over crests and changes of bank.
  function settle(matrix,height){
    const e=matrix.elements;
    let sum=0;
    for(const w of wheels){
      const x=e[12]+e[0]*w.x+e[8]*w.z,z=e[14]+e[2]*w.x+e[10]*w.z;
      const gap=height(x,z)-(e[13]+e[1]*w.x+e[9]*w.z);
      w.travel=THREE.MathUtils.clamp(gap,-.08,.08);
      sum+=w.travel;
    }
    const lift=sum/wheels.length;
    for(const w of wheels)w.steer.position.y=w.restY+(w.travel-lift)*e[5];
    e[13]+=lift;
  }
  return {wheels,settle,update(distance,steering,rearDistance=distance){for(const wheel of wheels){
    wheel.angle=(wheel.angle-(wheel.front?distance:rearDistance)/wheel.radius)%(Math.PI*2);wheel.spin.rotation.x=wheel.angle;
    if(wheel.front){const a=Math.abs(steering);let angle=0;if(a>.0001){const turnRadius=wheelbase/Math.tan(a);const inside=Math.sign(wheel.x)===Math.sign(steering);angle=Math.atan(wheelbase/(turnRadius+(inside?-track/2:track/2)))*Math.sign(steering);}wheel.steer.rotation.y=angle===0?0:-angle;}
  }}};
}

export function cloneBMW(player){const model=player.clone(true);model.position.set(0,0,0);model.rotation.set(0,0,0);model.visible=true;const wheels=[];model.traverse(steer=>{if(steer.userData.wheelHub)wheels.push({steer,spin:steer.children[0],...steer.userData.wheelHub,angle:0});});return {model,rig:animateWheels(wheels)};}
