import {MapCamera,fitChase,clipPath,clipPolygon} from './map-view.js';
import {LOOP_LENGTH,LOOP_RADIUS,roadPoint,rampCenter,serviceCenter,serviceRight,EXIT_START,wrapDistance,hasServiceRoad} from './route.js';
import {TUNNELS,BRIDGES,ROAD_LEFT,ROAD_RIGHT,MEDIAN_X,shoreX} from './freeway-layout.js';

// Dashboard map: a 3D chase view of the road ahead (traffic, lanes, tunnels,
// lake and mountains) that flies out to a tilted view of the whole circuit.
const MI=1609.344,TAU=Math.PI*2,STEP=12,COUNT=LOOP_LENGTH/STEP;
export const TUNNEL_NAMES=['SUMMIT TUNNEL','GLACIER TUNNEL'];
const CHASE={back:56,height:58,ahead:130,near:4,horizon:.27,player:.8};
const COLOR={sky0:'#020820',sky1:'#0b2f86',ground0:'#05174a',ground1:'#031035',grid:'110,190,255',lake:'rgba(38,132,255,.2)',shore:'rgba(120,210,255,.45)',
 oncoming:'rgba(70,118,214,.3)',ours:'rgba(120,205,255,.26)',edge:'rgba(220,244,255,.8)',dash:'rgba(255,255,255,.62)',tunnel:'rgba(1,6,24,.62)',
 gold:'#ffc857',goldFill:'rgba(255,200,87,.24)',car:'#eaf7ff',oncomingCar:'#5f93ff',player:'#3fd4ff',white:'#f4fbff'};
const FONT='"Barlow Condensed","Arial Narrow",sans-serif';

const smooth01=t=>t*t*(3-2*t);
const angleDelta=(a,b)=>{let d=(a-b)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d;};
export function formatMiles(m){m=Math.max(0,m);return m/MI>=.1?(m/MI).toFixed(1)+' MI':Math.max(50,Math.round(m*3.28084/50)*50)+' FT';}
// Peaks on the horizon, periodic around the full turn.
const ridge=a=>.42+.22*Math.sin(5*a+1.3)+.16*Math.sin(11*a+.4)+.14*Math.abs(Math.sin(23*a+2.1))+.06*Math.sin(41*a);

function sampleLoop(x){const a=new Float32Array(COUNT*2);for(let i=0;i<COUNT;i++){const p=roadPoint(i*STEP,x);a[2*i]=p.x;a[2*i+1]=p.z;}return a;}
function buildGeometry(){
 const shore=[];for(let s=0;s<LOOP_LENGTH;s+=60){const p=roadPoint(s,shoreX(s));shore.push([p.x,p.z]);}
 return {left:sampleLoop(-8.7),right:sampleLoop(ROAD_RIGHT),far:sampleLoop(ROAD_LEFT),median:sampleLoop(MEDIAN_X),shore};
}

// What lies ahead: the tunnel you are in, or the next tunnel / exit.
export function routeStatus(distance,x){
 const s=wrapDistance(distance);
 for(let i=0;i<TUNNELS.length;i++){const t=TUNNELS[i];if(s>=t.start&&s<t.end)return {area:TUNNEL_NAMES[i],next:'EXIT '+formatMiles(t.end-s)};}
 const marks=[...TUNNELS.map((t,i)=>({s:t.start,label:TUNNEL_NAMES[i]})),{s:EXIT_START,label:'EXIT · MEET'}];
 let best=null;for(const m of marks){const d=wrapDistance(m.s-s);if(!best||d<best.d)best={d,label:m.label};}
 const area=!hasServiceRoad(s)||x<=12?'NORTHLINE FWY':s>=9240||s<160?'NORTHLINE MEET':s<420?'ENTRY RAMP':'EXIT LANE';
 return {area,next:best.label+' '+formatMiles(best.d)};
}

