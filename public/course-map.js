import {localMap} from './instruments.js';
import {RouteMap} from './route-map.js';

// The map follows the same Kaze GP route as lap timing.
export class CourseMap{
 constructor(canvas,course){
  this.canvas=canvas;this.course=course;this.expanded=false;
  this.panel=document.getElementById('map-panel');this.label=document.getElementById('map-label');
  this.next=document.getElementById('map-next');
  document.getElementById('map-toggle').onclick=()=>this.toggle();
  const xs=course.edges.map(e=>e.x),zs=course.edges.map(e=>e.z);
  this.bounds={left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...zs),bottom:Math.max(...zs)};
  this.paths=course.lines.map(line=>{
   const path=new Path2D();
   for(const [x,z] of line.points)path.lineTo(x,z);
   return path;
  });
 }
 toggle(){RouteMap.prototype.toggle.call(this);}
 update(car,others){
  if(performance.now()-(this.last||0)<50)return;
  this.last=performance.now();
  const canvas=this.canvas,c=canvas.getContext('2d'),dpr=RouteMap.prototype.resize.call(this);
  const w=canvas.width,h=canvas.height,full=this.expanded,{x,z}=car.position;
  if(!full)return localMap(canvas,car,others,this.paths,this.course);
  const hit={};this.course.near(x,z,hit);
  this.label.textContent=full?this.course.lines[0].name.toUpperCase():hit.edge?.line.name.toUpperCase()||'';
  this.next.textContent=(this.course.length/1000).toFixed(2)+' KM';
  const {left,right,top,bottom}=this.bounds;
  const scale=Math.min(w/(right-left+330),h/(bottom-top+390));
  const cx=(left+right)*.5,cz=(top+bottom)*.5;
  c.resetTransform();c.fillStyle='#f5f5f4';c.fillRect(0,0,w,h);
  c.translate(w*.5,h*.51);c.scale(scale,scale);
  c.translate(-cx,-cz);
  c.lineCap='round';c.lineJoin='round';
  c.strokeStyle='#25272b';c.lineWidth=(full?3:2.1)*dpr/scale;
  for(const path of this.paths)c.stroke(path);
  const size=dpr/scale;
  c.fillStyle='#cf422f';c.fillRect(5-1.5*size,-5*size,3*size,10*size);
  if(full&&w/dpr>=480&&h/dpr>=230){
   c.fillStyle='#484b52';c.textAlign='center';c.font='bold '+10*size+'px Arial';
   c.fillText('START / FINISH',5,19*size);
   for(const s of [480,2370,4360,5720,7060,8510,10550,12420,13640,15070]){
    const p=this.course.section(s);c.save();c.translate(p.x,p.z);c.rotate(Math.atan2(p.uz,p.ux));c.scale(size,size);
    c.beginPath();c.moveTo(-4,-4);c.lineTo(5,0);c.lineTo(-4,4);c.fill();c.restore();
   }
  }
  for(const o of others)if(o.player){
   c.fillStyle='#317bd8';c.beginPath();c.arc(o.x,o.z,4*dpr/scale,0,Math.PI*2);c.fill();
  }
  c.translate(x,z);c.rotate(car.heading);c.scale(dpr/scale,dpr/scale);
  c.fillStyle='#101114';c.strokeStyle='#fff';c.lineWidth=2;
  c.beginPath();c.moveTo(0,-10);c.lineTo(7,7);c.lineTo(0,4);c.lineTo(-7,7);c.closePath();c.fill();c.stroke();
 }
}
