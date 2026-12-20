import {Atlas} from './atlas.js';
import {GRAND,ROAD_SAMPLES,frame,localS} from './track.js';
import {SECTORS,BORES,CROSSINGS,sectorAt} from './grand-loop.js';

const S=ROAD_SAMPLES[GRAND.index];
function section(from,to,step){
 const path=new Path2D();
 for(let s=from;s<to;s+=step){
  const i=Math.floor((s%GRAND.length)/S.step);
  path.lineTo(S.x[i],S.z[i]);
 }
 return path;
}
export class GrandMap extends Atlas{
 constructor(canvas){
  super(canvas,GRAND.name,'40.0 mi  /  64.4 km');
  this.route={x0:Math.min(...S.x),x1:Math.max(...S.x),z0:Math.min(...S.z),z1:Math.max(...S.z)};
  const loops=section(0,S.length,14);loops.closePath();
  this.paths={loops,ramps:new Path2D()};
 }
 survey(c,u){
  for(const [color,width] of [['#07111c',11],['#486077',7],['#eef5fb',3.8]]){
   c.strokeStyle=color;c.lineWidth=width*u;c.stroke(this.paths.loops);
  }
  for(const [list,col] of [[BORES,'#8995af'],[CROSSINGS,'#1ccddd']]){
   c.strokeStyle=col;
   for(const [s,end] of list)c.stroke(section(s,end,16));
  }
  const small=this.canvas.clientWidth<740;
  SECTORS.forEach(({name,start},i)=>{
   const p=frame(GRAND.start+start);
   c.save();c.translate(p.x,p.z);c.scale(u,u);
   c.fillStyle='#ff7037';c.strokeStyle='#102036';c.lineWidth=2;
   c.beginPath();c.arc(0,0,4.9,0,7);c.fill();c.stroke();
   if(!small||i%2===0){
    const right=i>=2&&i<=4;
    c.textAlign=right?'right':'left';c.font='bold '+(small?10:13)+'px Barlow,sans-serif';
    c.lineWidth=4;c.fillStyle='#f5f8fc';
    const x=right?-8:8,y=[-21,-12,-10,-10,-12,-13,19,-12,-12,-12,18,-12][i];
    c.strokeText(name,x,y);c.fillText(name,x,y);
   }
   c.restore();
  });
 }
 highlight(c,u,car){
  const s=localS(car.distance),area=sectorAt(s);
  c.lineWidth=5*u;c.strokeStyle='#36f0ff';c.stroke(section(s,s+1750,16));
  return area.name+'   /   Mile '+(s/1609.344).toFixed(1)+' of 40';
 }
}
