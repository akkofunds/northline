// Deterministic road masks in physical units. The source albedo and normals
// remain separate so changing the road scale does not stretch the aggregate.
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const width=1536,height=2048,ppm=86;
let seed=8522;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const pixels=Buffer.alloc(width*height*3);
function dab(x,y,w,h,channel,amount){
 for(let v=Math.floor(y-h);v<=y+h;v++)for(let u=Math.floor(x-w);u<=x+w;u++){
  const r=(u-x)**2/(w*w)+(v-y)**2/(h*h);
  if(r>=1)continue;
  const i=3*((v+height)%height*width+(u+width)%width)+channel;
  pixels[i]=Math.max(pixels[i],Math.floor(amount*Math.min(1,(1-r)*1.9)));
 }
}

// Repaired frost fractures, with branching hairlines and coarse edges.
function split(x,y,heading,steps,radius){
 let angle=heading;
 for(let k=0;k<steps;k++){
  angle=.86*angle+.14*heading+.83*(random()-.5);
  const dx=Math.cos(angle),dy=Math.sin(angle);
  const r=radius*(.72+.45*random())*(1-.6*k/steps);
  for(let i=0;i<4;i++){
   x+=dx+.47*(random()-.5);y+=dy+.47*(random()-.5);
   dab(x,y,r+2,r+2,0,76);
   dab(x,y,r,r,0,185+67*random());
  }
  if(radius>2.2&&random()<.042)split(x,y,angle+(random()<.5?1:-1),8+17*random(),radius*.49);
 }
}
for(let i=0;i<13;i++){
 const angle=Math.floor(random()*4)*Math.PI*.5+.25*(random()-.5);
 split(width*random(),height*random(),angle,24+random()*138,1.6+random()*2.7);
}
// Longitudinal grain. Use a separate UV for each wheel path.
for(let i=0;i<1950;i++){
 const x=width*random(),y=height*random(),run=8+random()**2*304;
 dab(x,y,.7+random()*2.3,run,1,80+165*random());
}
// A sparse scatter of clumps of discarded tyre rubber in the runoff.
for(let j=0;j<560;j++){
 const x=width*random(),y=height*random();
 for(let k=0;k<13;k++){
  const size=(.006+random()**3*.039)*ppm;
  dab(x+84*(random()-.5),y+156*(random()-.5),size,size*(1+random()),2,87+164*random());
 }
}
for(let i=0;i<pixels.length;i++)pixels[i]=Math.round(pixels[i]/17)*17;
await sharp(pixels,{raw:{width,height,channels:3}}).webp({lossless:true,effort:5})
 .toFile(fileURLToPath(new URL('../public/assets/asphalt-wear.webp',import.meta.url)));