export class RouteMap{
 constructor(canvas){
  this.canvas=canvas;this.ctx=canvas.getContext('2d');this.expanded=false;this.last=0;this.mix=0;this.yaw=null;this.orbitYaw=null;
  this.camera=new MapCamera();this.chase=new MapCamera();this.orbit=new MapCamera();this.size=[0,0];this.dirty=true;this.seed=null;this.geometry=null;this.labels={};
  this.panel=document.getElementById('map-panel');this.label=document.getElementById('map-label');this.next=document.getElementById('map-next');
  document.getElementById('map-toggle').onclick=()=>this.toggle();
  const measure=()=>{this.size=[canvas.clientWidth,canvas.clientHeight];this.dirty=true;};
  if(typeof ResizeObserver==='function')new ResizeObserver(measure).observe(canvas);else addEventListener('resize',measure);
  measure();
 }
 toggle(){
  this.expanded=!this.expanded;this.panel?.classList.toggle('expanded',this.expanded);document.getElementById('dash')?.classList.toggle('map-open',this.expanded);
  document.getElementById('map-toggle').setAttribute('aria-expanded',String(this.expanded));this.last=0;
 }
 text(el,key,value){if(el&&this.labels[key]!==value){this.labels[key]=value;el.textContent=value;}}
 update(distance,x,heading,players=new Map(),seed=0,traffic=[],count=traffic.length){
  const now=performance.now(),moving=Math.abs(this.mix-(this.expanded?1:0))>1e-3;
  if(now-this.last<(moving?0:45))return;
  const dt=Math.min(.25,(now-(this.last||now))/1000);this.last=now;
  if(this.dirty){const dpr=Math.min(devicePixelRatio||1,2);this.dpr=dpr;this.canvas.width=Math.max(1,Math.round(this.size[0]*dpr));this.canvas.height=Math.max(1,Math.round(this.size[1]*dpr));this.dirty=false;}
  const [w,h]=this.size;if(w<20||h<20)return;
  if(seed!==this.seed||!this.geometry){this.seed=seed;this.geometry=buildGeometry();}
  const status=routeStatus(distance,x);this.text(this.label,'area',this.expanded?'FULL CIRCUIT · 5.82 MI':status.area);this.text(this.next,'next',status.next);
  // Cameras: chase behind the car, orbit over the lake; blend while switching.
  const car=roadPoint(distance,x),carYaw=distance/LOOP_RADIUS+heading;
  this.yaw=this.yaw===null?carYaw:this.yaw+angleDelta(carYaw,this.yaw)*(1-Math.exp(-dt/.3));
  const ringYaw=Math.atan2(car.x-LOOP_RADIUS,-car.z);
  this.orbitYaw=this.orbitYaw===null?ringYaw:this.orbitYaw+angleDelta(ringYaw,this.orbitYaw)*(1-Math.exp(-dt/.4));
  this.mix+=Math.sign((this.expanded?1:0)-this.mix)*Math.min(Math.abs((this.expanded?1:0)-this.mix),dt/.5);
  const fx=Math.sin(this.yaw),fz=-Math.cos(this.yaw);
  this.chase.set([car.x-fx*CHASE.back,CHASE.height,car.z-fz*CHASE.back],[car.x+fx*CHASE.ahead,0,car.z+fz*CHASE.ahead],1,w/2,0,CHASE.near);
  fitChase(this.chase,[car.x,0,car.z],h*CHASE.horizon,h*CHASE.player);
  const ox=Math.sin(this.orbitYaw),oz=-Math.cos(this.orbitYaw),R=LOOP_RADIUS;
  this.orbit.set([R+ox*2.15*R,1.65*R,oz*2.15*R],[R+ox*.12*R,0,oz*.12*R],1,0,0,60);this.fitOrbit(w,h);
  const e=smooth01(this.mix),cam=this.camera,a=this.chase,b=this.orbit,lerp=(p,q)=>p+(q-p)*e;
  if(e<=0)cam.set(a.eye,[car.x+fx*CHASE.ahead,0,car.z+fz*CHASE.ahead],a.focal,a.cx,a.cy,a.near);
  else{const ta=[car.x+fx*CHASE.ahead,0,car.z+fz*CHASE.ahead],tb=[R+ox*.12*R,0,oz*.12*R];
   cam.set(a.eye.map((v,i)=>lerp(v,b.eye[i])),ta.map((v,i)=>lerp(v,tb[i])),lerp(a.focal,b.focal),lerp(a.cx,b.cx),lerp(a.cy,b.cy),lerp(a.near,b.near));}
  this.draw(cam,w,h,{distance,x,heading,car,carYaw,players,traffic,count,orbit:e>.5,now});
 }
 fitOrbit(w,h){
  const cam=this.orbit;let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(let i=0;i<48;i++){const a=i/48*TAU,v=cam.view(LOOP_RADIUS-Math.cos(a)*(LOOP_RADIUS+70),0,-Math.sin(a)*(LOOP_RADIUS+70)),sx=v[0]/v[2],sy=-v[1]/v[2];x0=Math.min(x0,sx);x1=Math.max(x1,sx);y0=Math.min(y0,sy);y1=Math.max(y1,sy);}
  const pad=12,focal=Math.min((w-pad*2)/(x1-x0),(h-pad*2-14)/(y1-y0));cam.focal=focal;cam.cx=w/2-focal*(x0+x1)/2;cam.cy=h/2+7-focal*(y0+y1)/2;
 }
 // Camera-space points for loop samples i0..i1 of a lateral line.
 loopPoints(cam,line,i0,i1,stride=1,y=0){const out=[];for(let i=i0;i<=i1;i+=stride){const k=((i%COUNT)+COUNT)%COUNT;out.push(cam.view(line[2*k],y,line[2*k+1]));}return out;}
 roadPoints(cam,s0,s1,ds,lateral,y=0){const out=[];for(let s=s0;s<=s1+1e-6;s+=ds){const p=roadPoint(s,lateral(s));out.push(cam.view(p.x,y,p.z));}return out;}
 polygon(c,cam,points){const poly=clipPolygon(points,cam.near);if(poly.length<3)return false;c.beginPath();poly.forEach((v,i)=>{const s=cam.screen(v);i?c.lineTo(s[0],s[1]):c.moveTo(s[0],s[1]);});c.closePath();return true;}
 path(c,cam,points,closed=false){if(closed)points=[...points,points[0]];for(const run of clipPath(points,cam.near))run.forEach((v,i)=>{const s=cam.screen(v);i?c.lineTo(s[0],s[1]):c.moveTo(s[0],s[1]);});}
 draw(cam,w,h,state){
  const c=this.ctx,g=this.geometry,{distance,car,carYaw,orbit,now}=state;
  c.setTransform(this.dpr,0,0,this.dpr,0,0);c.clearRect(0,0,w,h);c.lineJoin='round';c.lineCap='round';
  // Sky, mountains and ground.
  const hz=Math.max(-1,Math.min(h,cam.horizon()));
  if(hz>0){const sky=c.createLinearGradient(0,0,0,hz);sky.addColorStop(0,COLOR.sky0);sky.addColorStop(1,COLOR.sky1);c.fillStyle=sky;c.fillRect(0,0,w,hz+1);}
  const ground=c.createLinearGradient(0,Math.max(0,hz),0,h);ground.addColorStop(0,COLOR.ground0);ground.addColorStop(1,COLOR.ground1);c.fillStyle=ground;c.fillRect(0,Math.max(0,hz),w,h);
  if(hz>6){const camYaw=Math.atan2(cam.f[0],-cam.f[2]);
   for(const [amp,color] of [[.95,'#0d3592'],[.55,'#07205e']]){c.beginPath();c.moveTo(0,hz);for(let px=0;px<=w+4;px+=4){const a=camYaw+Math.atan((px-cam.cx)/cam.focal);c.lineTo(px,hz-ridge(a*(amp>.6?1:1.7)+(amp>.6?0:2))*hz*amp*.62);}c.lineTo(w,hz);c.closePath();c.fillStyle=color;c.fill();}
   c.fillStyle='rgba(120,215,255,.55)';c.fillRect(0,hz-.5,w,1);}
  // Lake.
  if(this.polygon(c,cam,g.shore.map(p=>cam.view(p[0],-.2,p[1])))){c.fillStyle=COLOR.lake;c.fill();c.strokeStyle=COLOR.shore;c.lineWidth=1;c.stroke();}
  // World-aligned grid scrolls under the car.
  const G=orbit?400:80,span=orbit?2600:1500,cx0=orbit?LOOP_RADIUS:car.x,cz0=orbit?0:car.z;c.beginPath();
  for(let k=Math.floor((cx0-span)/G);k<=Math.ceil((cx0+span)/G);k++)this.path(c,cam,[cam.view(k*G,0,cz0-span),cam.view(k*G,0,cz0+span)]);
  for(let k=Math.floor((cz0-span)/G);k<=Math.ceil((cz0+span)/G);k++)this.path(c,cam,[cam.view(cx0-span,0,k*G),cam.view(cx0+span,0,k*G)]);
  if(hz>0&&!orbit){const grid=c.createLinearGradient(0,hz,0,h);grid.addColorStop(0,`rgba(${COLOR.grid},0)`);grid.addColorStop(1,`rgba(${COLOR.grid},.22)`);c.strokeStyle=grid;}else c.strokeStyle=`rgba(${COLOR.grid},.12)`;
  c.lineWidth=1;c.stroke();
  if(orbit)this.drawCircuit(c,cam,g,state);else this.drawChase(c,cam,g,state,hz);
  // Friends.
  for(const p of state.players.values()){if(!Number.isFinite(p.distance))continue;const q=roadPoint(p.distance,Number(p.x)||0),base=cam.project(q.x,0,q.z);if(!base)continue;
   const top=cam.project(q.x,orbit?base[2]*.016:18,q.z)||base;c.strokeStyle=COLOR.gold;c.lineWidth=1.5;c.beginPath();c.moveTo(base[0],base[1]);c.lineTo(top[0],top[1]);c.stroke();
   c.fillStyle=COLOR.gold;c.beginPath();c.moveTo(top[0],top[1]-5);c.lineTo(top[0]+4,top[1]);c.lineTo(top[0],top[1]+5);c.lineTo(top[0]-4,top[1]);c.closePath();c.fill();
   c.font=`italic 700 11px ${FONT}`;c.textAlign='left';c.fillText(String(p.name||'FRIEND').slice(0,14).toUpperCase(),top[0]+7,top[1]+4);}
  // You: a chevron lying on the road, with a pulse ring.
  const P=cam.project(car.x,0,car.z);
  if(P&&!orbit){const glow=c.createRadialGradient(P[0],P[1],0,P[0],P[1],h*.34);glow.addColorStop(0,'rgba(63,212,255,.26)');glow.addColorStop(1,'rgba(63,212,255,0)');c.fillStyle=glow;c.fillRect(P[0]-h*.34,P[1]-h*.34,h*.68,h*.68);}
  if(P){const size=Math.max(.5,(orbit?15:13)*P[2]/cam.focal),fx=Math.sin(carYaw),fz=-Math.cos(carYaw),rx=-fz,rz=fx,pt=(f,r)=>cam.project(car.x+fx*f*size+rx*r*size,.3,car.z+fz*f*size+rz*r*size);
   const pulse=(now/1400)%1,ring=[];for(let i=0;i<24;i++){const a=i/24*TAU,v=cam.view(car.x+Math.cos(a)*size*(1+pulse*2.6),0,car.z+Math.sin(a)*size*(1+pulse*2.6));ring.push(v);}
   if(this.polygon(c,cam,ring)){c.strokeStyle=`rgba(63,212,255,${.75*(1-pulse)})`;c.lineWidth=1.5;c.stroke();}
   const pts=[pt(.75,0),pt(-.55,.55),pt(-.25,0),pt(-.55,-.55)];
   if(pts.every(Boolean)){c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fillStyle='rgba(63,212,255,.28)';c.lineWidth=6;c.strokeStyle='rgba(63,212,255,.28)';c.stroke();c.fillStyle=COLOR.player;c.fill();c.lineWidth=1.6;c.strokeStyle=COLOR.white;c.stroke();}
   if(orbit){c.font=`italic 800 12px ${FONT}`;c.fillStyle=COLOR.white;c.textAlign='center';c.fillText('YOU',P[0],P[1]+20);}}
 }
 drawChase(c,cam,g,state,hz){
  const {distance,car}=state,i0=Math.floor((distance-150)/STEP),i1=i0+Math.ceil(1750/STEP);
  // The rest of the loop, far across the lake.
  c.beginPath();this.path(c,cam,this.loopPoints(cam,g.median,i1,i0+COUNT,3));c.strokeStyle='rgba(120,200,255,.42)';c.lineWidth=1.5;c.stroke();
  const L=this.loopPoints(cam,g.left,i0,i1),Rt=this.loopPoints(cam,g.right,i0,i1),F=this.loopPoints(cam,g.far,i0,i1),M=this.loopPoints(cam,g.median,i0,i1);
  if(this.polygon(c,cam,[...F,...M.slice().reverse()])){c.fillStyle=COLOR.oncoming;c.fill();}
  if(this.polygon(c,cam,[...L,...Rt.slice().reverse()])){const road=c.createLinearGradient(0,Math.max(0,hz),0,c.canvas.height/this.dpr);road.addColorStop(0,'rgba(120,205,255,.12)');road.addColorStop(1,'rgba(120,205,255,.36)');c.fillStyle=road;c.fill();}
  c.beginPath();this.path(c,cam,L);this.path(c,cam,Rt);c.strokeStyle=COLOR.edge;c.lineWidth=1.2;c.stroke();
  c.beginPath();this.path(c,cam,M);c.strokeStyle='rgba(160,220,255,.5)';c.lineWidth=1;c.stroke();
  // Lane dashes near the car.
  c.beginPath();for(let s=Math.ceil((distance-40)/12)*12;s<distance+320;s+=12)for(const lx of [-4,0,4]){const p=roadPoint(s,lx),q=roadPoint(s+3.5,lx);this.path(c,cam,[cam.view(p.x,0,p.z),cam.view(q.x,0,q.z)]);}
  c.strokeStyle=COLOR.dash;c.lineWidth=1;c.stroke();
  // Your lane ahead, Tesla-style: a bright path that fades out.
  if(this.polygon(c,cam,[...this.roadPoints(cam,distance,distance+240,12,()=>state.x-1.7,.05),...this.roadPoints(cam,distance,distance+240,12,()=>state.x+1.7,.05).reverse()])){const P0=cam.project(car.x,0,car.z),P1=roadPoint(distance+240,state.x),Q=cam.project(P1.x,0,P1.z);
   if(P0&&Q){const lane=c.createLinearGradient(0,P0[1],0,Q[1]);lane.addColorStop(0,'rgba(63,212,255,.5)');lane.addColorStop(1,'rgba(63,212,255,0)');c.fillStyle=lane;c.fill();}}
  // Entry ramp, exit lane and the meet.
  const near=(s0,s1)=>{const a=wrapDistance(s0-distance+200),b=wrapDistance(s1-distance+200);return a<2000||b<2000||a>b;};
  c.fillStyle=COLOR.goldFill;c.strokeStyle='rgba(255,200,87,.7)';c.lineWidth=1;
  if(near(0,420)&&this.polygon(c,cam,[...this.roadPoints(cam,0,420,14,s=>rampCenter(s)-3),...this.roadPoints(cam,0,420,14,s=>rampCenter(s)+3).reverse()])){c.fill();c.stroke();}
  if(near(EXIT_START,LOOP_LENGTH)&&this.polygon(c,cam,[...this.roadPoints(cam,EXIT_START,LOOP_LENGTH,14,s=>serviceCenter(s)-3),...this.roadPoints(cam,EXIT_START,LOOP_LENGTH,14,s=>serviceCenter(s)+3).reverse()])){c.fill();c.stroke();}
  if(near(9280,9430)&&this.polygon(c,cam,[...this.roadPoints(cam,9280,9430,10,s=>serviceCenter(s)-3),...this.roadPoints(cam,9280,9430,10,s=>serviceRight(s)).reverse()])){c.fill();c.stroke();}
  // Tunnels: darkened bore with lit portals; overpasses as bars across the road.
  // Laps accumulate distance, so place landmarks relative to the car.
  const rel=(s,back)=>distance+wrapDistance(s-distance+back)-back;
  TUNNELS.forEach((t,n)=>{
   const start=rel(t.start,t.end-t.start+150),end=start+t.end-t.start,a=Math.max(start,distance-150),b=Math.min(end,distance+1600);
   if(b>a&&this.polygon(c,cam,[...this.roadPoints(cam,a,b,STEP,()=>ROAD_LEFT),...this.roadPoints(cam,a,b,STEP,()=>ROAD_RIGHT).reverse()])){c.fillStyle=COLOR.tunnel;c.fill();
    // Wireframe bore: wall tops along both sides and a rib every 60 m.
    c.beginPath();this.path(c,cam,this.roadPoints(cam,a,b,STEP,()=>ROAD_LEFT-1,9));this.path(c,cam,this.roadPoints(cam,a,b,STEP,()=>ROAD_RIGHT+1,9));
    for(let r=Math.ceil(a/60)*60;r<=b;r+=60){const A=roadPoint(r,ROAD_LEFT-1),B=roadPoint(r,ROAD_RIGHT+1);this.path(c,cam,[cam.view(A.x,0,A.z),cam.view(A.x,9,A.z),cam.view(B.x,9,B.z),cam.view(B.x,0,B.z)]);}
    c.strokeStyle='rgba(63,212,255,.5)';c.lineWidth=1;c.stroke();}
   for(const s of [start,end]){const d=s-distance;if(d<-40||d>1600)continue;const q=lx=>roadPoint(s,lx),A=q(ROAD_LEFT-2),B=q(ROAD_RIGHT+2);
    const pts=[cam.project(A.x,0,A.z),cam.project(A.x,12,A.z),cam.project(B.x,12,B.z),cam.project(B.x,0,B.z)];if(!pts.every(Boolean))continue;
    c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.strokeStyle=COLOR.white;c.lineWidth=1.4;c.stroke();
    if(s===start&&d>20&&c.canvas.height/this.dpr>130){c.font=`italic 700 11px ${FONT}`;c.fillStyle=COLOR.white;c.textAlign='center';c.fillText(TUNNEL_NAMES[n],(pts[1][0]+pts[2][0])/2,Math.min(pts[1][1],pts[2][1])-5);}}
  });
  for(const bridge of BRIDGES){const s=rel(bridge,30),d=s-distance;if(d>1500)continue;const A=roadPoint(s,ROAD_LEFT-6),B=roadPoint(s,ROAD_RIGHT+6),pa=cam.project(A.x,7,A.z),pb=cam.project(B.x,7,B.z),fa=cam.project(A.x,0,A.z),fb=cam.project(B.x,0,B.z);
   if(pa&&pb&&fa&&fb){c.beginPath();c.moveTo(fa[0],fa[1]);c.lineTo(pa[0],pa[1]);c.lineTo(pb[0],pb[1]);c.lineTo(fb[0],fb[1]);c.strokeStyle='rgba(200,235,255,.7)';c.lineWidth=Math.max(1,Math.min(4,cam.focal*1.6/pa[2]));c.stroke();}}
  // Traffic: short bars along the lane, sized by depth.
  for(let i=0;i<state.count;i++){const t=state.traffic[i];if(!t||!t.mesh?.visible||!Number.isFinite(t.distance))continue;const dir=t.direction<0?-1:1,d=t.distance-distance;
   if(Math.abs(((d%LOOP_LENGTH)+LOOP_LENGTH*1.5)%LOOP_LENGTH-LOOP_LENGTH/2)>1700)continue;
   const p=roadPoint(t.distance+2.3*dir,t.x),q=roadPoint(t.distance-2.3*dir,t.x),A=cam.project(p.x,.6,p.z),B=cam.project(q.x,.6,q.z);if(!A||!B)continue;
   c.beginPath();c.moveTo(A[0],A[1]);c.lineTo(B[0],B[1]);c.strokeStyle=dir<0?COLOR.oncomingCar:COLOR.car;c.lineWidth=Math.max(1.4,Math.min(7,cam.focal*1.9/A[2]));c.stroke();}
  // Haze where the road meets the horizon.
  if(hz>0){const haze=c.createLinearGradient(0,hz,0,hz+c.canvas.height/this.dpr*.2);haze.addColorStop(0,'rgba(8,34,110,.95)');haze.addColorStop(1,'rgba(8,34,110,0)');c.fillStyle=haze;c.fillRect(0,hz,c.canvas.width,c.canvas.height*.2/this.dpr+1);}
  // Meet and exit labels when in view.
  c.font=`italic 700 11px ${FONT}`;c.textAlign='center';c.fillStyle=COLOR.gold;
  for(const [s,lx,text] of [[9330,50,'NORTHLINE MEET'],[EXIT_START+40,9,'EXIT']]){const d=wrapDistance(s-distance+100)-100;if(d<15||d>1200)continue;const p=roadPoint(s,lx),q=cam.project(p.x,9,p.z);if(q)c.fillText(text,q[0],q[1]);}
 }
 drawCircuit(c,cam,g,state){
  c.beginPath();this.path(c,cam,this.loopPoints(cam,g.median,0,COUNT-1,2),true);c.strokeStyle='rgba(70,118,214,.55)';c.lineWidth=7;c.stroke();
  c.beginPath();this.path(c,cam,this.loopPoints(cam,g.left,0,COUNT-1,2),true);c.strokeStyle='rgba(150,220,255,.95)';c.lineWidth=2.6;c.stroke();
  TUNNELS.forEach((t,n)=>{const a=Math.floor(t.start/STEP),b=Math.ceil(t.end/STEP);c.beginPath();this.path(c,cam,this.loopPoints(cam,g.median,a,b));c.strokeStyle='#01061a';c.lineWidth=8;c.stroke();c.setLineDash([3,3]);c.strokeStyle='#3fd4ff';c.lineWidth=2;c.stroke();c.setLineDash([]);
   const m=roadPoint((t.start+t.end)/2,-130),q=cam.project(m.x,0,m.z);if(q){c.font=`italic 700 11px ${FONT}`;c.fillStyle='#bfefff';c.textAlign='center';c.fillText(TUNNEL_NAMES[n],q[0],q[1]-6);}});
  for(const s of BRIDGES){const A=roadPoint(s,ROAD_LEFT-20),B=roadPoint(s,ROAD_RIGHT+20),pa=cam.project(A.x,0,A.z),pb=cam.project(B.x,0,B.z);if(pa&&pb){c.beginPath();c.moveTo(pa[0],pa[1]);c.lineTo(pb[0],pb[1]);c.strokeStyle='rgba(220,244,255,.7)';c.lineWidth=2;c.stroke();}}
  c.beginPath();this.path(c,cam,this.roadPoints(cam,EXIT_START,LOOP_LENGTH+420,20,s=>serviceCenter(s)));c.strokeStyle=COLOR.gold;c.lineWidth=2;c.stroke();
  c.font=`italic 700 11px ${FONT}`;c.textAlign='center';c.fillStyle=COLOR.gold;
  for(const [s,lx,text] of [[9310,250,'NORTHLINE MEET'],[EXIT_START,230,'EXIT']]){const p=roadPoint(s,lx),q=cam.project(p.x,0,p.z);if(q)c.fillText(text,q[0],q[1]);}
  const lake=cam.project(LOOP_RADIUS,0,0);if(lake){c.font=`italic 800 13px ${FONT}`;c.fillStyle='rgba(190,235,255,.85)';c.fillText('LAKE AZUR',lake[0],lake[1]);c.font=`600 9px ${FONT}`;c.fillStyle='rgba(190,235,255,.55)';c.fillText('NORTHLINE · 5.82 MI LOOP',lake[0],lake[1]+12);}
  for(let i=0;i<state.count;i++){const t=state.traffic[i];if(!t||!t.mesh?.visible||!Number.isFinite(t.distance))continue;const p=roadPoint(t.distance,t.x),q=cam.project(p.x,0,p.z);if(q){c.fillStyle=t.direction<0?COLOR.oncomingCar:COLOR.car;c.fillRect(q[0]-1,q[1]-1,2.2,2.2);}}
 }
}
