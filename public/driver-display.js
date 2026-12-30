import {frame,GRAND} from './track.js';
import * as T from './assets/three.module.js';

// Dimensions measured on the three instrument lenses, in body space (metres).
// The panel stays behind the wheel, paddles and binnacle as the driver's head moves.
export const panels={
 bmw:{x:-.355,y:.850,z:-.542,w:.302,h:.112,tilt:-.312,cut:.18},
 aventador:{x:-.375,y:.741,z:-.630,w:.278,h:.108,tilt:-.106,cut:.23},
 p1:{x:-.318,y:.765,z:-.637,w:.296,h:.092,tilt:-.16,cut:.12}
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
// The base artwork is drawn once. Only live telemetry is refreshed.
const white='#f5fbff',silver='#b6c5d5',red='#ff3d29',amber='#ffb935';
function label(ctx,value,x,y,size,color=white,slant=false){
 ctx.fillStyle=color;ctx.font=(slant?'italic ':'')+'bold '+size+'px Arial,sans-serif';
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(value,x,y);
}
function stroke(ctx,x,y,X,Y,width,color){
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);
 ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}
function arc(ctx,r,start,end,width,color){
 ctx.beginPath();ctx.arc(384,139,r,start,end);ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke();
}
function track(ctx,id,redline){
 const bg=ctx.createLinearGradient(0,0,0,H);
 bg.addColorStop(0,'#151b22');bg.addColorStop(.64,'#030609');bg.addColorStop(1,'#080d12');
 ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
 const max=Math.ceil(redline/1000);
 if(id==='bmw'){
  // M View. Two swept flanks climbing towards the central shift lights.
  for(const side of [-1,1]){
   for(let i=0;i<=max*4;i++){
    const t=i/(max*4),x=384+side*(156-56*t),y=219-t*172;
    stroke(ctx,x,y,x+side*(i%4?13:29),y,3,i*250>=redline-470?red:'#6583ac');
    if(i%4===0)label(ctx,i/4,x+side*50,y,20,i*250>=redline-470?red:silver);
   }
   stroke(ctx,384+side*147,220,384+side*91,48,10,'#253e64');
  }
  for(let i=0;i<3;i++)stroke(ctx,81+13*i,85,92+13*i,61,10,['#56c3ff','#295de4','#ff3549'][i]);
  label(ctx,'M4',148,75,32,white,true);
  label(ctx,'RPM',103,169,22,silver);
  label(ctx,'MPH',352,190,26,silver);
  label(ctx,'N₂O',662,81,26,silver);
  stroke(ctx,414,94,414,160,3,'#577bad');
 }else if(id==='aventador'){
  // Tricolore above the speed, with the tachometer around the gear.
  for(let i=0;i<3;i++)stroke(ctx,72+52*i,50,121+52*i,50,6,['#35ca77',white,'#ef3432'][i]);
  arc(ctx,117,.77*Math.PI,2.23*Math.PI,18,'#343b40');
  arc(ctx,117,(.77+1.46*(redline-550)/(max*1000))*Math.PI,2.23*Math.PI,18,red);
  for(let i=0;i<=max*5;i++){
   const a=(.77+1.46*i/(max*5))*Math.PI,c=Math.cos(a),s=Math.sin(a);
   stroke(ctx,384+109*c,139+109*s,384+(i%5?115:123)*c,139+(i%5?115:123)*s,2.7,white);
   if(i%5===0)label(ctx,i/5,384+92*c,139+92*s,22,i*200>=redline-550?red:white);
  }
  for(let side of [-1,1]){
   const x=384+side*175;
   stroke(ctx,x,42,x+side*38,128,4,'#9b7633');stroke(ctx,x+side*38,128,x,214,4,'#9b7633');
  }
  label(ctx,'MPH',142,193,28,silver,true);
  label(ctx,'N₂O',635,63,26,amber,true);
 }else{
  // P1 race display. Gear in the centre, road speed and boost alongside.
  for(const side of [-1,1]){
   const x=384+side*129;
   stroke(ctx,x,64,x+side*21,205,5,'#e88739');
   stroke(ctx,x+side*21,205,x+side*134,205,3,'#835736');
  }
  label(ctx,'MPH',187,93,22,silver);
  label(ctx,'N₂O',582,93,23,silver);
  label(ctx,'RPM',342,203,19,silver);
 }
}

