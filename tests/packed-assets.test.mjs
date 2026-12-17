import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import sharp from 'sharp';
import {readModel} from './model-fixture.mjs';

const src=fileURLToPath(new URL('../models/',import.meta.url));
const dest=fileURLToPath(new URL('../public/assets/',import.meta.url));
const files=root=>readdirSync(root,{recursive:true}).filter(f=>f.endsWith('.glb')).sort();
const json=bytes=>JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
function layout(gltf){
 return gltf.meshes.map(mesh=>[mesh.name,mesh.primitives.map(p=>[
  p.mode??4,gltf.materials?.[p.material]?.name,gltf.accessors[p.indices??p.attributes.POSITION].count
 ])]);
}

test('every served model is backed up, decodable with the game decoder and retains the original mesh layout',async()=>{
 const models=files(src);
 assert.deepEqual(files(dest),models);
 let before=0,after=0;
 for(const file of models){
  const input=readFileSync(join(src,file)),output=readFileSync(join(dest,file));
  const original=json(input),packed=json(output);
  before+=input.length;after+=output.length;
  assert.deepEqual(layout(packed),layout(original),file);
  assert.deepEqual(packed.nodes.map(n=>n.name),original.nodes.map(n=>n.name),file);
  assert.ok(packed.extensionsRequired.includes('EXT_meshopt_compression'),file);
  assert.ok(packed.extensionsRequired.includes('KHR_mesh_quantization'),file);
  const root=(await readModel(join(dest,file))).getRoot();
  for(const m of root.listMeshes())for(const p of m.listPrimitives()){
   assert.ok(p.getAttribute('POSITION').getArray() instanceof Float32Array,file);
  }
  for(const t of root.listTextures()){
   const {format,width,height}=await sharp(t.getImage()).metadata();
   assert.equal(format,'webp',file);
   assert.ok(width<=2048&&height<=2048,file);
  }
 }
 assert.ok(after>0&&after<before);
});
