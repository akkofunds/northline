import {traceRoute} from './instruments.js';
import {Atlas} from './atlas.js';
import {STREETS,STREET_LENGTH,PLAZA} from './streets.js';
import {CITY,GATES,inCity,SAMPLES as T,ROADS,ROAD,ROAD_SAMPLES,JUNCTIONS,TRACK_LENGTH,RING_TUNNEL,wrapS,frame,sOnA,sOnB,DISTRICTS,TUNNEL,BRIDGE,DOUBLE_DECK,PARTS,district,roadAt,roadIndex,inTunnel,parkingOpenAt} from './track.js';
import {waterField} from './terrain.js';

const MI=1609.344,COLOR={land:[23,33,46],water:[11,21,35]};
export function formatMiles(m){m=Math.max(0,m);return m/MI>=.1?(m/MI).toFixed(1)+' MI':Math.max(50,Math.round(m*3.28084/50)*50)+' FT';}
// Landmarks along each road, for the "next" readout: the exits, the decks,
// the tunnels, the bridge, the turnarounds and where a ramp joins.
const MARKS=ROADS.map(()=>[]);
{const add=(s,label)=>MARKS[roadIndex(s)].push({s:wrapS(s),label});
 add(sOnA(DOUBLE_DECK.from),'LOWER DECK');add(sOnA(TUNNEL.from),'AIRPORT TUNNEL');add(sOnA(BRIDGE.from),'BAY BRIDGE');add(PARTS.eastLoop,'EAST LOOP');
 add(sOnB(TUNNEL.to),'AIRPORT TUNNEL');add(sOnB(BRIDGE.to),'BAY BRIDGE');add(sOnB(DOUBLE_DECK.to),'UPPER DECK');add(PARTS.westLoop,'WEST LOOP');
 add(ROAD.ring.start+RING_TUNNEL[0],'PARK TUNNEL');
 for(const j of JUNCTIONS)if(j.type==='split')add(ROADS[j.road].start+j.s,'EXIT '+ROADS[j.ramp].sign);
 for(const r of ROADS)if(!r.closed)add(r.start+r.length,r.kind==='exit'?'CITY STREETS':'MERGE '+(r.kind==='pa'?'BAYSHORE EAST':ROADS[JUNCTIONS.find(j=>j.ramp===r.index&&j.type==='merge').road].name.toUpperCase()));}
export function routeStatus(distance,x=0,heading=0){
 if(inCity(distance)){
  const z=CITY-distance;
  let d=Infinity,target;
  for(const gate of GATES)if(gate.on){
   const range=Math.hypot(gate.x-x,gate.z-z);if(range<d){d=range;target=gate;}
  }
  const angle=Math.atan2(target.x-x,z-target.z)-heading;
  const arrow=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(angle*4/Math.PI)+16)%8];
  return {area:district(distance,x).name.toUpperCase(),next:arrow+' NO HESI '+formatMiles(d)};
 }
 const s=wrapS(distance),road=roadAt(s),l=s-road.start,f=frame(s,{}),u=f.u;
 let area;
 if(road.kind==='pa')area='PARKING AREA';
 else if(road.kind==='entry')area='NO HESI · ON RAMP';
 else if(road.kind==='exit')area='EXIT · '+road.name.toUpperCase();
 else if(road===ROAD.skyline)area='SKYLINE';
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

// Sample terrain at the actual visible extent, including tall displays.
function drawLand(g){
 const {width:w,height:h}=g.canvas,{a:scale,e:ox,f:oz}=g.getTransform();
 const B=6,gw=Math.ceil(w/B)+2,gh=Math.ceil(h/B)+2,F=new Float32Array(gw*gh);
 for(let j=0;j<gh;j++)for(let i=0;i<gw;i++)F[j*gw+i]=waterField((i*B-ox)/scale,(j*B-oz)/scale);
 const img=g.createImageData(w,h),d=img.data;
 for(let y=0;y<h;y++){
  const j=Math.floor(y/B),ty=y/B-j;
  for(let x=0;x<w;x++){
   const i=Math.floor(x/B),tx=x/B-i,o=(y*w+x)*4,q=j*gw+i;
   const f=(F[q]*(1-tx)+F[q+1]*tx)*(1-ty)+(F[q+gw]*(1-tx)+F[q+gw+1]*tx)*ty;
   const col=f>0?COLOR.water:COLOR.land;d[o]=col[0];d[o+1]=col[1];d[o+2]=col[2];d[o+3]=255;
  }
 }
 g.putImageData(img,0,0);
}

