import * as THREE from './assets/three.module.js';
import {ATLAS_WIDTH as W,ATLAS_HEIGHT as H,BAND,WHITE,SIGNS,slotRect,FACADE_SLOT,NEON_SLOT} from './atlas-layout.js';

// Procedural trim sheet: painted once at load (~1024x2048), no image downloads.
function rng(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296;};}
// Smooth value noise that tiles across the atlas width (bands repeat along U).
function field(h,cellX,cellY,seed){
 const gw=Math.max(1,Math.round(W/cellX)),gh=Math.ceil(h/cellY)+2,r=rng(seed),g=new Float32Array(gw*gh);
 for(let i=0;i<g.length;i++)g[i]=r();
 const out=new Float32Array(W*h),sx=gw/W;
 for(let y=0;y<h;y++){
  const fy=y/cellY,iy=Math.floor(fy),ty=fy-iy,wy=ty*ty*(3-2*ty),r0=iy*gw,r1=r0+gw;
  for(let x=0;x<W;x++){
   const fx=x*sx,ix=Math.floor(fx),tx=fx-ix,wx=tx*tx*(3-2*tx),x0=ix%gw,x1=(ix+1)%gw;
   const top=g[r0+x0]+(g[r0+x1]-g[r0+x0])*wx,bottom=g[r1+x0]+(g[r1+x1]-g[r1+x0])*wx;
   out[y*W+x]=top+(bottom-top)*wy;
  }
 }
 return out;
}
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const bump=(t,c,w)=>Math.max(0,1-Math.abs(t-c)/w)**2;

function paintBand(data,band,shader){
 const out=[0,0,0];
 for(let y=0;y<band.h;y++){const t=(y+.5)/band.h;for(let x=0;x<W;x++){shader(x,y,t,out);const o=((band.y+y)*W+x)*4;data[o]=out[0];data[o+1]=out[1];data[o+2]=out[2];data[o+3]=255;}}
 // Bleed the outer rows into the padding so mipmaps don't mix neighbouring bands.
 for(let k=1;k<=4;k++)for(const [from,to] of [[band.y,band.y-k],[band.y+band.h-1,band.y+band.h-1+k]]){if(to<0||to>=H)continue;data.copyWithin(to*W*4,from*W*4,(from+1)*W*4);}
}

