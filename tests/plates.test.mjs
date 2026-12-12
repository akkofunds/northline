import assert from 'node:assert/strict';
import * as THREE from '../public/assets/three.module.js';
import {modelGeometry} from './model-fixture.mjs';
import {PLATE_SIZE,PLATE_MOUNTS,plateGeometry,plateMeshes,ATLAS,plateCell,TRAFFIC_PLATES,PlateAtlas,plateMaterial} from '../public/plates.js';
import {cleanPlate,cleanSharedPlate,cleanPlateStyle,PLATE_STYLES} from '../public/garage.js';

// A plate's face: a US plate (305 x 152 mm) facing out of the car, its
// texture the right way round as you look at it: u from left to right, v
// from the top down.
for(const [kind,mounts] of Object.entries(PLATE_MOUNTS)){
 assert.deepEqual(mounts.map(m=>m.facing),kind==='p1'?[1]:[-1,1],kind+' plate positions');
 for(const m of mounts){
  const g=plateGeometry(m),p=g.attributes.position,uv=g.attributes.uv,n=g.attributes.normal,size=new THREE.Box3().setFromBufferAttribute(p).getSize(new THREE.Vector3());
  assert(Math.abs(size.x-PLATE_SIZE[0])<1e-6&&Math.abs(size.y-PLATE_SIZE[1])<1e-6,kind+': 305 x 152 mm');
  for(let i=0;i<n.count;i++)assert(n.getZ(i)*m.facing>.95,kind+': faces out of the car');
  const at=(u,v)=>{for(let i=0;i<uv.count;i++)if(uv.getX(i)===u&&uv.getY(i)===v)return new THREE.Vector3(p.getX(i),p.getY(i),p.getZ(i));};
  const topLeft=at(0,0),bottomRight=at(1,1);
  assert(topLeft.y>bottomRight.y,kind+': v runs down');assert.equal(Math.sign(bottomRight.x-topLeft.x),m.facing,kind+': u runs to the right as you look at it');
  if(m.bow){const mid=at(.5,0);assert((topLeft.z-mid.z)*m.facing<0,kind+': the ends bow back towards the car');}
 }
}
{const meshes=plateMeshes(PLATE_MOUNTS.hatch);assert.equal(meshes.length,2);assert.equal(meshes[0].material,meshes[1].material,'one material for the garage to draw on');
 assert.equal(meshes[0].material.name,'Number plate');assert.deepEqual(meshes.map(m=>m.name),['Number plate (front)','Number plate (rear)']);}

// Each model without plates of its own gets them on its bumpers (the semis
// have theirs in their texture): at every point across a plate the body is
// just behind it (a few millimetres to a couple of centimetres), never in
// front of it (hiding it) or far behind it (floating). The hatch as the
// traffic renderer sets it up (turned to face -z, 4.5 m long, centred, on
// the ground); the others as they come.
{const asset=name=>new URL('../public/assets/'+name,import.meta.url);
 const hatch=()=>{const model=modelGeometry(asset('rally.glb')),collision=[];model.traverse(o=>{if(/^Collision/.test(o.name))collision.push(o);});collision.forEach(o=>o.removeFromParent());
  model.rotation.y=Math.PI;model.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(model);model.scale.multiplyScalar(4.5/box.getSize(new THREE.Vector3()).z);model.updateMatrixWorld(true);
  box.setFromObject(model);const center=box.getCenter(new THREE.Vector3());model.position.set(-center.x,-box.min.y,-center.z);return model;};
 const models={hatch:hatch(),pickup:modelGeometry(asset('pickup.glb')),p1:modelGeometry(asset('p1.glb'))};
 assert.deepEqual(Object.keys(models).sort(),Object.keys(PLATE_MOUNTS).sort(),'every model that came without plates');
 const ray=new THREE.Raycaster(),[w,h]=PLATE_SIZE;
 for(const [kind,model] of Object.entries(models)){
  model.updateMatrixWorld(true);const meshes=[];model.traverse(o=>{if(o.isMesh){o.material.side=THREE.DoubleSide;meshes.push(o);}});
  for(const m of PLATE_MOUNTS[kind])for(const v of [.15,.5,.85])for(const t of [.08,.3,.5,.7,.92]){
   const x=m.x+m.facing*(t-.5)*w,y=m.y+h/2-v*h,z=m.z[1]+(m.z[0]-m.z[1])*v-m.facing*(m.bow||0)*(2*t-1)**2;
   ray.set(new THREE.Vector3(x,y,z+m.facing*5),new THREE.Vector3(0,0,-m.facing));const hit=ray.intersectObjects(meshes,false)[0];
   const gap=hit&&(z-hit.point.z)*m.facing;
   assert(hit&&gap>.002&&gap<.03,`${kind} ${m.facing<0?'front':'rear'} plate at (${t}, ${v}): ${hit?(gap*1000).toFixed(0)+' mm':'nothing'} from the body`);
  }
 }
}

