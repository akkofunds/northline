import {RouteMap} from './route-map.js';

// Use the same samples as tyre contact. Retain the HUD and M shortcut
// on both the winding road network and the closed track.
export class CourseMap{
 constructor(canvas,course){
  this.canvas=canvas;this.course=course;this.expanded=false;
  this.panel=document.getElementById('map-panel');this.label=document.getElementById('map-label');
  this.next=document.getElementById('map-next');
  document.getElementById('map-toggle').onclick=()=>this.toggle();
  this.track=course.lines.length===1;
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
  this.label.textContent=full?(this.track?'SEIRAN CIRCUIT':'TOKYO  ·  '+Math.round(this.course.length/1000)+' KM'):hit.edge?.line.name.toUpperCase()||'';
  this.next.textContent=this.track?(this.course.length/1000).toFixed(2)+' KM':'FREE ROAM';
  const wide=full||this.track;
  const scale=this.track?Math.min(w/530,h/(full?360:393)):full?Math.min(w/6600,h/4040):.28*dpr;
  const cx=this.track?(full?72:41):full?0:x,cz=this.track?-161:full?-305:z;
  c.resetTransform();c.fillStyle='#f5f5f4';c.fillRect(0,0,w,h);
  c.translate(w*.5,h*(wide?.53:.65));c.scale(scale,scale);
  if(!wide)c.rotate(-car.heading);
  c.translate(-cx,-cz);
  c.lineCap='round';c.lineJoin='round';
  c.strokeStyle='#25272b';c.lineWidth=(this.track?2.9:full?2:3)*dpr/scale;
  for(const path of this.paths)c.stroke(path);
  if(this.track){
   c.fillStyle='#cf422f';c.fillRect(5,-39,7,22);
   c.fillStyle='#484b52';c.textAlign='center';c.font='bold '+(full?13:9)*dpr/scale+'px Arial';if(full)c.fillText('START / FINISH',0,-4);
  }else if(full){
   c.font='bold '+11*dpr/scale+'px Arial';c.lineWidth=4*dpr/scale;
   c.strokeStyle='#f5f5f4';c.fillStyle='#292929';c.textAlign='center';
   for(const [name,a,b] of this.course.places){c.strokeText(name,a,b);c.fillText(name,a,b);}
  }
  for(const o of others)if(o.player){
   c.fillStyle='#317bd8';c.beginPath();c.arc(o.x,o.z,4*dpr/scale,0,Math.PI*2);c.fill();
  }
  c.translate(x,z);c.rotate(car.heading);c.scale(dpr/scale,dpr/scale);
  c.fillStyle='#101114';c.strokeStyle='#fff';c.lineWidth=2;
  c.beginPath();c.moveTo(0,-10);c.lineTo(7,7);c.lineTo(0,4);c.lineTo(-7,7);c.closePath();c.fill();c.stroke();
 }
}
