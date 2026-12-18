import {Atlas} from './atlas.js';
import {GP_KM,GP_LAPS} from './gp-path.js';

export class CourseMap extends Atlas {
 constructor(canvas,course){
  super(canvas,'Kaze GP',GP_KM+' km  /  '+GP_LAPS+' laps');
  this.course=course;this.hit={};this.point={};
  const xs=course.edges.map(e=>e.x),zs=course.edges.map(e=>e.z);
  this.route={x0:Math.min(...xs),x1:Math.max(...xs),z0:Math.min(...zs),z1:Math.max(...zs)};
  this.paths=course.lines.map(line=>{
   const path=new Path2D();
   for(const [x,z] of line.points)path.lineTo(x,z);
   return path;
  });
 }
 survey(c,u){
  const course=this.course;
  for(const [color,width] of [['#070d15',11],['#4a6175',7],['#d9e4ef',3.6]]){
   c.strokeStyle=color;c.lineWidth=width*u;
   for(const path of this.paths)c.stroke(path);
  }
  for(let i=0;i<12;i++){
   const p=course.section(course.length*(i+.32)/12);
   c.save();c.translate(p.x,p.z);c.rotate(Math.atan2(p.uz,p.ux));c.scale(u,u);
   c.beginPath();c.moveTo(-5,-4);c.lineTo(4,0);c.lineTo(-5,4);
   c.lineWidth=5;c.strokeStyle='#142231';c.stroke();c.strokeStyle='#fff';c.lineWidth=2;c.stroke();c.restore();
  }
  for(let i=0;i<3;i++){
   const p=course.section(course.length*i/3);
   c.save();c.translate(p.x,p.z);c.scale(u,u);
   c.fillStyle='#ff6c37';c.fillRect(-2,-9,4,18);
   if(i===0){
    c.fillStyle='white';c.fillRect(0,13,24,12);
    c.fillStyle='#101521';
    for(let j=0;j<18;j++)if((j+Math.floor(j/6))%2)c.fillRect(j%6*4,13+Math.floor(j/6)*4,4,4);
   }else{
    c.textAlign='center';c.font='bold italic 13px Barlow, sans-serif';
    c.lineWidth=4;c.strokeStyle='#111b26';c.strokeText('S'+(i+1),0,-14);c.fillText('S'+(i+1),0,-14);
   }
   c.restore();
  }
 }
 highlight(c,u,car){
  this.course.near(car.position.x,car.position.z,this.hit);
  const s=this.hit.s||0;
  c.beginPath();
  for(let d=0;d<1400;d+=6){
   const p=this.course.sample(s+d,this.point);c.lineTo(p.x,p.z);
  }
  c.strokeStyle='#30e5ff';c.lineWidth=5*u;c.stroke();
  return 'Sector '+Math.min(3,1+Math.floor(3*s/this.course.length))+'   /   '+((this.course.length-s)/1000).toFixed(2)+' km to line';
 }
}
