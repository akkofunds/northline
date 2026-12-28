import {frame,GRAND} from './track.js';
import * as T from './assets/three.module.js';

// Dimensions measured on the three instrument lenses, in body space (metres).
// The panel stays behind the wheel, paddles and binnacle as the driver's head moves.
export const panels={
 bmw:{x:-.355,y:.850,z:-.542,w:.302,h:.112,tilt:-.312,accent:'#68c4ff',cut:.18},
 aventador:{x:-.375,y:.741,z:-.630,w:.278,h:.108,tilt:-.106,accent:'#ffca31',cut:.23},
 p1:{x:-.318,y:.765,z:-.637,w:.296,h:.092,tilt:-.16,accent:'#ff8526',cut:.12}
};
function lens(spec){
 const {w,h,cut}=spec,a=w/2,b=h/2,c=h*cut;
 const shape=new T.Shape();
 shape.moveTo(-a+c,-b);shape.lineTo(a-c,-b);shape.lineTo(a,-b+c);shape.lineTo(a,b-c);
 shape.lineTo(a-c,b);shape.lineTo(-a+c,b);shape.lineTo(-a,b-c);shape.lineTo(-a,-b+c);shape.closePath();
 const geometry=new T.ShapeGeometry(shape),uv=geometry.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/w+.5,uv.getY(i)/h+.5);
 return geometry;
}

const W=768,H=264;
function canvas(){
 const c=document.createElement('canvas');
 c.width=W;c.height=H;
 return c.getContext('2d',{alpha:false});
}
const white='#f5fbff',silver='#aebed2',red='#ff3d29';
function label(ctx,value,x,y,size,color=white){
 ctx.fillStyle=color;ctx.font='bold '+size+'px Arial,sans-serif';
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(value,x,y);
}
function arc(ctx,r,y,start,end,width,color){
 ctx.beginPath();ctx.arc(W/2,y,r,start,end);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}
// BMW swept flanks, SVJ centre dial and P1 shift ladder share the same telemetry.
function scale(ctx,id,accent,redline){
 const sky=ctx.createLinearGradient(0,0,0,H);
 sky.addColorStop(0,'#111824');sky.addColorStop(.55,'#060912');sky.addColorStop(1,'#010204');
 ctx.fillStyle=sky;ctx.fillRect(0,0,W,H);
 if(id==='p1'){
  for(let i=0;i<=redline/1000;i++)label(ctx,i,99+570*i*1000/redline,75,22,silver);
 }else{
  const bmw=id==='bmw',r=bmw?178:136,cy=bmw?196:148;
  arc(ctx,r,cy,.89*Math.PI,2.11*Math.PI,13,'#263446');
  arc(ctx,r,cy,1.98*Math.PI,2.11*Math.PI,13,red);
  for(let i=0;i<=redline/1000;i++){
   const a=(.89+1.22*i*1000/redline)*Math.PI;
   // Leave the two ends of the smaller dial open for three-digit speeds.
   if(bmw||Math.sin(a)<-.44)label(ctx,i,384+Math.cos(a)*(r-24),cy+Math.sin(a)*(r-24),21,silver);
  }
 }
 label(ctx,'RPM',123,116,23,silver);label(ctx,'NITRO',646,116,23,silver);
 label(ctx,'MPH',331,203,21,silver);
 ctx.fillStyle=accent;ctx.fillRect(404,103,4,69);
 if(id==='bmw'){
  for(let i=0;i<3;i++){ctx.fillStyle=['#52b7ff','#2864dd','#e52b32'][i];ctx.fillRect(362+i*16,60,13,13);}
 }
}
function draw(ctx,id,accent,ratio,speed,gear,rpm,boost){
 const color=ratio>.91?red:accent;
 if(id==='p1'){
  for(let i=0;i<40;i++){
   ctx.fillStyle=i+.5<=ratio*40?(i>=36?red:i>=32?'#ffcb3e':accent):'#34404a';
   ctx.fillRect(96+i*14.4,21,11,28);
  }
 }else{
  const bmw=id==='bmw';
  arc(ctx,bmw?178:136,bmw?196:148,.89*Math.PI,(.89+ratio*1.22)*Math.PI,13,color);
 }
 label(ctx,rpm,123,156,35);label(ctx,boost+'%',646,156,35);
 label(ctx,speed,332,142,speed>99?65:73);label(ctx,gear,451,142,76,color);
 ctx.fillStyle='#2b3546';ctx.fillRect(592,184,108,7);
 ctx.fillStyle=accent;ctx.fillRect(592,184,1.08*boost,7);
}