function asphalt(data){
 const b=BAND.lane,fine=field(b.h,4,4,11),mid=field(b.h,24,14,12),large=field(b.h,160,90,13),seal=field(b.h,256,3,14),grain=rng(15);
 paintBand(data,b,(x,y,t,o)=>{
  const i=y*W+x,track=bump(t,.25,.11)+bump(t,.75,.11),g=grain();
  let v=100+(g-.5)*(26-track*9)+(fine[i]-.5)*12+(mid[i]-.5)*10+(large[i]-.5)*13-track*12-bump(t,.5,.05)*4;
  if(g>.988)v+=30;                              // light aggregate
  if(Math.abs(seal[i]-.5)<.006&&large[i]>.45)v-=18; // sealed cracks
  o[0]=v*.97;o[1]=v*.99;o[2]=v*1.03;
 });
}
function paint(data){
 const b=BAND.paint,wear=field(b.h,8,5,21),grain=rng(22);
 paintBand(data,b,(x,y,t,o)=>{const w=Math.min(1,Math.max(0,(wear[y*W+x]-.66)*3.2)),edge=1-.12*(bump(t,0,.12)+bump(t,1,.12));let v=(236+(grain()-.5)*16)*edge;v=v*(1-w*.55)+70*w*.55;o[0]=v;o[1]=v*.992;o[2]=v*.955;});
}
function concrete(data){
 const b=BAND.concrete,fine=field(b.h,3,3,31),mid=field(b.h,22,16,32),stain=field(b.h,140,40,33),grain=rng(34);
 paintBand(data,b,(x,y,t,o)=>{
  const i=y*W+x,joint=x%512,grime=smooth(.2,0,t)+smooth(.8,1,t);
  let v=180+(grain()-.5)*16+(fine[i]-.5)*10+(mid[i]-.5)*14+(stain[i]-.5)*20-bump(t,.5,.06)*8;
  if(joint<2)v-=55;else if(joint===2)v+=12;
  v*=1-.34*grime*(.7+.6*stain[i]);
  o[0]=v*(1+.02*grime);o[1]=v*.985;o[2]=v*(.95-.05*grime);
 });
}
function grass(data){
 const b=BAND.grass,f1=field(b.h,5,5,41),f2=field(b.h,30,24,42),f3=field(b.h,170,60,43),grain=rng(44);
 paintBand(data,b,(x,y,t,o)=>{
  const i=y*W+x,g=grain(),n=.5+(f1[i]-.5)*.5+(f2[i]-.5)*.65+(f3[i]-.5)*.5+(g-.5)*.3,k=Math.min(1,Math.max(0,n)),blade=g<.07?.72:1;
  let r=(64+54*k)*blade,gg=(88+50*k)*blade,bb=(40+24*k)*blade;
  const edge=smooth(.2,.05,t);r=r*(1-edge)+(120+(g-.5)*30)*edge;gg=gg*(1-edge)+(114+(g-.5)*30)*edge;bb=bb*(1-edge)+(102+(g-.5)*28)*edge;
  o[0]=r;o[1]=gg;o[2]=bb;
 });
}
function steel(data){
 const b=BAND.steel,streak=field(b.h,90,2,51),grain=rng(52);
 paintBand(data,b,(x,y,t,o)=>{const shade=.8+.2*Math.cos(t*Math.PI*4),v=172*shade+(grain()-.5)*7+(streak[y*W+x]-.5)*16;o[0]=v*.95;o[1]=v*.99;o[2]=v*1.04;});
}
function rock(data){
 const b=BAND.rock,f1=field(b.h,6,6,61),f2=field(b.h,28,18,62),f3=field(b.h,110,50,63),crack=field(b.h,40,12,64),grain=rng(65);
 paintBand(data,b,(x,y,t,o)=>{
  const i=y*W+x,n=(f1[i]-.5)*.5+(f2[i]-.5)*.9+(f3[i]-.5)*.7,strata=Math.sin(t*46+f3[i]*7)*.5+.5;
  let v=108+n*72+(strata-.5)*20+(grain()-.5)*12;if(Math.abs(crack[i]-.5)<.014)v-=38;
  const moss=smooth(.22,0,t)*Math.max(0,f2[i]-.35)*1.4;
  o[0]=(v*1.05)*(1-moss)+88*moss;o[1]=v*(1-moss)+104*moss;o[2]=(v*.91)*(1-moss)+66*moss;
 });
}
function tiles(data){
 const b=BAND.tile,dirt=field(b.h,40,20,71),grain=rng(72),shade=rng(73),tone=new Float32Array(32*5);for(let i=0;i<tone.length;i++)tone[i]=(shade()-.5)*12;
 paintBand(data,b,(x,y,t,o)=>{
  const row=Math.floor(y/25.6),col=Math.floor(x/32),grout=x%32<2||y-row*25.6<1.6,stripe=t>.08&&t<.15,g=(grain()-.5)*6;
  let r,gg,bb;
  if(stripe){r=222;gg=128;bb=38;}else if(grout){r=gg=bb=146;}else{const v=tone[(row%5)*32+col%32];r=228+v;gg=224+v;bb=210+v;}
  const grime=smooth(.7,1,t)*(.25+.4*dirt[y*W+x]);o[0]=(r+g)*(1-grime);o[1]=(gg+g)*(1-grime);o[2]=(bb+g)*(1-grime*1.1);
 });
}
function gravel(data){
 const b=BAND.gravel,f=field(b.h,4,4,81),grain=rng(82);
 paintBand(data,b,(x,y,t,o)=>{const v=112+(grain()-.5)*52+(f[y*W+x]-.5)*30;o[0]=v;o[1]=v*.97;o[2]=v*.92;});
}

