import {RouteMap} from './route-map.js';

// The map follows the same cone-marked racing line as lap timing.
export class CourseMap{
 constructor(canvas,course){
  this.canvas=canvas;this.course=course;this.expanded=false;
  this.panel=document.getElementById('map-panel');this.label=document.getElementById('map-label');
  this.next=document.getElementById('map-next');
  document.getElementById('map-toggle').onclick=()=>this.toggle();
  this.gp=course.length>5000;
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
  const hit={};this.course.near(x,z,hit);
  this.label.textContent=full?this.course.lines[0].name.toUpperCase():hit.edge?.line.name.toUpperCase()||'';
  this.next.textContent=(this.course.length/1000).toFixed(2)+' KM';
  const scale=this.gp?Math.min(w/2140,h/1180):Math.min(w/530,h/(full?360:393));
  const cx=this.gp?-85:full?72:41,cz=this.gp?-470:-161;
  c.resetTransform();c.fillStyle='#f5f5f4';c.fillRect(0,0,w,h);
  c.translate(w*.5,h*.53);c.scale(scale,scale);
  c.translate(-cx,-cz);
  c.lineCap='round';c.lineJoin='round';
  c.strokeStyle='#25272b';c.lineWidth=2.9*dpr/scale;
  for(const path of this.paths)c.stroke(path);
  c.fillStyle='#cf422f';if(this.gp)c.fillRect(-10,-52,30,104);else c.fillRect(5,-39,7,22);
  c.fillStyle='#484b52';c.textAlign='center';c.font='bold '+(full?13:9)*dpr/scale+'px Arial';if(full)c.fillText('START / FINISH',0,this.gp?-78:-4);
  for(const o of others)if(o.player){
   c.fillStyle='#317bd8';c.beginPath();c.arc(o.x,o.z,4*dpr/scale,0,Math.PI*2);c.fill();
  }
  c.translate(x,z);c.rotate(car.heading);c.scale(dpr/scale,dpr/scale);
  c.fillStyle='#101114';c.strokeStyle='#fff';c.lineWidth=2;
  c.beginPath();c.moveTo(0,-10);c.lineTo(7,7);c.lineTo(0,4);c.lineTo(-7,7);c.closePath();c.fill();c.stroke();
 }
}