export function driverDisplay(ride,redline){
 const {id}=ride,spec=panels[id],base=canvas(),ctx=canvas();
 scale(base,id,spec.accent,redline);
 const texture=new T.CanvasTexture(ctx.canvas);
 texture.colorSpace=T.SRGBColorSpace;texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;
 const material=new T.MeshBasicMaterial({map:texture,toneMapped:false,fog:false});
 const display=new T.Mesh(lens(spec),material);
 display.name='Live instruments';display.position.set(spec.x,spec.y,spec.z);display.rotation.x=spec.tilt;
 ride.parts.add(display);
 const nav=id==='aventador'?navigation(display,spec):null;
 let lastGear,lastRpm,lastSpeed,lastBoost,elapsed=1;
 display.update=(car,revs,parked,day,dt,course,station)=>{
  nav?.(course,station,dt,day);
  material.color.setScalar(.67+.65*day);
  elapsed+=dt;
  if(elapsed<1/30)return;
  elapsed%=1/30;
  const speed=Math.round(Math.hypot(car.u,car.v)*2.23694);
  const gear=parked?'P':car.reverse?'R':speed===0?'N':car.gear;
  const rpm=Math.round(revs/50)*50,boost=Math.round(car.nitro*100);
  if(lastGear===gear&&lastSpeed===speed&&lastRpm===rpm&&lastBoost===boost)return;
  lastGear=gear;lastSpeed=speed;lastRpm=rpm;lastBoost=boost;
  ctx.drawImage(base.canvas,0,0);
  draw(ctx,id,spec.accent,Math.min(1,Math.max(0,revs/redline)),speed,gear,rpm,boost);
  texture.needsUpdate=true;
 };
 return display;
}

// The SVJ has a second, recessed centre screen. Sample the same centreline
// the race and route map use. A fixed sampling buffer avoids allocations.
function navigation(dash,spec){
 const ctx=canvas(),map=new T.CanvasTexture(ctx.canvas);
 map.colorSpace=T.SRGBColorSpace;
 map.generateMipmaps=false;map.minFilter=T.LinearFilter;
 const material=new T.MeshBasicMaterial({map,toneMapped:false,fog:false});
 const screen=new T.Mesh(new T.PlaneGeometry(.142,.054),material);
 screen.name='Route preview';
 screen.position.set(-spec.x,.585-spec.y,-.551-spec.z).applyAxisAngle(new T.Vector3(1,0,0),-spec.tilt);
 screen.rotation.x=-.357-spec.tilt;
 dash.add(screen);
 const centre={},next={};
 let last=-Infinity,previous,age=1;
 return (course,s,dt,day)=>{
  age+=dt;material.color.setScalar(.49+.53*day);
  if(course===previous&&(age<.1||Math.abs(s-last)<1))return;
  last=s;previous=course;age=0;
  const length=course?course.length:GRAND.length;
  if(course)course.section(s,centre);else frame(GRAND.start+s,centre);
  const fx=course?centre.ux:Math.sin(centre.h),fz=course?centre.uz:-Math.cos(centre.h);
  ctx.fillStyle='#151d2c';ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='#2a3747';ctx.lineWidth=2;
  ctx.beginPath();
  for(let x=0;x<W;x+=74){ctx.moveTo(x,0);ctx.lineTo(x,H);}
  for(let y=0;y<H;y+=74){ctx.moveTo(0,y);ctx.lineTo(W,y);}
  ctx.stroke();
  ctx.beginPath();
  for(let i=-132;i<=424;i+=4){
   const at=(s+i+length)%length;
   if(course)course.section(at,next);else frame(GRAND.start+at,next);
   const dx=next.x-centre.x,dz=next.z-centre.z;
   ctx.lineTo(244+1.53*(dz*fx-dx*fz),193-1.53*(dx*fx+dz*fz));
  }
  ctx.lineJoin='round';ctx.lineWidth=40;ctx.strokeStyle='#060c17';ctx.stroke();
  ctx.lineWidth=23;ctx.strokeStyle='#50cde9';ctx.stroke();
  ctx.fillStyle=white;ctx.beginPath();ctx.moveTo(244,148);ctx.lineTo(275,217);
  ctx.lineTo(244,205);ctx.lineTo(213,217);ctx.closePath();
  ctx.lineWidth=8;ctx.strokeStyle='#121823';ctx.stroke();ctx.fill();
  ctx.fillStyle='#090e18';ctx.fillRect(506,0,262,H);
  label(ctx,course?'KAZE GP':'ALPENPASS',634,77,32);
  label(ctx,(s/1000).toFixed(1)+' km',634,148,44,'#ffcd65');
  map.needsUpdate=true;
 };
}
