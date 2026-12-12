import {SAMPLES as T,ROADS,ROAD,ROAD_SAMPLES,JUNCTIONS,TRACK_LENGTH,RING_TUNNEL,wrapS,frame,sOnA,sOnB,DISTRICTS,TUNNEL,BRIDGE,DOUBLE_DECK,PARTS,district,roadAt,roadIndex,inTunnel,parkingOpenAt} from './track.js';
import {waterField} from './terrain.js';

// Dashboard map: the city drawn once (water, land, every road and the
// district names), then turned and moved under your car every frame, with
// the traffic, rivals and other drivers on top. M opens the whole map.
// A quiet light grey map, like a car's navigation screen.
const MI=1609.344,COLOR={land:[236,238,240],street:[246,247,248],water:[207,211,215],casing:'#a7abb0',road:'#ffffff',deck:'#ffffff',traffic:'#93969b',truck:'#5f6267',rival:'#1d1e21',player:'#1d1e21',other:'#55585d',white:'#ffffff',label:'#8e9196'};
const FONT='"Barlow",system-ui,sans-serif';
export function formatMiles(m){m=Math.max(0,m);return m/MI>=.1?(m/MI).toFixed(1)+' MI':Math.max(50,Math.round(m*3.28084/50)*50)+' FT';}
// Landmarks along each road, for the "next" readout: the exits, the decks,
// the tunnels, the bridge, the turnarounds and where a ramp joins.
const MARKS=ROADS.map(()=>[]);
{const add=(s,label)=>MARKS[roadIndex(s)].push({s:wrapS(s),label});
 add(sOnA(DOUBLE_DECK.from),'LOWER DECK');add(sOnA(TUNNEL.from),'AIRPORT TUNNEL');add(sOnA(BRIDGE.from),'BAY BRIDGE');add(PARTS.eastLoop,'EAST LOOP');
 add(sOnB(TUNNEL.to),'AIRPORT TUNNEL');add(sOnB(BRIDGE.to),'BAY BRIDGE');add(sOnB(DOUBLE_DECK.to),'UPPER DECK');add(PARTS.westLoop,'WEST LOOP');
 add(ROAD.ring.start+RING_TUNNEL[0],'PARK TUNNEL');
 for(const j of JUNCTIONS)if(j.type==='split')add(ROADS[j.road].start+j.s,'EXIT '+ROADS[j.ramp].sign);
 for(const r of ROADS)if(!r.closed)add(r.start+r.length,'MERGE '+(r.kind==='pa'?'BAYSHORE EAST':r.name.toUpperCase()));}
export function routeStatus(distance){
 const s=wrapS(distance),road=roadAt(s),l=s-road.start,f=frame(s,{}),u=f.u;
 let area;
 if(road.kind==='pa')area='PARKING AREA';
 else if(road.kind==='ramp')area='TO '+road.name.toUpperCase();
 else if(road.index===ROAD.ring.index)area=inTunnel(road.index,l)?'PARK TUNNEL':'INNER RING';
 else{area=district(s).name.toUpperCase();
  if(f.part===2)area='EAST LOOP';else if(f.part===3)area='WEST LOOP';
  else if(u>=TUNNEL.from&&u<=TUNNEL.to)area='AIRPORT TUNNEL';else if(u>=BRIDGE.from&&u<=BRIDGE.to)area='BAY BRIDGE';
  else if(u>=DOUBLE_DECK.from&&u<=DOUBLE_DECK.to)area=f.part===0?'LOWER DECK':'UPPER DECK';}
 // The nearest landmark ahead (round a circuit; to the end of a ramp).
 let best=null;for(const m of MARKS[road.index]){const d=road.closed?((m.s-s)%road.length+road.length)%road.length:m.s-s;if((road.closed?d>30:d>=0)&&(!best||d<best.d))best={d,label:m.label};}
 return {area,next:best?best.label+' '+formatMiles(best.d):''};
}

