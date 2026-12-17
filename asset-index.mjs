import {readdirSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';

// Keep the version independent of a deployment so changing a menu or a
// handling value never forces drivers to download the track again.
export function assetIndex(root){
 const files={};
 function visit(dir){
  for(const item of readdirSync(join(root,dir),{withFileTypes:true})){
   const key=dir+'/'+item.name;
   if(item.isDirectory())visit(key);
   else if(/\.(?:bin|glb|hdr|webp|jpg|woff2)$/.test(key)){
    const bytes=readFileSync(join(root,key));
    files[key]={rev:createHash('sha256').update(bytes).digest('hex').slice(0,16),size:bytes.length};
   }
  }
 }
 visit('assets');return files;
}