export function shiftLamps(ratio,count){
 return Math.max(0,Math.min(count,Math.floor((ratio-.65)*count/.32)));
}
function charge(ctx,x,y,boost,color){
 ctx.fillStyle='#26313a';ctx.fillRect(x-57,y,114,10);
 ctx.fillStyle=color;ctx.fillRect(x-57,y,1.14*boost,10);
}
function draw(ctx,id,redline,ratio,speed,gear,rpm,boost){
 if(id==='bmw'){
  for(let side of [-1,1]){
   const x=384+side*147,t=ratio*redline/(Math.ceil(redline/1000)*1000);
   stroke(ctx,x,220,x-side*56*t,220-172*t,12,ratio>.92?red:'#52c5ff');
  }
  for(let i=0;i<12;i++){
   ctx.fillStyle=i<shiftLamps(ratio,12)?(i<6?'#ffda47':red):'#26384f';
   ctx.fillRect(288+i*16,26,13,15);
  }
  label(ctx,rpm,103,133,42);
  label(ctx,speed,348,132,speed>99?76:85,white,true);
  label(ctx,gear,454,131,76,ratio>.94?red:'#67c8ff',true);
  label(ctx,boost+'%',662,131,43);charge(ctx,662,168,boost,'#5fcbff');
 }else if(id==='aventador'){
  const a=(.77+1.46*ratio*redline/(Math.ceil(redline/1000)*1000))*Math.PI;
  arc(ctx,117,.77*Math.PI,a,10,ratio>.92?red:amber);
  stroke(ctx,384+70*Math.cos(a),139+70*Math.sin(a),384+131*Math.cos(a),139+131*Math.sin(a),7,red);
  label(ctx,gear,384,134,104,ratio>.94?red:amber,true);
  label(ctx,rpm,384,209,26,silver);
  label(ctx,speed,133,124,speed>99?83:94,white,true);
  label(ctx,boost+'%',633,123,52);charge(ctx,636,168,boost,amber);
 }else{
  const lit=shiftLamps(ratio,15);
  for(let i=0;i<15;i++){
   const color=i<5?'#3ffc87':i<10?red:'#45b9ff';
   const x=223+i*23;
   ctx.fillStyle=i<lit?color:'#2c363d';ctx.beginPath();ctx.arc(x,59,9,0,Math.PI*2);ctx.fill();
   if(i<lit){ctx.fillStyle=white;ctx.fillRect(x-4,55,8,8);}
  }
  label(ctx,gear,384,133,112,ratio>.95?red:white,true);
  label(ctx,speed,166,150,speed>99?76:82,white,true);
  label(ctx,rpm,410,204,28,'#ff9438');
  label(ctx,boost+'%',598,139,51);charge(ctx,602,174,boost,'#ff9137');
 }
}
// The BMW has a projected M View above the binnacle. Keep it attached to
// the car, with real depth testing, so the A-pillar and hands can occlude it.
function projection(display,spec){
 const c=document.createElement('canvas');c.width=384;c.height=144;
 const ctx=c.getContext('2d'),map=new T.CanvasTexture(c);
 map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=false;map.minFilter=T.LinearFilter;
 const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,toneMapped:false,fog:false,opacity:.88});
 const hud=new T.Mesh(new T.PlaneGeometry(.142,.052),material);
 hud.name='M View projection';hud.renderOrder=12;
 hud.position.set(-.144,.954-spec.y,-.779-spec.z).applyAxisAngle(new T.Vector3(1,0,0),-spec.tilt);
 hud.rotation.x=-.11-spec.tilt;
 display.add(hud);
 ctx.shadowColor='#03070b';ctx.shadowBlur=7;
 return (speed,gear,ratio)=>{
  ctx.clearRect(0,0,c.width,c.height);
  for(let i=0;i<20;i++){
   ctx.fillStyle=i>=ratio*20?'#b5e1ef57':i<14?'#7ce5ff':i<18?'#ffba45':red;
   ctx.fillRect(40+15*i,30-Math.min(i,8)*2,12,12);
  }
  label(ctx,speed,117,87,82,'#eefefd',true);
  label(ctx,'MPH',229,97,27,'#d3e8ed');
  label(ctx,gear,307,85,71,ratio>.93?red:'#93e5ff',true);
  map.needsUpdate=true;
 };
}

