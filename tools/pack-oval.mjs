// Re-run with: node tools/pack-oval.mjs path/to/the-original.glb
// Node built-ins only. The byte ranges include the original GLB header,
// embedded images and padding, so concatenation after inflation is exact.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const data=readFileSync(process.argv[2]);
const manifest={bytes:data.length,sha256:createHash('sha256').update(data).digest('hex'),parts:[]};
const dir=new URL('../public/assets/oval/',import.meta.url);
mkdirSync(dir,{recursive:true});
const bin=28+data.readUInt32LE(12);
const json=JSON.parse(data.toString('utf8',20,bin-8));
const offsets=[0,...json.images.map(im=>bin+json.bufferViews[im.bufferView].byteOffset),data.length];
for(let i=0;i<offsets.length-1;i++){
 const group=[];
 for(let p=offsets[i];p<offsets[i+1];p+=32*1024*1024){
  const file=i+'-'+group.length+'.bin';
  const slice=data.subarray(p,Math.min(p+32*1024*1024,offsets[i+1]));
  writeFileSync(new URL(file,dir),i?slice:gzipSync(slice,{level:6}));
  group.push(file);
 }
 manifest.parts.push(group);
}
writeFileSync(new URL('manifest.json',dir),JSON.stringify(manifest,null,2)+'\n');
