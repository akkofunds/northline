import {SAMPLES as T,TRACK_LENGTH,wrapS,frame,sOnA,sOnB,DISTRICTS,TUNNEL,BRIDGE,DOUBLE_DECK,PARTS,district} from './track.js';

// Dashboard map: the city drawn once (water, land, both carriageways and the
// district names), then turned and moved under your car every frame, with
// the traffic, rivals and other drivers on top. M opens the whole loop.
// A quiet light grey map, like a car's navigation screen.
const MI=1609.344,COLOR={land:[236,238,240],street:[246,247,248],water:[207,211,215],casing:'#a7abb0',road:'#ffffff',deck:'#ffffff',traffic:'#93969b',truck:'#5f6267',rival:'#1d1e21',player:'#1d1e21',other:'#55585d',white:'#ffffff',label:'#8e9196'};
const FONT='"Barlow",system-ui,sans-serif';
export function formatMiles(m){m=Math.max(0,m);return m/MI>=.1?(m/MI).toFixed(1)+' MI':Math.max(50,Math.round(m*3.28084/50)*50)+' FT';}
// Landmarks along the loop, for the "next" readout.
const MARKS=[
 {s:sOnA(DOUBLE_DECK.from),label:'LOWER DECK'},{s:sOnA(TUNNEL.from),label:'AIRPORT TUNNEL'},{s:sOnA(BRIDGE.from),label:'BAY BRIDGE'},{s:PARTS.eastLoop,label:'EAST LOOP'},
 {s:sOnB(TUNNEL.to),label:'AIRPORT TUNNEL'},{s:sOnB(BRIDGE.to),label:'BAY BRIDGE'},{s:sOnB(DOUBLE_DECK.to),label:'UPPER DECK'},{s:PARTS.westLoop,label:'WEST LOOP'}
];
export function routeStatus(distance){
 const s=wrapS(distance),f=frame(s,{}),onMain=f.part<2,u=f.u;
 let area=district(s).name.toUpperCase();
 if(f.part===2)area='EAST LOOP';else if(f.part===3)area='WEST LOOP';
 else if(onMain&&u>=TUNNEL.from&&u<=TUNNEL.to)area='AIRPORT TUNNEL';else if(onMain&&u>=BRIDGE.from&&u<=BRIDGE.to)area='BAY BRIDGE';
 else if(u>=DOUBLE_DECK.from&&u<=DOUBLE_DECK.to)area=f.part===0?'LOWER DECK':'UPPER DECK';
 let best=null;for(const m of MARKS){const d=wrapS(m.s-s);if(d>30&&(!best||d<best.d))best={d,label:m.label};}
 return {area,next:best?best.label+' '+formatMiles(best.d):''};
}

