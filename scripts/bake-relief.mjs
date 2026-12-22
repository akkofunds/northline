// Generate a tileable height, gradient and drainage field. No source images.
// Run with node scripts/bake-relief.mjs when changing the erosion model.
import sharp from 'sharp';
import {fileURLToPath} from 'node:url';
const n=1024,mask=n-1,size=n*n;
const field=new Float32Array(size),flux=new Float32Array(size);
let seed=671;
const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const cell=(x,y)=>(x&mask)+(y&mask)*n;
const smooth=x=>x*x*(3-2*x);
for(let step=128;step>=2;step/=2){
 const grid=Float32Array.from({length:size/step**2},()=>random()-.5);
 const m=n/step,at=(x,y)=>grid[(x&(m-1))+(y&(m-1))*m];
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const X=x/step,Y=y/step,i=X|0,j=Y|0,u=smooth(X-i),v=smooth(Y-j);
  const h=(at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v;
  field[cell(x,y)]+=step*(.32-Math.abs(h))*.96;
 }
}
// Downhill flow carries loose material into couloirs. Wrap at every
// boundary so each channel tiles across all projections and mip levels.
for(let p=0;p<490000;p++){
 let x=random()*n,y=random()*n,vx=0,vy=0,silt=0,water=1;
 for(let i=0;i<56;i++){
  const X=x|0,Y=y|0,u=x-X,v=y-Y,a=cell(X,Y),b=cell(X+1,Y),c=cell(X,Y+1),d=cell(X+1,Y+1);
  const dx=(field[b]-field[a])*(1-v)+(field[d]-field[c])*v;
  const dy=(field[c]-field[a])*(1-u)+(field[d]-field[b])*u;
  vx=.44*vx-dx;vy=.44*vy-dy-.17;
  const len=Math.sqrt(vx*vx+vy*vy)+.00001;
  vx/=len;vy/=len;
  const capacity=Math.max(0,.16*water*(.17*vy*-1-vx*dx-vy*dy));
  const change=(silt-capacity)*(silt>capacity?.26:.21);
  field[a]+=change*(1-u)*(1-v);field[b]+=change*u*(1-v);
  field[c]+=change*(1-u)*v;field[d]+=change*u*v;
  silt-=change;water*=.97;flux[a]+=water;
  x+=vx;y+=vy;
  if(x<0)x+=n;if(y<0)y+=n;if(x>=n)x-=n;if(y>=n)y-=n;
 }
}
const data=new Uint8ClampedArray(4*size);
for(let y=0;y<n;y++)for(let x=0;x<n;x++){
 const k=cell(x,y);
 const dx=field[cell(x-1,y)]-field[cell(x+1,y)],dy=field[cell(x,y-1)]-field[cell(x,y+1)];
 data[k*4]=128+dx*51;data[k*4+1]=128+dy*51;
 data[k*4+2]=128+(field[k]-35)*2.75;
 data[k*4+3]=16+Math.min(238,Math.round(Math.log1p(flux[k])*2.7)*14);
}
await sharp(Buffer.from(data.buffer),{raw:{width:n,height:n,channels:4}})
 .webp({quality:89,effort:5,smartSubsample:true}).toFile(fileURLToPath(new URL('../public/assets/alpine/relief.webp',import.meta.url)));
