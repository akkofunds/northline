import {Atlas} from './atlas.js';
import {GRAND,ROAD_SAMPLES,frame,localS} from './track.js';
import {SECTORS,BORES,CROSSINGS,sectorAt,LOWER_LAKE,RESERVOIR} from './grand-loop.js';

const S=ROAD_SAMPLES[GRAND.index];
function section(from,to,step){
 const path=new Path2D();
 for(let s=from;s<to;s+=step){
  const i=Math.floor((s%GRAND.length)/S.step);
  path.lineTo(S.x[i],S.z[i]);
 }
 return path;
}
// Shade the same carved terrain that the driver sees. A single pixel
// represents a 28 m sample. Cache the result across map openings.
function relief({heights:h,n,pitch,x0,z0,extent}){
 const map=document.createElement('canvas');map.width=map.height=extent;
 const c=map.getContext('2d'),pixels=c.createImageData(extent,extent);
 for(let j=0;j<extent;j++)for(let i=0;i<extent;i++){
  const k=j*n+i,y=h[k],p=4*(j*extent+i);
  const rise=(h[k+1]+h[k+n]-2*y)/pitch;
  const slope=Math.max(-1,Math.min(1,.84*rise));
  const contour=Math.floor(y/125)!==Math.floor(h[k+n]/125)||Math.floor(y/125)!==Math.floor(h[k+1]/125);
  const light=13+24*slope+Math.min(1,Math.max(0,y/1760))*42+(contour?16:0);
  const water=y<LOWER_LAKE;
  pixels.data[p]=water?9:9+light*.69;
  pixels.data[p+1]=water?79:25+light*.83;
  pixels.data[p+2]=water?105:37+light;
  pixels.data[p+3]=255;
 }
 c.putImageData(pixels,0,0);
 c.setTransform(1/pitch,0,0,1/pitch,-x0/pitch,-z0/pitch);
 c.strokeStyle='#0a4762';c.lineWidth=RESERVOIR.width*2;
 c.stroke(section(RESERVOIR.from,RESERVOIR.to,24));
 return map;
}

