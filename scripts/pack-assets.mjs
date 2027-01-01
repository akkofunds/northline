// Source models are versioned outside the web root. Never recompress an output.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readdirSync,realpathSync,rmSync,renameSync,statSync,copyFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,dirname,sep} from 'node:path';
import {NodeIO,VertexLayout} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTMeshoptCompression,EXTTextureWebP,KHRMeshQuantization} from '@gltf-transform/extensions';
import {quantize,reorder} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';
import sharp from 'sharp';

const root=fileURLToPath(new URL('../',import.meta.url));
const source=realpathSync(join(root,'models')),out=realpathSync(join(root,'public/assets'));
assert.notEqual(out,source);
const cli=join(root,'node_modules/@gltf-transform/cli/bin/cli.js');
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).setVertexLayout(VertexLayout.SEPARATE)
 .registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
const selected=process.argv[2];
const files=readdirSync(source,{recursive:true}).filter(f=>f.endsWith('.glb')&&(!selected||f===selected)).sort();
assert(files.length);
const tmp=mkdtempSync(join(root,'.pack-'));
const signature=doc=>{
 const r=doc.getRoot();
 return {
  nodes:r.listNodes().map(n=>n.getName()),scenes:r.listScenes().map(n=>n.getName()),
  meshes:r.listMeshes().map(m=>[m.getName(),m.listPrimitives().map(p=>[
   p.getMaterial()?.getName(),p.getIndices()?.getCount()??p.getAttribute('POSITION').getCount()
  ])])
 };
};
let from=0,to=0,texels=0,packedTexels=0;
try{
 for(const [i,file] of files.entries()){
  const input=realpathSync(join(source,file)),dest=join(out,file),stage=join(tmp,i+'.glb');
  const parent=realpathSync(dirname(dest));
  assert(input.startsWith(source+sep)&&(parent===out||parent.startsWith(out+sep)));
  const original=await io.read(input),expected=signature(original);
  execFileSync(process.execPath,[cli,'optimize',input,stage,'--simplify','false','--join','false',
   '--instance','false','--flatten','false','--palette','false','--weld','false','--prune','false',
   '--sparse','false','--resample','false','--compress','false','--texture-compress','false',
   '--vertex-layout','separate'],{stdio:['ignore','ignore','inherit']});
  let doc=await io.read(stage);
  // CLI dedup may collapse identically shaded but separately named lamp parts.
  if(JSON.stringify(signature(doc))!==JSON.stringify(expected)){
   console.log(file,'keeping original material bindings');doc=original;
  }
  for(const texture of doc.getRoot().listTextures()){
   const image=sharp(texture.getImage()),{width,height,format}=await image.metadata();
   texels+=width*height;
   if(format!=='webp'||Math.max(width,height)>2048){
    const data=await image.resize({width:2048,height:2048,fit:'inside',withoutEnlargement:true})
     .webp({quality:94,alphaQuality:100,smartSubsample:true}).toBuffer();
    texture.setImage(data).setMimeType('image/webp');
   }
  }
  if(doc.getRoot().listTextures().length)doc.createExtension(EXTTextureWebP).setRequired(true);
  // Rigging and tower fitting read the original vertex coordinates. Pack
  // normals, colours and UVs without introducing any node scale transforms.
  await doc.transform(reorder({encoder:MeshoptEncoder,target:'size',cleanup:true}),quantize({pattern:/^(NORMAL|TANGENT|TEXCOORD|COLOR)/,quantizeNormal:12,quantizeTexcoord:16,cleanup:true}));
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
  const result=join(tmp,i+'-packed.glb');
  await io.write(result,doc);
  const decoded=await io.read(result);
  assert.deepEqual(signature(decoded),expected,file);
  for(const texture of decoded.getRoot().listTextures()){
   const {format,width,height}=await sharp(texture.getImage()).metadata();
   assert(format==='webp'&&Math.max(width,height)<=2048,file);packedTexels+=width*height;
  }
  const a=statSync(input).size,b=statSync(result).size;from+=a;to+=b;
  console.log(file,a,'->',b,'bytes');
 }
 // Only publish after all models pass a decode and topology check.
 files.forEach((file,i)=>renameSync(join(tmp,i+'-packed.glb'),join(out,file)));
 copyFileSync(join(root,'node_modules/meshoptimizer/meshopt_decoder.mjs'),join(out,'meshopt-decoder.js'));
 copyFileSync(join(root,'node_modules/meshoptimizer/LICENSE.md'),join(out,'MESHOPT-LICENSE.md'));
 console.log({models:files.length,from,to,texels,packedTexels});
}finally{
 rmSync(tmp,{recursive:true,force:true});
}