export class RouteMap extends Atlas {
 constructor(canvas){
  super(canvas,'Tokyo Expressway',((TRACK_LENGTH+STREET_LENGTH)/MI).toFixed(0)+' mi  /  Road network');
  // Include all streets as well as the three expressways.
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity;for(let i=0;i<T.count;i++){x0=Math.min(x0,T.x[i]);x1=Math.max(x1,T.x[i]);z0=Math.min(z0,T.z[i]);z1=Math.max(z1,T.z[i]);}
  for(const street of STREETS)for(const [x,z] of street.points){x0=Math.min(x0,x);x1=Math.max(x1,x);z0=Math.min(z0,z);z1=Math.max(z1,z);}
  this.route={x0,x1,z0,z1};
  this.places=DISTRICTS.map(d=>({name:d.name.toUpperCase(),x:d.x,z:d.z}));
  // Draw the roads as vectors. The full map keeps a minimum line weight
  // even when an entire neighbourhood fits in a few dozen pixels.
  const streets=new Path2D(),ramps=new Path2D(),loops=new Path2D();
  for(const {points} of STREETS){
   streets.moveTo(...points[0]);
   for(let i=1;i<points.length;i++)streets.lineTo(...points[i]);
  }
  for(const r of ROADS){
   const a=ROAD_SAMPLES[r.index],path=r.closed?loops:ramps;
   path.moveTo(a.x[0],a.z[0]);
   for(let i=6;i<a.count;i+=6)path.lineTo(a.x[i],a.z[i]);
   path.lineTo(a.x[a.count-1],a.z[a.count-1]);
   if(r.closed)path.closePath();
  }
  this.paths={streets,ramps,loops};
 }
 survey(c,u){
  drawLand(c);
  const {streets,loops,ramps}=this.paths;
  const stroke=(path,color,width)=>{c.strokeStyle=color;c.lineWidth=width*u;c.stroke(path);};
  stroke(streets,'#435162',1.1);stroke(ramps,'#8ca5b8',1.45);
  stroke(loops,'#081420',5.5);stroke(loops,'#e3edf6',2.4);
  for(const gate of GATES){
   c.beginPath();c.arc(gate.x,gate.z,3.8*u,0,2*Math.PI);
   c.fillStyle=gate.on?'#56dcbc':'#132333';c.fill();
   c.strokeStyle=gate.on?'#122333':'#56dcbc';c.lineWidth=1.4*u;c.stroke();
  }
  const boxes=[];
  c.font='600 '+11*u+'px Barlow, sans-serif';c.textAlign='center';c.textBaseline='middle';
  c.lineWidth=5*u;c.strokeStyle='#17212e';c.fillStyle='#afc1d0';
  for(const p of this.places){
   const half=c.measureText(p.name).width/2+3*u;
   if(boxes.some(b=>Math.abs(b.x-p.x)<b.w+half&&Math.abs(b.z-p.z)<15*u))continue;
   boxes.push({x:p.x,z:p.z,w:half});
   c.strokeText(p.name,p.x,p.z);c.fillText(p.name,p.x,p.z);
  }
  c.fillStyle='#fb9961';c.fillText('MEET',PLAZA.x,PLAZA.z-13*u);
 }
 highlight(c,u,car){
  const status=routeStatus(car.distance,car.x,car.heading);
  if(!inCity(car.distance)){
   traceRoute(c,car,null,6500,30);
   c.strokeStyle='#31def5';c.lineWidth=3.2*u;c.stroke();
  }
  return [status.area,status.next].filter(Boolean).join('   /   ');
 }
}
