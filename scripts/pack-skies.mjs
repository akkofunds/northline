import sharp from 'sharp';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';

for(const label of ['midday','evening','overcast']){
 const raw={width:4096,height:1024,channels:3};
 const data=await readFile(join(process.argv[2],label+'.rgb'));
 await sharp(data,{raw}).webp({quality:94,effort:6}).toFile('public/assets/'+label+'.webp');
}