// The atlas: forty plates in two shapes (2:1, and 4:1 for the M4's rear
// plate), all inside it, none overlapping.
{const cells=[];
 for(let slot=0;slot<ATLAS.slots;slot++)for(const wide of [false,true]){const c=plateCell(slot,wide);
  assert(c.x>=0&&c.y>=0&&c.x+c.w<=ATLAS.width&&c.y+c.h<=ATLAS.height,`slot ${slot} inside the atlas`);assert.equal(c.w/c.h,wide?4:2);cells.push(c);}
 for(let i=0;i<cells.length;i++)for(let j=i+1;j<cells.length;j++){const a=cells[i],b=cells[j];assert(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,'no two plates overlap');}}

// The traffic's twenty made-up plates: all different, as a plate can read,
// a fifth of them black.
assert.equal(TRAFFIC_PLATES.length,ATLAS.traffic);assert.equal(new Set(TRAFFIC_PLATES.map(p=>p.text)).size,ATLAS.traffic,'all different');
for(const p of TRAFFIC_PLATES){assert(p.text&&cleanPlate(p.text).trim()===p.text,p.text);assert(Object.hasOwn(PLATE_STYLES,p.style));}
assert.equal(TRAFFIC_PLATES.filter(p=>p.style==='black').length,ATLAS.traffic/5);