export class RouteMap {
 constructor(canvas,{waterAt=null}={}){
  this.canvas=canvas;this.ctx=canvas.getContext('2d');this.expanded=false;this.mix=0;this.last=0;this.view=null;this.zoom=.5;
  this.panel=document.getElementById('map-panel');this.label=document.getElementById('map-label');this.next=document.getElementById('map-next');this.texts={};
  const toggle=document.getElementById('map-toggle');if(toggle)toggle.onclick=()=>this.toggle();
  // World extent of the base map, at 6 m a pixel.
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;for(let i=0;i<T.count;i++){x0=Math.min(x0,T.x[i]);x1=Math.max(x1,T.x[i]);z0=Math.min(z0,T.z[i]);z1=Math.max(z1,T.z[i]);}
  // The loop is long and flat (about 8.7 by 1 km), so the base map reaches
  // 2 km north and south of it: the full map then fills a wide panel.
  this.route={x0,x1,z0,z1};this.box={x0:x0-700,x1:x1+700,z0:z0-2000,z1:z1+2000};this.scale=1/6;this.base=this.drawBase(waterAt);
  // District names, drawn upright over the turning map (150 m north of the road).
  this.places=DISTRICTS.map(d=>{const p=T.atA(Math.min(T.U-200,(d.from+Math.min(d.to,T.U))/2));return {name:d.name.toUpperCase(),x:p.x,z:p.z-150};});
 }
 toggle(){this.expanded=!this.expanded;this.panel?.classList.toggle('expanded',this.expanded);document.getElementById('dash')?.classList.toggle('map-open',this.expanded);document.body.classList.toggle('map-open',this.expanded);document.getElementById('map-toggle')?.setAttribute('aria-expanded',String(this.expanded));this.last=0;}
 text(el,key,value){if(el&&this.texts[key]!==value){this.texts[key]=value;el.textContent=value;}}
 drawBase(waterAt){
  const b=this.box,k=this.scale,w=Math.ceil((b.x1-b.x0)*k),h=Math.ceil((b.z1-b.z0)*k),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
  g.fillStyle=`rgb(${COLOR.land})`;g.fillRect(0,0,w,h);
  if(waterAt){const img=g.getImageData(0,0,w,h),d=img.data;
   for(let y=0;y<h;y++)for(let x=0;x<w;x++){const wx=b.x0+(x+.5)/k,wz=b.z0+(y+.5)/k,o=(y*w+x)*4;const c=waterAt(wx,wz)?COLOR.water:(Math.abs(((wx%118)+118)%118-59)<4||Math.abs(((wz%96)+96)%96-48)<4)?COLOR.street:COLOR.land;d[o]=c[0];d[o+1]=c[1];d[o+2]=c[2];d[o+3]=255;}
   g.putImageData(img,0,0);}
  const line=(part,width,color)=>{g.beginPath();let first=true;for(let i=0;i<=T.count;i+=4){const j=i%T.count;if(part!==null&&T.part[j]!==part&&!(part===0&&T.part[j]>=2)){first=true;continue;}const x=(T.x[j]-b.x0)*k,y=(T.z[j]-b.z0)*k;if(first){g.moveTo(x,y);first=false;}else g.lineTo(x,y);}g.lineWidth=width;g.strokeStyle=color;g.lineJoin=g.lineCap='round';g.stroke();};
  line(null,5.4,COLOR.casing);line(null,3.4,COLOR.road);line(1,1.2,'#d4d7da');
  return c;
 }
 resize(){const r=this.canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}return dpr;}
 // car: {distance, x, heading (world), position {x,z}}; others: [{x,z,kind,rival,name,color}].
 update(car,others=[]){
  const now=performance.now();if(now-this.last<(this.expanded?66:50))return;const dt=Math.min(.2,(now-this.last)/1000||0);this.last=now;
  const status=routeStatus(car.distance);this.text(this.label,'area',this.expanded?'NORTHLINE CITY · '+(TRACK_LENGTH/MI).toFixed(1)+' MI LOOP':status.area);this.text(this.next,'next',status.next);
  const dpr=this.resize(),ctx=this.ctx,W=this.canvas.width,H=this.canvas.height,b=this.box;
  this.mix+=Math.sign((this.expanded?1:0)-this.mix)*Math.min(Math.abs((this.expanded?1:0)-this.mix),dt/.4);const m=this.mix*this.mix*(3-2*this.mix);
  // Chase: heading up, about 700 m across; full map: north up, the whole loop.
  // The whole loop with a margin, but never so far out that the edge of the base map shows.
  const r=this.route,fit=Math.max(Math.min(W/(r.x1-r.x0+900),H/(r.z1-r.z0+900)),Math.min(W/(b.x1-b.x0),H/(b.z1-b.z0))),chase=W/700,zoom=chase+(fit-chase)*m;
  const cx=car.position.x+((r.x0+r.x1)/2-car.position.x)*m,cz=car.position.z+((r.z0+r.z1)/2-car.position.z)*m,rot=-car.heading*(1-m);
  ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle=`rgb(${COLOR.land})`;ctx.fillRect(0,0,W,H);
  const px=W/2,py=H*(.62-.12*m);
  ctx.setTransform(1,0,0,1,px,py);ctx.rotate(rot);ctx.scale(zoom,zoom);ctx.translate(-cx,-cz);
  ctx.imageSmoothingEnabled=true;ctx.drawImage(this.base,b.x0,b.z0,(b.x1-b.x0),(b.z1-b.z0));
  const dot=(x,z,r,color)=>{ctx.beginPath();ctx.arc(x,z,r/zoom,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();};
  for(const o of others){if(o.rival||o.player)continue;dot(o.x,o.z,o.kind===3?2.4*dpr:1.6*dpr,o.kind===3?COLOR.truck:COLOR.traffic);}
  for(const o of others){if(!o.rival&&!o.player)continue;dot(o.x,o.z,4.4*dpr,COLOR.white);dot(o.x,o.z,3.2*dpr,o.rival?COLOR.rival:COLOR.other);}
  ctx.setTransform(1,0,0,1,0,0);const cos=Math.cos(rot),sin=Math.sin(rot);
  ctx.font=`600 ${(9.5+1.5*m)*dpr}px ${FONT}`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';ctx.lineWidth=3*dpr;ctx.strokeStyle='rgba(236,238,240,.92)';ctx.fillStyle=COLOR.label;
  // Names never overlap: one that would is tried a line below, then above, else left out.
  const line=14*(1+.15*m)*dpr,placed=[];
  for(const l of this.places){const dx=l.x-cx,dz=l.z-cz,ox=px+(dx*cos-dz*sin)*zoom,oy=py+(dx*sin+dz*cos)*zoom,half=ctx.measureText(l.name).width/2+3*dpr;
   for(const y of [oy,oy+line,oy-line,oy+2*line]){if(ox<-half||ox>W+half||y<8*dpr||y>H-8*dpr)continue;const box=[ox-half,y-line/2,ox+half,y+line/2];if(placed.some(p=>box[0]<p[2]&&box[2]>p[0]&&box[1]<p[3]&&box[3]>p[1]))continue;placed.push(box);ctx.strokeText(l.name,ox,y);ctx.fillText(l.name,ox,y);break;}}
  ctx.textBaseline='alphabetic';
  // Your car: an arrow along the heading.
const sx=px+((car.position.x-cx)*Math.cos(rot)-(car.position.z-cz)*Math.sin(rot))*zoom,sy=py+((car.position.x-cx)*Math.sin(rot)+(car.position.z-cz)*Math.cos(rot))*zoom;
  ctx.translate(sx,sy);ctx.rotate(car.heading+rot);const a=7*dpr;ctx.beginPath();ctx.moveTo(0,-a*1.3);ctx.lineTo(a*.85,a);ctx.lineTo(0,a*.45);ctx.lineTo(-a*.85,a);ctx.closePath();ctx.fillStyle=COLOR.player;ctx.strokeStyle=COLOR.white;ctx.lineWidth=2*dpr;ctx.shadowColor='rgba(0,0,0,.25)';ctx.shadowBlur=4*dpr;ctx.fill();ctx.shadowBlur=0;ctx.stroke();
  ctx.setTransform(1,0,0,1,0,0);
  for(const o of others)if((o.rival||o.player)&&o.name&&m<.5){const dx=o.x-cx,dz=o.z-cz,ox=px+(dx*Math.cos(rot)-dz*Math.sin(rot))*zoom,oy=py+(dx*Math.sin(rot)+dz*Math.cos(rot))*zoom;if(ox>0&&ox<W&&oy>0&&oy<H){ctx.font=`600 ${10*dpr}px ${FONT}`;ctx.fillStyle=o.rival?COLOR.rival:COLOR.other;ctx.textAlign='center';ctx.fillText(o.name.toUpperCase(),ox,oy-7*dpr);}}
 }
}
