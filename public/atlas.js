import {localMap} from './instruments.js';

// Shared frame for the city and circuit. Only the markers and highlighted
// section move. Cache the static survey just while the large map is open.
export class Atlas {
 constructor(canvas,title,detail){
  this.canvas=canvas;this.panel=document.getElementById('map-panel');
  this.expanded=false;this.last=0;
  this.toggleButton=document.getElementById('map-toggle');
  this.toggleButton.onclick=()=>this.toggle();
  this.canvas.onclick=()=>this.toggle();
  this.panel.dataset.kind=title==='Kaze GP'?'gp':'city';
  document.getElementById('map-label').textContent=title;
  document.getElementById('map-detail').textContent=detail;
  this.next=document.getElementById('map-next');
 }
 toggle(){
  this.expanded=!this.expanded;
  this.panel.classList.toggle('expanded',this.expanded);
  document.getElementById('dash').classList.toggle('map-open',this.expanded);
  document.body.classList.toggle('map-open',this.expanded);
  this.toggleButton.setAttribute('aria-expanded',String(this.expanded));
  if(!this.expanded)this.sheet=null;
  this.last=0;
 }
 resize(){
  const r=this.canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
  const w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));
  if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;this.sheet=null;}
  return dpr;
 }
 update(car,others=[]){
  const now=performance.now();if(now-this.last<50)return;this.last=now;
  const canvas=this.canvas,dpr=this.resize();
  if(!this.expanded)return localMap(canvas,car,others,this.paths,this.course);
  const c=canvas.getContext('2d'),{width:w,height:h}=canvas;
  const {x0,x1,z0,z1}=this.route;
  const scale=Math.min(w*.93/(x1-x0),h*.85/(z1-z0)),unit=dpr/scale;
  const ox=w*.5-(x0+x1)*.5*scale,oz=h*.5-(z0+z1)*.5*scale;
  if(!this.sheet){
   const sheet=this.sheet=document.createElement('canvas');sheet.width=w;sheet.height=h;
   const g=sheet.getContext('2d');
   g.setTransform(scale,0,0,scale,ox,oz);g.lineCap=g.lineJoin='round';
   this.survey(g,unit);
  }
  c.resetTransform();c.clearRect(0,0,w,h);c.drawImage(this.sheet,0,0);
  c.setTransform(scale,0,0,scale,ox,oz);c.lineCap=c.lineJoin='round';
  const description=this.highlight(c,unit,car);
  if(this.next.textContent!==description)this.next.textContent=description;
  c.resetTransform();c.scale(dpr,dpr);
  for(const p of others){
   if(!p.player&&!p.rival)continue;
   const x=(ox+p.x*scale)/dpr,y=(oz+p.z*scale)/dpr;
   c.beginPath();c.arc(x,y,5,0,2*Math.PI);c.fillStyle='#ff7045';c.fill();
   c.lineWidth=2;c.strokeStyle='#141d29';c.stroke();
   if(p.name){
    c.font='bold 12px Barlow, sans-serif';c.textAlign='center';
    c.lineWidth=4;c.strokeText(p.name,x,y-10);c.fillStyle='#fff';c.fillText(p.name,x,y-10);
   }
  }
  c.translate((ox+car.position.x*scale)/dpr,(oz+car.position.z*scale)/dpr);
  c.rotate(car.heading);
  c.beginPath();c.arc(0,0,17,0,2*Math.PI);c.fillStyle='#26dafa44';c.fill();
  c.strokeStyle='#53eaff';c.lineWidth=1.4;c.stroke();
  c.beginPath();c.moveTo(0,-12);c.lineTo(9,9);c.lineTo(0,5);c.lineTo(-9,9);c.closePath();
  c.strokeStyle='#042536';c.lineWidth=3;c.stroke();c.fillStyle='white';c.fill();
  c.resetTransform();
 }
}