// Slots: traffic by id (the same car keeps its plate); other drivers a slot
// of their own with their own text and style, drawn once and again only
// when it changes; with every slot taken, the one seen longest ago gives way.
{const drawn=[];let ctxState={};
 const ctx=new Proxy({},{get:(_,k)=>k==='measureText'?(text=>({width:String(text).length*20})):k==='fillText'?((text,x,y)=>drawn.push({text,x,y,style:ctxState.fillStyle})):(k in ctxState?ctxState[k]:()=>{}),set:(_,k,v)=>{ctxState[k]=v;return true;}});
 const canvas={getContext:()=>ctx},atlas=new PlateAtlas({makeCanvas:(width,height)=>Object.assign(canvas,{width,height}),makeTexture:c=>({canvas:c,needsUpdate:false})});
 assert.deepEqual([canvas.width,canvas.height],[ATLAS.width,ATLAS.height]);assert(atlas.texture.needsUpdate);
 for(const p of TRAFFIC_PLATES)assert.equal(drawn.filter(d=>d.text===p.text).length,2,'each traffic plate drawn in both shapes');
 const slots=new Set();for(let id=0;id<200;id++){const s=atlas.slotFor({id});assert(s>=0&&s<ATLAS.traffic);assert.equal(atlas.slotFor({id}),s,'the same plate each time');slots.add(s);}
 assert(slots.size>=18,'spread over the plates');
 drawn.length=0;atlas.texture.needsUpdate=false;
 assert.equal(atlas.slotFor({id:'akko',plate:'akko <1>',plateStyle:'black'}),ATLAS.traffic,'the first driver slot');
 assert.deepEqual(drawn.map(d=>d.text).filter(t=>t!=='N O R T H L I N E'),['AKKO 1','AKKO 1'],'their own text, cleaned, in both shapes');assert(atlas.texture.needsUpdate);
 const ink=drawn.find(d=>d.text==='AKKO 1').style;assert.equal(ink,PLATE_STYLES.black.ink,'in their style');
 drawn.length=0;assert.equal(atlas.slotFor({id:'akko',plate:'AKKO 1',plateStyle:'black'}),ATLAS.traffic);assert.equal(drawn.length,0,'not drawn again while unchanged');
 atlas.slotFor({id:'akko',plate:'AKKO 2',plateStyle:'black'});assert(drawn.some(d=>d.text==='AKKO 2'),'drawn again when it changes');
 atlas.slotFor({id:'akko',plate:'AKKO 2',plateStyle:'nope'});assert.equal(drawn.at(-1).style,PLATE_STYLES.white.ink,'an unknown style is white');
 for(let i=1;i<ATLAS.slots-ATLAS.traffic;i++)assert.equal(atlas.slotFor({id:'d'+i,plate:'D '+i}),ATLAS.traffic+i);
 atlas.slotFor({id:'akko',plate:'AKKO 2'});
 assert.equal(atlas.slotFor({id:'late',plate:'LATE'}),ATLAS.traffic+1,'every slot taken: the driver seen longest ago (d1) gives way');
 assert.equal(atlas.slotFor({id:'d1',plate:'D 1'}),ATLAS.traffic+2,'and back again, the next longest ago');
 assert.equal(atlas.slotFor({id:'akko',plate:'AKKO 2'}),ATLAS.traffic,'a driver seen lately keeps theirs');
 drawn.length=0;atlas.draw();assert(drawn.some(d=>d.text==='AKKO 2')&&drawn.some(d=>d.text==='LATE')&&drawn.some(d=>d.text===TRAFFIC_PLATES[0].text),'drawn again in full (the font loaded)');}

// The plate material: the atlas as its map, each instance's slot (aPlate)
// picking its cell; the face's place in the model's texture (band) and
// shape (wide) as uniforms.
{const atlas={texture:new THREE.Texture()},m=plateMaterial(atlas,{band:[-.08,.33,1.036,.604],wide:true});
 assert.equal(m.map,atlas.texture);assert.equal(m.emissiveMap,atlas.texture);
 const shader={uniforms:{},vertexShader:THREE.ShaderLib.standard.vertexShader,fragmentShader:THREE.ShaderLib.standard.fragmentShader};m.onBeforeCompile(shader,{});
 assert.deepEqual(shader.uniforms.plateBand.value.toArray(),[-.08,.33,1.036,.604]);assert.equal(shader.uniforms.plateWide.value,1);
 assert(/#ifdef USE_INSTANCING\nattribute float aPlate;/.test(shader.vertexShader),'the slot, per instance');assert(/vMapUv=atlasUv;[\s\S]*vEmissiveMapUv=atlasUv;/.test(shader.vertexShader));
 assert(shader.vertexShader.indexOf('vMapUv=atlasUv')>shader.vertexShader.indexOf('#include <uv_vertex>'.replace('#include <uv_vertex>','vMapUv = ')),'after three.js sets the uvs');}

// What other drivers' plates may be: text a plate can hold, or none (they
// get a made-up one); a known style, or white.
assert.equal(cleanSharedPlate('akko 1'),'AKKO 1');assert.equal(cleanSharedPlate('  <b>hi</b> '),'BHIB');assert.equal(cleanSharedPlate('ABCDEFGHIJK').length,8);
for(const none of ['','   ','!!!',null,undefined,7,{},['AKKO']])assert.equal(cleanSharedPlate(none),null,String(none));
assert.equal(cleanPlateStyle('black'),'black');for(const bad of ['__proto__','toString','Black',null,7,{}])assert.equal(cleanPlateStyle(bad),'white',String(bad));

console.log('PASS plates: US plate faces the right way round, on the bumpers of the hatch, pickup and P1 (the semis keep their own), a non-overlapping atlas, distinct traffic plates, driver slots drawn once and handed over, the atlas material, shared plates cleaned');