function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
function arrow(ctx,kind,cx,cy,size){
 ctx.save();ctx.translate(cx,cy);ctx.rotate({up:0,left:-Math.PI/2,right:Math.PI/2,upright:Math.PI/4}[kind]||0);
 ctx.beginPath();ctx.moveTo(0,-size);ctx.lineTo(size*.62,-size*.22);ctx.lineTo(size*.2,-size*.22);ctx.lineTo(size*.2,size);ctx.lineTo(-size*.2,size);ctx.lineTo(-size*.2,-size*.22);ctx.lineTo(-size*.62,-size*.22);ctx.closePath();ctx.fill();ctx.restore();
}
function fitText(ctx,text,max,size,weight='bold'){let s=size;do{ctx.font=`${weight} ${s}px Arial, Helvetica, sans-serif`;s-=2;}while(ctx.measureText(text).width>max&&s>10);}
function drawSign(ctx,slot,sign){
 const r=slotRect(slot),meet=sign.style==='meet';ctx.save();ctx.translate(r.x,r.y);
 ctx.fillStyle=meet?'#0f191e':'#0c6a3e';ctx.fillRect(0,0,512,128);
 roundRect(ctx,7,7,498,114,13);ctx.lineWidth=5;ctx.strokeStyle=meet?'#b8efcf':'#f3f5ef';ctx.stroke();
 let left=28,right=486;
 if(sign.shield){ctx.fillStyle='#f3f5ef';ctx.beginPath();ctx.moveTo(30,26);ctx.lineTo(86,26);ctx.lineTo(86,74);ctx.quadraticCurveTo(86,98,58,108);ctx.quadraticCurveTo(30,98,30,74);ctx.closePath();ctx.fill();ctx.fillStyle='#0c6a3e';fitText(ctx,sign.shield,46,34);ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(sign.shield,58,64);left=104;}
 if(sign.arrow){ctx.fillStyle=meet?'#b8efcf':'#f3f5ef';if(sign.arrow==='left'){arrow(ctx,'left',58,64,34);left=Math.max(left,104);}else{arrow(ctx,sign.arrow,456,64,34);right=414;}}
 if(sign.exit){ctx.fillStyle='#f3f5ef';roundRect(ctx,right-96,14,92,30,6);ctx.fill();ctx.fillStyle='#0c6a3e';ctx.font='bold 21px Arial, Helvetica, sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(sign.exit,right-50,30);}
 ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.fillStyle=meet?'#e9fff3':'#f3f5ef';
 const titleMax=right-left-(sign.exit?104:0);fitText(ctx,sign.title,titleMax,50);ctx.fillText(sign.title,left,70);
 ctx.fillStyle=meet?'#b8efcf':'#e5ebe3';fitText(ctx,sign.sub,right-left,25);ctx.fillText(sign.sub,left,104);
 ctx.restore();
}
function drawFacade(ctx){
 const r=slotRect(FACADE_SLOT);ctx.save();ctx.translate(r.x,r.y);
 const g=ctx.createLinearGradient(0,0,0,128);g.addColorStop(0,'#3a2c22');g.addColorStop(.55,'#c58a4a');g.addColorStop(1,'#ffd9a0');ctx.fillStyle=g;ctx.fillRect(0,0,512,128);
 ctx.fillStyle='#1b2226';for(let x=0;x<=512;x+=64)ctx.fillRect(x-3,0,6,128);ctx.fillRect(0,0,512,8);ctx.fillRect(0,120,512,8);ctx.fillRect(0,70,512,4);
 ctx.globalAlpha=.25;ctx.fillStyle='#000';for(let x=20;x<512;x+=64){ctx.fillRect(x,88,24,32);ctx.fillRect(x+30,96,14,24);}ctx.restore();
}
function drawNeon(ctx){
 const r=slotRect(NEON_SLOT);ctx.save();ctx.translate(r.x,r.y);ctx.fillStyle='#05080a';ctx.fillRect(0,0,512,128);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 70px Arial, Helvetica, sans-serif';ctx.shadowColor='#b8efcf';ctx.shadowBlur=22;ctx.fillStyle='#d9fff0';ctx.fillText('NORTHLINE',256,68);ctx.shadowBlur=0;ctx.fillText('NORTHLINE',256,68);ctx.restore();
}

export function createSceneryAtlas(anisotropy=4){
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
 const ctx=canvas.getContext('2d',{willReadFrequently:false}),image=ctx.createImageData(W,H),data=image.data;
 for(let i=3;i<data.length;i+=4)data[i]=255;
 asphalt(data);paint(data);concrete(data);grass(data);steel(data);rock(data);tiles(data);gravel(data);
 for(let y=WHITE.y-8;y<WHITE.y+WHITE.h+8;y++)for(let x=0;x<WHITE.x+WHITE.w+8;x++){const o=(y*W+x)*4;data[o]=data[o+1]=data[o+2]=255;}
 ctx.putImageData(image,0,0);
 SIGNS.forEach((sign,slot)=>drawSign(ctx,slot,sign));drawFacade(ctx);drawNeon(ctx);
 const texture=new THREE.CanvasTexture(canvas);
 Object.assign(texture,{colorSpace:THREE.SRGBColorSpace,wrapS:THREE.RepeatWrapping,wrapT:THREE.ClampToEdgeWrapping,anisotropy,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,generateMipmaps:true});
 return texture;
}

// Soft round glow for lamp halos (additive sprites).
export function createGlowTexture(){
 const c=document.createElement('canvas');c.width=c.height=64;const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,0,32,32,32);
 g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.12,'rgba(255,240,215,.85)');g.addColorStop(.4,'rgba(255,200,140,.22)');g.addColorStop(1,'rgba(255,180,120,0)');
 ctx.fillStyle=g;ctx.fillRect(0,0,64,64);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
}