export function driverDisplay(ride,redline){
 const {id}=ride,spec=panels[id],base=canvas(),ctx=canvas();
 track(base,id,redline);
 const texture=new T.CanvasTexture(ctx.canvas);
 texture.colorSpace=T.SRGBColorSpace;texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;
 const material=new T.MeshBasicMaterial({map:texture,toneMapped:false,fog:false});
 const display=new T.Mesh(lens(spec),material);
 display.name='Live instruments';display.position.set(spec.x,spec.y,spec.z);display.rotation.x=spec.tilt;
 ride.parts.add(display);
 const hud=id==='bmw'?projection(display,spec):null;
 const nav=id==='p1'?null:navigation(display,id==='bmw');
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
  const ratio=Math.min(1,Math.max(0,revs/redline));
  draw(ctx,id,redline,ratio,speed,gear,rpm,boost);
  hud?.(speed,gear,ratio);
  texture.needsUpdate=true;
 };
 return display;
}

// The M4 and SVJ have recessed centre screens. Sample the same centreline
// the race and route map use. A fixed sampling buffer avoids allocations.
function navigation(dash,bmw){
 const ctx=canvas(),map=new T.CanvasTexture(ctx.canvas);
 map.colorSpace=T.SRGBColorSpace;
 map.generateMipmaps=false;map.minFilter=T.LinearFilter;
 const material=new T.MeshBasicMaterial({map,toneMapped:false,fog:false});
 const screen=new T.Mesh(new T.PlaneGeometry(bmw?.223:.142,bmw?.083:.054),material);
 screen.name='Route preview';
 const centrePanel=bmw?new T.Vector3(-.012,.843,-.472):new T.Vector3(0,.585,-.551);
 const face=new T.Quaternion().setFromEuler(new T.Euler(bmw?-.344:-.357,bmw?-.129:0,0,'YXZ'));
 const inverse=dash.quaternion.clone().invert();
 screen.position.copy(centrePanel).sub(dash.position).applyQuaternion(inverse);
 screen.quaternion.copy(inverse).multiply(face);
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
  ctx.fillStyle='#101620';ctx.fillRect(0,0,W,H);
  ctx.strokeStyle='#253242';ctx.lineWidth=1.6;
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
  ctx.lineJoin='round';ctx.lineWidth=43;ctx.strokeStyle='#465269';ctx.stroke();
  ctx.lineWidth=33;ctx.strokeStyle='#070e18';ctx.stroke();
  ctx.lineWidth=23;ctx.strokeStyle='#50cde9';ctx.stroke();
  ctx.fillStyle=white;ctx.beginPath();ctx.moveTo(244,148);ctx.lineTo(275,217);
  ctx.lineTo(244,205);ctx.lineTo(213,217);ctx.closePath();
  ctx.lineWidth=8;ctx.strokeStyle='#121823';ctx.stroke();ctx.fill();
  ctx.fillStyle='#090e18';ctx.fillRect(506,0,262,H);
  ctx.fillStyle=bmw?'#4086e9':amber;ctx.fillRect(509,31,5,202);
  label(ctx,course?'KAZE GP':'ALPENPASS',640,65,34);
  label(ctx,'DISTANCE',631,124,23,silver);
  label(ctx,((s+length)%length/1000).toFixed(1)+' km',634,181,46,bmw?'#79ccff':'#ffcd65');
  map.needsUpdate=true;
 };
}
