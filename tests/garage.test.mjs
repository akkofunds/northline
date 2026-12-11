import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from '../public/assets/three.module.js';
import {PAINTS,FINISHES,FACTORY_PAINT,DEFAULT_GARAGE,PLATE_LENGTH,cleanPaint,cleanPlate,cleanGarage,loadGarage,saveGarage,paintName,drawPlate,garageRig} from '../public/garage.js';
import {lowCarMaterials} from '../public/car-materials.js';

// Cleaning: paint is '#rrggbb' or nothing; plates keep capitals, digits,
// single spaces and dashes, eight characters at most.
assert.equal(cleanPaint('#ABCDEF'),'#abcdef');assert.equal(cleanPaint('a8121a'),'#a8121a');
for(const bad of ['red','#abc','#abcdefg','url(x)',null,undefined,42,'#12345g'])assert.equal(cleanPaint(bad),null,String(bad));
assert.equal(cleanPlate('  ab!c  12__345678'),'ABC 1234');assert.equal(cleanPlate('m4-cs'),'M4-CS');assert.equal(cleanPlate('<script>'),'SCRIPT');
assert(cleanPlate('x'.repeat(40)).length<=PLATE_LENGTH);
assert.deepEqual(cleanGarage({paint:'nope',finish:'chrome',plate:7,plateStyle:'gold'}),{...DEFAULT_GARAGE});
assert.deepEqual(cleanGarage({paint:'#1747B8',finish:'matte',plate:' drift  9 ',plateStyle:'black'}),{paint:'#1747b8',finish:'matte',plate:'DRIFT 9',plateStyle:'black'});
assert.equal(cleanGarage({plate:''}).plate,'','an empty plate stays empty');
// Every swatch is a clean, distinct colour with a name; the first is the model's own paint.
assert.equal(PAINTS[0][0],FACTORY_PAINT);assert.equal(new Set(PAINTS.map(([hex])=>hex)).size,PAINTS.length);
for(const [hex,name] of PAINTS){assert.equal(cleanPaint(hex),hex);assert.equal(paintName(hex),name);}
assert.equal(paintName('#123456'),'Custom');assert.equal(paintName(FACTORY_PAINT.toUpperCase()),'Factory teal');

// Storage: saved in this browser and read back cleaned; broken storage falls back to the defaults.
const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))};
assert.deepEqual(loadGarage(storage),{...DEFAULT_GARAGE});
const saved=saveGarage({paint:'#F2B705',finish:'gloss',plate:'lap 1',plateStyle:'black',extra:'dropped'},storage);
assert.deepEqual(saved,{paint:'#f2b705',finish:'gloss',plate:'LAP 1',plateStyle:'black'});assert.deepEqual(loadGarage(storage),saved);
store.set('northline-garage','{not json');assert.deepEqual(loadGarage(storage),{...DEFAULT_GARAGE});
assert.deepEqual(loadGarage({getItem:()=>{throw new Error('blocked');}}),{...DEFAULT_GARAGE});
assert.deepEqual(saveGarage({plate:'ok'},{setItem:()=>{throw new Error('full');}}).plate,'OK');

// Drawing: the text fits inside the plate's border, and only the tall rear plate has the NORTHLINE header.
function canvas(width,height){const calls=[],ctx={calls,font:'10px x',save(){},restore(){},fillRect(){},beginPath(){},moveTo(){},arcTo(){},closePath(){},stroke(){},
 measureText(text){return {width:text.length*Number(/(\d+)px/.exec(this.font)[1])*.62};},fillText(text,x,y){calls.push({text,x,y,font:this.font,fill:this.fillStyle,width:this.measureText(text).width});}};
 return {width,height,getContext:()=>ctx,ctx};}
