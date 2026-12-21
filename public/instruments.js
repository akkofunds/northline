import {ROADS,JUNCTIONS,roadIndex,deckPoint,localS,inCity} from './track.js';

// One static scale per engine. Update only the pointer and arc while driving.
const tach=globalThis.document?.getElementById('tach'),carLabel=globalThis.document?.getElementById('map-car');
const ticks=globalThis.document?.getElementById('ticks'),needle=globalThis.document?.getElementById('needle');
const arc=globalThis.document?.getElementById('rpm-trace');
let last='',steps=8,shown=0,angle='';
export function instruments(id,name,redline,rpm,dt){
 if(last!==id){
  last=id;shown=rpm;steps=Math.ceil(redline/1000);
  carLabel.textContent=name;
  let art='';
  for(let i=0;i<=steps*5;i++){
   const degree=-146+i*236/(steps*5),angle=degree*Math.PI/180;
   const red=i*200>=redline-550;
   art+='<path transform="rotate('+degree+' 100 100)" d="M100 7v'+(i%5?3:8)+'" stroke="'+(red?'#ff2671':'white')+'" stroke-opacity="'+(i%5?.4:.81)+'" stroke-width="'+(i%5?.65:1.1)+'"/>';
   if(!(i%5))art+='<text x="'+(100+Math.sin(angle)*77)+'" y="'+(103-Math.cos(angle)*77)+'" fill="'+(red?'#ff2671':'#fffc')+'">'+(i/5)+'</text>';
  }
  ticks.innerHTML=art;
 }
 // Drive the needle from frame time. Restarting an SVG transition and
 // filtering the entire tachometer on every tick stalls some GPU backends.
 shown+=(rpm-shown)*(1-Math.exp(-dt*27));
 const fill=Math.min(1,shown/(steps*1000));
 const next=(-146+236*fill).toFixed(1);
 tach.classList.toggle('limit',rpm>redline*.96);
 if(next===angle)return;
 angle=next;
 arc.style.strokeDashoffset=100*(1-fill);
 needle.style.transform='rotate('+angle+'deg)';
}

// Heading-up local view. The full survey map stays on M.
const look={},point={},merges=new Map(JUNCTIONS.filter(j=>j.type==='merge').map(j=>[j.ramp,j]));
export function localMap(canvas,car,others,paths,gp){
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
 const x=car.position.x,z=car.position.z,heading=car.heading;
 const zoom=w/(gp?1500:650),cx=w*.5,cy=h*.64;
 c.resetTransform();c.clearRect(0,0,w,h);
 c.translate(cx,cy);c.rotate(-heading);c.scale(zoom,zoom);c.translate(-x,-z);
 c.lineCap=c.lineJoin='round';
 c.strokeStyle='rgba(229,237,248,.43)';c.lineWidth=.025*w/zoom;
 if(gp){
  for(const path of paths)c.stroke(path);
  gp.near(x,z,look);
 }else{
  c.stroke(paths.loops);c.lineWidth=.014*w/zoom;c.stroke(paths.ramps);
  if(inCity(car.distance))c.stroke(paths.streets);
 }
 if(traceRoute(c,car,gp,gp?1050:540,6)){
  c.lineWidth=.014*w/zoom;c.strokeStyle="#40eaff";c.stroke();
 }
 for(const o of others){
  if(Math.abs(o.x-x)>500||Math.abs(o.z-z)>500)continue;
  const player=o.player||o.rival;
  c.fillStyle=player?'#ff7443':'#fffb';
  c.beginPath();c.arc(o.x,o.z,(player?.014:.005)*w/zoom,0,Math.PI*2);c.fill();
 }
 c.resetTransform();
 c.textAlign='center';c.font='bold '+Math.floor(w*.069)+'px Barlow, sans-serif';c.fillStyle='white';
 c.fillText('N',w*(.5-Math.sin(heading)*.405),h*(.524-Math.cos(heading)*.405));
 c.translate(cx,cy);c.scale(w/200,w/200);
 c.beginPath();c.moveTo(0,-13);c.lineTo(10,9);c.lineTo(0,5);c.lineTo(-10,9);c.closePath();
 c.strokeStyle='#10141b';c.lineWidth=3;c.stroke();c.fill();c.resetTransform();
}

// Both map scales follow the same road through the next merge.
export function traceRoute(c,car,gp,length,step){
 const {x,z}=car.position;
 const s=gp?look.s:car.distance,road=gp?null:ROADS[roadIndex(s)];
 if(gp||road&&!inCity(s)){
  c.beginPath();c.moveTo(x,z);
  const local=gp?0:localS(s),merge=gp?null:merges.get(road.index);
  for(let d=step;d<=length;d+=step){
   if(gp)gp.sample(s+d,point);
   else if(!road.closed&&local+d>=road.length){
    if(!merge)break;
    const next=ROADS[merge.road],along=local+d-road.length;
    deckPoint(next.start+((merge.s+along)%next.length),Math.max(0,11-along*.2),0,point);
   }else deckPoint(road.start+((local+d)%road.length),0,0,point);
   c.lineTo(point.x,point.z);
  }
  return true;
 }
 return false;
}