function profile(c,s,x,y,w){
 const h=54,dx=w/GRAND.length,dy=h/800;
 c.translate(x,y);
 c.fillStyle='#91b7c5';c.font='bold 11px Barlow,sans-serif';
 c.fillText('E L E V A T I O N',0,0);
 c.fillStyle='#f3faff';c.font='italic bold 32px Barlow,sans-serif';
 const metres=frame(GRAND.start+s).y;
 c.fillText(Math.round(metres)+' m',-1,34);
 c.translate(0,54);
 c.beginPath();
 for(let i=0;i<S.count;i+=32)c.lineTo(i*S.step*dx,h-S.y[i]*dy);
 c.lineTo(w,h-S.y[0]*dy);
 c.strokeStyle='#93c7da';c.lineWidth=1.4;c.stroke();
 c.lineTo(w,h);c.lineTo(0,h);c.closePath();
 const gradient=c.createLinearGradient(0,0,0,h);
 gradient.addColorStop(0,'#92eaff70');gradient.addColorStop(1,'#84d5ed09');
 c.fillStyle=gradient;c.fill();
 c.strokeStyle='#b2dcec5c';c.lineWidth=1;c.beginPath();c.moveTo(0,h);c.lineTo(w,h);c.stroke();
 c.strokeStyle='#55e5ff';c.beginPath();c.moveTo(s*dx,0);c.lineTo(s*dx,h);c.stroke();
 c.fillStyle='#58f2ff';c.beginPath();c.arc(s*dx,h-metres*dy,3.6,0,Math.PI*2);c.fill();
 c.fillStyle='#bdd7e2';c.font='bold 11px Barlow,sans-serif';
 c.fillText('0 MI',0,h+17);c.textAlign='right';c.fillText('40 MI',w,h+17);
}
export class GrandMap extends Atlas{
 constructor(canvas){
  super(canvas,GRAND.name,'40.0 mi  /  64.4 km');
  this.route={x0:Math.min(...S.x),x1:Math.max(...S.x),z0:Math.min(...S.z),z1:Math.max(...S.z)};
  const loops=section(0,S.length,14);loops.closePath();
  this.paths={loops,ramps:new Path2D()};
 }
 survey(c,u){
  if(this.terrain){
   const {x0,z0,pitch,extent}=this.terrain;
   this.shading??=relief(this.terrain);
   c.save();
   c.drawImage(this.shading,x0,z0,extent*pitch,extent*pitch);
   // Feather the atlas at the edges instead of cutting off the raster.
   const {a,e,f}=c.getTransform(),{width:w,height:h}=c.canvas;
   c.resetTransform();
   const shade=c.createLinearGradient(0,0,w,0);
   for(const t of [0,.12,.26,.74,.88,1])shade.addColorStop(t,t===0||t===1?'#08131ffb':t===.12||t===.88?'#0a1523ef':'#0e192732');
   c.fillStyle=shade;c.fillRect(0,0,w,h);
   c.strokeStyle='#bcf0ff0d';c.lineWidth=1;c.beginPath();
   const grid=Math.max(34,2000*a);
   for(let x=e%grid;x<w;x+=grid){c.moveTo(x,0);c.lineTo(x,h);}
   for(let y=f%grid;y<h;y+=grid){c.moveTo(0,y);c.lineTo(w,y);}
   c.stroke();c.restore();
  }
  for(const [color,width] of [['#07111c',11],['#486077',7],['#eef5fb',3.8]]){
   c.strokeStyle=color;c.lineWidth=width*u;c.stroke(this.paths.loops);
  }
  for(const [list,col] of [[BORES,'#8995af'],[CROSSINGS,'#1ccddd']]){
   c.strokeStyle=col;
   for(const [s,end] of list)c.stroke(section(s,end,16));
  }
  const small=this.canvas.clientWidth<740||(this.route.x1-this.route.x0)/u<500;
  SECTORS.forEach(({name,start},i)=>{
   const p=frame(GRAND.start+start);
   c.save();c.translate(p.x,p.z);c.scale(u,u);
   c.fillStyle='#ff7037';c.strokeStyle='#102036';c.lineWidth=2;
   c.beginPath();c.arc(0,0,4.9,0,7);c.fill();c.stroke();
   if(!small||i%2===0){
    const right=i===2||i===3;
    c.textAlign=right?'right':'left';c.font='bold '+(small?10:13)+'px Barlow,sans-serif';
    c.lineWidth=4;c.fillStyle='#f5f8fc';
    const x=right?-8:8,y=[-21,-12,-10,-14,16,21,19,-12,-12,-17,-11,-12][i];
    c.strokeText(name,x,y);c.fillText(name,x,y);
   }
   c.restore();
  });
 }
 highlight(c,u,car){
  const s=localS(car.distance),area=sectorAt(s);
  c.lineWidth=5*u;c.strokeStyle='#36f0ff';c.stroke(section(s,s+1750,16));
  const {a,e}=c.getTransform(),dpr=u*a;
  const margin=(e+a*this.route.x0)/dpr;
  if(margin>196&&c.canvas.height/dpr>218){
   c.save();c.setTransform(dpr,0,0,dpr,0,0);
   const w=Math.min(205,margin-60),left=(margin-w)*.5;
   profile(c,s,left,Math.max(30,c.canvas.height/dpr*.5-60),w);
   c.restore();
   c.save();c.setTransform(dpr,0,0,dpr,c.canvas.width/dpr-left-w,c.canvas.height/dpr*.5-61);
   c.font='bold 11px Barlow,sans-serif';c.fillStyle='#91b7c5';c.fillText('U P   A H E A D',0,0);
   const index=SECTORS.indexOf(area);
   for(let i=1;i<=3;i++){
    const next=SECTORS[(index+i)%SECTORS.length];
    const miles=((next.start-s+GRAND.length)%GRAND.length)/1609.344;
    c.textAlign='left';c.fillStyle='#eef9ff';c.font='bold 15px Barlow,sans-serif';
    c.fillText(next.name,0,i*35,w-51);
    c.textAlign='right';c.fillStyle='#86daef';c.font='bold 12px Barlow,sans-serif';
    c.fillText((miles<.1?'<0.1':miles.toFixed(1))+' mi',w,i*35);
    c.fillStyle='#93bfce38';c.fillRect(0,i*35+10,w,1);
   }
   c.restore();
  }
  return area.name+'   /   Mile '+(s/1609.344).toFixed(1)+' of 40';
 }
}