for(const [w,h,header] of [[512,256,true],[1024,256,false]]){
 const c=canvas(w,h);drawPlate(c.ctx,{w,h,text:'WWWWWWWW',style:'white'});const texts=c.ctx.calls.map(t=>t.text);
 assert.equal(texts.includes('N O R T H L I N E'),header);const plate=c.ctx.calls.find(t=>t.text==='WWWWWWWW');
 assert(plate&&plate.width<=w*.9,`${w}x${h}: the widest plate text fits`);assert.equal(plate.fill,'#17191c');
}
{const c=canvas(512,256);drawPlate(c.ctx,{w:512,h:256,text:'  ',style:'black'});assert.deepEqual(c.ctx.calls.map(t=>t.text),['N O R T H L I N E'],'no text, just the header');}

// The rig: the body paint takes the colour and finish; each plate's canvas
// covers exactly its band of the texture coordinates and replaces the
// model's own plate texture (the front one carried the modeller's watermark).
const paints=[new THREE.MeshPhysicalMaterial({name:'PaintTNR a'}),new THREE.MeshPhysicalMaterial({name:'PaintTNR b'})];
const front=new THREE.MeshPhysicalMaterial({name:'Material',roughness:0,metalness:.5}),rear=new THREE.MeshPhysicalMaterial({name:'ManufacturerPlateA_x',roughness:0,metalness:.5});
const canvases=[],plates=[{material:front,size:[1024,256],uv:[-.08,.33,1.036,.604]},{material:rear,size:[512,256],uv:[0,0,1,1]}];
const apply=garageRig({paints,plates,makeCanvas:(w,h)=>{const c=canvas(w,h);canvases.push(c);return c;},makeTexture:c=>new THREE.Texture(c)});
const g=apply({paint:'#a8121a',finish:'matte',plate:'drift 9',plateStyle:'black'});
assert.deepEqual(g,{paint:'#a8121a',finish:'matte',plate:'DRIFT 9',plateStyle:'black'});
for(const m of paints){assert.equal(m.color.getHexString(),'a8121a');assert.equal(m.roughness,FINISHES.matte.roughness);assert.equal(m.metalness,FINISHES.matte.metalness);}
for(const [i,p] of plates.entries()){
 const m=p.material,t=m.map,[u0,v0,u1,v1]=p.uv;assert(t instanceof THREE.Texture&&m.emissiveMap===t,'plate texture in place');assert.equal(t.image,canvases[i]);
 assert.deepEqual([canvases[i].width,canvases[i].height],p.size);assert.equal(m.roughness,.5);assert.equal(m.metalness,0);assert(m.emissiveIntensity>0&&m.emissiveIntensity<.3,'a faint glow from the plate lamp');
 t.updateMatrix();const at=(u,v)=>new THREE.Vector3(u,v,1).applyMatrix3(t.matrix);
 for(const [u,v,x,y] of [[u0,v0,0,0],[u1,v1,1,1],[(u0+u1)/2,(v0+v1)/2,.5,.5]]){const q=at(u,v);assert(Math.abs(q.x-x)<1e-9&&Math.abs(q.y-y)<1e-9,`plate ${i}: (${u}, ${v}) reads the canvas at (${x}, ${y})`);}
 assert(canvases[i].ctx.calls.some(c=>c.text==='DRIFT 9'&&c.fill==='#f2f2ee'),'black plate, light text');
}
const version=front.map.version,texture=front.map,draws=canvases[0].ctx.calls.length;
// A paint change alone (dragging the colour picker) leaves the plates as they are.
apply({...g,paint:'#3c2a6e'});assert.equal(paints[0].color.getHexString(),'3c2a6e');assert.equal(front.map.version,version);assert.equal(canvases[0].ctx.calls.length,draws);
apply({...g,paint:'#3c2a6e'},true);assert(front.map.version>version,'redraw on request (the plate font has loaded)');
apply({...g,paint:'#e8e8e3',finish:'gloss',plate:'B 2'});
assert.equal(front.map,texture,'the same texture is redrawn');assert(front.map.version>version,'and uploaded again');
assert.equal(paints[0].color.getHexString(),'e8e8e3');assert.equal(paints[0].roughness,FINISHES.gloss.roughness);
assert.equal(canvases[0].ctx.calls.at(-1).text,'B 2');
assert.equal(apply({paint:'bad'}).paint,FACTORY_PAINT,'a broken garage paints the factory colour');
assert.equal(paints[0].color.getHexString(),FACTORY_PAINT.slice(1));