export class RouteMap {
 constructor(canvas,{waterAt=null}={}){
  this.canvas=canvas;this.ctx=canvas.getContext('2d');this.expanded=false;this.mix=0;this.last=0;this.view=null;this.zoom=.5;
  this.panel=document.getElementById('map-panel');this.label=document.getElementById('map-label');this.next=document.getElementById('map-next');this.texts={};
  const toggle=document.getElementById('map-toggle');if(toggle)toggle.onclick=()=>this.toggle();
  // World extent of the base map (every road, with a margin), at 6 m a pixel.
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;for(let i=0;i<T.count;i++){x0=Math.min(x0,T.x[i]);x1=Math.max(x1,T.x[i]);z0=Math.min(z0,T.z[i]);z1=Math.max(z1,T.z[i]);}
  this.route={x0,x1,z0,z1};this.box={x0:x0-900,x1:x1+900,z0:z0-1400,z1:z1+1400};this.scale=1/6;this.base=this.drawBase();void waterAt;
  // District names, drawn upright over the turning map.
  this.places=DISTRICTS.map(d=>({name:d.name.toUpperCase(),x:d.x,z:d.z}));
 }
 toggle(){this.expanded=!this.expanded;this.panel?.classList.toggle('expanded',this.expanded);document.getElementById('dash')?.classList.toggle('map-open',this.expanded);document.body.classList.toggle('map-open',this.expanded);document.getElementById('map-toggle')?.setAttribute('aria-expanded',String(this.expanded));this.last=0;}
 text(el,key,value){if(el&&this.texts[key]!==value){this.texts[key]=value;el.textContent=value;}}
 drawBase(){
  const b=this.box,k=this.scale,w=Math.ceil((b.x1-b.x0)*k),h=Math.ceil((b.z1-b.z0)*k),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');
  // Land, streets and water: the water field every 4 pixels, filled in
  // between (it changes smoothly).
  const B=4,gw=Math.ceil(w/B)+2,gh=Math.ceil(h/B)+2,F=new Float32Array(gw*gh);
  for(let j=0;j<gh;j++)for(let i=0;i<gw;i++)F[j*gw+i]=waterField(b.x0+(i*B+.5)/k,b.z0+(j*B+.5)/k);
  const img=g.createImageData(w,h),d=img.data;
  for(let y=0;y<h;y++){const j=Math.floor(y/B),ty=y/B-j,wz=b.z0+(y+.5)/k,streetZ=Math.abs(((wz%96)+96)%96-48)<4;
   for(let x=0;x<w;x++){const i=Math.floor(x/B),tx=x/B-i,o=(y*w+x)*4,q=j*gw+i;
    const f=(F[q]*(1-tx)+F[q+1]*tx)*(1-ty)+(F[q+gw]*(1-tx)+F[q+gw+1]*tx)*ty,wx=b.x0+(x+.5)/k;
    const col=f>0?COLOR.water:(streetZ||Math.abs(((wx%118)+118)%118-59)<4)?COLOR.street:COLOR.land;d[o]=col[0];d[o+1]=col[1];d[o+2]=col[2];d[o+3]=255;}}
  g.putImageData(img,0,0);
  // The roads: the ramps under the two expressways, casing then fill, and a
  // fine line down the Bayshore's westbound carriageway.
  const draw=(r,width,color,part=null)=>{const S=ROAD_SAMPLES[r.index],last=r.closed?S.count:S.count-1;g.beginPath();let first=true;
   for(let i=0;i<=last;i=i<last?Math.min(last,i+3):last+1){const j=i%S.count;if(part!==null&&S.part[j]!==part){first=true;continue;}const x=(S.x[j]-b.x0)*k,y=(S.z[j]-b.z0)*k;if(first){g.moveTo(x,y);first=false;}else g.lineTo(x,y);}
   g.lineWidth=width;g.strokeStyle=color;g.lineJoin=g.lineCap='round';g.stroke();};
  const ramps=ROADS.filter(r=>!r.closed),circuits=ROADS.filter(r=>r.closed);
  for(const r of ramps)draw(r,3.4,COLOR.casing);for(const r of ramps)draw(r,1.9,COLOR.road);
  for(const r of circuits)draw(r,5.4,COLOR.casing);for(const r of circuits)draw(r,3.4,COLOR.road);
  draw(ROADS[0],1.2,'#d4d7da',1);
  return c;
 }
 resize(){const r=this.canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1),w=Math.max(1,Math.round(r.width*dpr)),h=Math.max(1,Math.round(r.height*dpr));if(this.canvas.width!==w||this.canvas.height!==h){this.canvas.width=w;this.canvas.height=h;}return dpr;}
 // car: {distance, x, heading (world), position {x,z}}; others: [{x,z,kind,rival,name,color}].
 update(car,others=[]){
  const now=performance.now();if(now-this.last<(this.expanded?66:50))return;const dt=Math.min(.2,(now-this.last)/1000||0);this.last=now;
  const status=routeStatus(car.distance);this.text(this.label,'area',this.expanded?'NORTHLINE CITY · '+(TRACK_LENGTH/MI).toFixed(0)+' MI OF EXPRESSWAY':status.area);this.text(this.next,'next',status.next);
  const dpr=this.resize(),ctx=this.ctx,W=this.canvas.width,H=this.canvas.height,b=this.box;
  this.mix+=Math.sign((this.expanded?1:0)-this.mix)*Math.min(Math.abs((this.expanded?1:0)-this.mix),dt/.4);const m=this.mix*this.mix*(3-2*this.mix);
  // Chase: heading up, about 700 m across; full map: north up, every road.
  // All of them with a margin, but never so far out that the edge of the base map shows.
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
