// Run from the repo root with Poly Haven Fir Tree 01's 1K textures directory.
import sharp from 'sharp';
import {join} from 'node:path';

const path=s=>join(process.argv[2],'fir_tree_01_'+s+'_1k.png');
const alpha=await sharp(path('twig_alpha')).greyscale().raw().toBuffer();
await sharp(path('twig_diff')).ensureAlpha().raw().toBuffer().then(data=>{
 for(let i=0;i<alpha.length;i++)data[i*4+3]=alpha[i];
 return sharp(data,{raw:{width:1024,height:1024,channels:4}})
  .webp({quality:93,alphaQuality:100}).toFile('public/assets/alpine/needles.webp');
});
await sharp(path('bark_diff')).resize(768).webp({quality:89}).toFile('public/assets/alpine/bark.webp');