// Low cockpit: the lighter stand-ins are made once (before the garage is
// applied) and take the paint, finish and plate texture each time the
// cockpit view begins.
{
 const paint=new THREE.MeshPhysicalMaterial({name:'bBMW_M4CompetitionG82TNR0_2021PaintTNR_Material_00'}),plate=new THREE.MeshPhysicalMaterial({name:'Material'});
 const car=new THREE.Group(),box=new THREE.BoxGeometry(),body=new THREE.Mesh(box,paint),badge=new THREE.Mesh(box,plate);car.add(body,badge);
 const set=lowCarMaterials(car),rig=garageRig({paints:[paint],plates:[{material:plate,size:[64,16],uv:[0,0,1,1]}],makeCanvas:(w,h)=>canvas(w,h),makeTexture:c=>new THREE.Texture(c)});
 set(true,true);const cheap=body.material,cheapPlate=badge.material;assert.notEqual(cheap,paint);assert.equal(cheap.map,null);
 set(true,false);rig({paint:'#ff6a13',finish:'gloss',plate:'X'});set(true,true);
 assert.equal(body.material,cheap,'the stand-in is kept');assert.equal(cheap.color.getHexString(),'ff6a13');assert.equal(cheap.roughness,FINISHES.gloss.roughness);assert.equal(cheap.metalness,FINISHES.gloss.metalness);
 assert.equal(badge.material,cheapPlate);assert.equal(cheapPlate.map,plate.map);assert.equal(cheapPlate.emissiveMap,plate.emissiveMap);
 set(false,false);assert.equal(body.material,paint);assert.equal(paint.color.getHexString(),'ff6a13');
}

// The model: the body paint's factory colour is FACTORY_PAINT, and the
// front plate's face sits inside the band its canvas covers.
{
 const bytes=fs.readFileSync(new URL('../public/assets/bmw.glb',import.meta.url)),size=bytes.readUInt32LE(12),gltf=JSON.parse(bytes.subarray(20,20+size)),bin=28+size;
 const index=gltf.materials.findIndex(m=>/PaintTNR/.test(m.name)),factor=gltf.materials[index].pbrMetallicRoughness.baseColorFactor;
 assert.equal('#'+new THREE.Color().setRGB(factor[0],factor[1],factor[2],THREE.LinearSRGBColorSpace).getHexString(),FACTORY_PAINT);
 assert(gltf.materials.some(m=>/ManufacturerPlateA_/.test(m.name)),'rear plate material');
 const plateIndex=gltf.materials.findIndex(m=>m.name==='Material');assert(plateIndex>=0,'front plate material');
 const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let u=[Infinity,-Infinity],v=[Infinity,-Infinity],n=0;
 for(const mesh of gltf.meshes)for(const p of mesh.primitives){if(p.material!==plateIndex)continue;const a=gltf.accessors[p.attributes.TEXCOORD_0],view=gltf.bufferViews[a.bufferView];
  for(let i=0;i<a.count;i++){const at=bin+(view.byteOffset||0)+(a.byteOffset||0)+i*(view.byteStride||8),x=data.getFloat32(at,true),y=data.getFloat32(at+4,true);u=[Math.min(u[0],x),Math.max(u[1],x)];v=[Math.min(v[0],y),Math.max(v[1],y)];n++;}}
 const [u0,v0,u1,v1]=plates[0].uv;assert(n>0);assert(u[0]>=u0&&u[1]<=u1&&v[0]>=v0&&v[1]<=v1,`front plate UVs ${u} ${v} inside the band`);
 assert((u[1]-u[0])/(u1-u0)>.9&&(v[1]-v[0])/(v1-v0)>.9,'and fill most of it');
}
console.log('PASS garage: paint and plate cleaning, storage, plate drawing, paint and finish on the car, plate textures over the right band, Low cockpit stand-ins follow the paint, model paint and plate UVs');
