import assert from 'node:assert/strict';
import {register} from 'node:module';
// city.js and skyscrapers.js import 'three' by name, as the browser's import map does.
const three=new URL('../public/assets/three.module.js',import.meta.url).href;
register('data:text/javascript,'+encodeURIComponent(`export async function resolve(s,c,next){return s==='three'?{url:${JSON.stringify(three)},shortCircuit:true}:next(s,c);}`));
const THREE=await import(three);
const {generateBuildings,isWater,roadClearance,REGION}=await import('../public/city.js');
const {Skyscrapers,TOWER_MODELS}=await import('../public/skyscrapers.js');
const {MIN_STOREY}=await import('../public/tower-fit.js');
const {QUALITY}=await import('../public/performance.js');
const {SAMPLES:T,sOnA,frame}=await import('../public/track.js');

// Every building in the city is one of the modelled skyscrapers, with
// believable storeys, on land and clear of the expressway.
const all=generateBuildings(),used=new Set();
assert(all.length>3000,'towers: '+all.length);
for(const b of all){
 assert(b.tower,'a building that is not a modelled tower');
 const t=b.tower,m=TOWER_MODELS[t.type];used.add(t.type);
 assert(t.h>=55,`a ${t.h.toFixed(0)} m tower`);
 assert(m.pitch*t.sv>=MIN_STOREY-1e-9,`storeys of ${(m.pitch*t.sv).toFixed(2)} m`);
 assert(b.w===t.w&&b.d===t.d&&b.h===t.h&&b.rot===t.rot,'the stand-in box is the tower\'s size');
 const r=Math.hypot(t.w,t.d)/2;
 for(const [dx,dz] of [[0,0],[-r,0],[r,0],[0,-r],[0,r]])assert(!isWater(b.x+dx,b.z+dz),`tower in the water at ${b.x.toFixed(0)}, ${b.z.toFixed(0)}`);
 assert(roadClearance(b.x,b.z,110)>=r+15,'tower on the expressway');
 assert(b.x>REGION.x0&&b.x<REGION.x1&&b.z>REGION.z0&&b.z<REGION.z1);
}
assert.equal(used.size,TOWER_MODELS.length,'every design is used');

// The hand-off between model and box: from the road, every tower in view is
// drawn, as its model inside the preset's model range and as its box beyond,
// never as neither; the outer city only where the preset shows it.
const towers=all.map((b,k)=>({...b.tower,x:b.x,z:b.z,y:-.15,seed:b.seed,lit:b.lit,tint:b.tint,crown:b.crown,outer:k%3===0,box:b}));
const boxRange={value:-1},boxes=list=>Object.assign(new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial(),Math.max(1,list.length)),{userData:{list}});
const sky=new Skyscrapers(new THREE.Group(),towers,boxes,boxRange);
const camera=new THREE.PerspectiveCamera(56,16/9,.05,9500),f={};
const place=u=>{frame(sOnA(u),f);camera.position.set(f.x,f.y+2,f.z);camera.lookAt(f.x+Math.sin(f.h)*50,f.y+2,f.z-Math.cos(f.h)*50);camera.updateMatrixWorld();};
sky.quality(QUALITY.high);place(2350);sky.update(camera);
assert.equal(boxRange.value,0,'every tower is its box until the model loads');
sky.ready=true;
const frustum=new THREE.Frustum(),vp=new THREE.Matrix4();let checked=0;
for(const [name,q] of Object.entries(QUALITY)){
 sky.quality(q);assert(q.towerGlass<=q.cityRange,name+': models only within the city range');
 assert.equal(sky.outerBoxes.visible,q.outerCity!==false,name+': outer boxes');
 for(const u of [300,2350,3900,6500,8000]){
  place(u);sky.update(camera);assert.equal(boxRange.value,Math.min(q.towerGlass,q.cityRange)-2,name+': box range');
  const model=new Set();sky.select(camera,(k,d)=>{assert(d<q.towerGlass,'a model beyond the range');model.add(k);});
  frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  towers.forEach((t,k)=>{
   const shown=!t.outer||q.outerCity!==false,box=shown&&Math.hypot(t.x-camera.position.x,t.z-camera.position.z)>=boxRange.value;
   if(!shown){assert(!model.has(k),name+': an outer tower drawn on a preset without the outer city');return;}
   if(!frustum.intersectsSphere(sky.spheres[k]))return;
   checked++;assert(model.has(k)||box,`${name}: tower ${k} in view is not drawn at u ${u}`);
  });
 }
}
assert(checked>10000,'towers checked: '+checked);
console.log(`PASS skyline: ${all.length} towers, all ${used.size} designs, storeys at least ${MIN_STOREY} m, on land and clear of the road; ${checked} towers in view drawn as model or box on every preset`);
