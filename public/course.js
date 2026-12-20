import {raceSurface} from './race-surface.js';
import {gpPath,gpBox,GP_EDGE,GP_WALL} from './gp-path.js';
import {CITY,ROAD} from './track.js';

export const MODES=['hesi','racing'];
export const ROOM_MODES=['hesi','gp'];
export function gridStart(mode,slot=0,length=4.79){
 if(mode==='hesi')return {distance:ROAD.downtown.start+485-slot*9,x:0,heading:0};
 if(mode==='gp'){
  const [mark,z]=gpBox(slot);
  // Leave the painted front bar visible just ahead of the bumper.
  return {x:mark-.44-length*.5,distance:CITY-z,heading:Math.PI/2};
 }
 throw Error('Unknown mode');
}

// Signed distance to a swept strip. Intersections take the union of all
// branches, so neither curbs nor invisible walls close off a junction.
export function course(lines){
 const grid=new Map(),key=(x,z)=>Math.floor(x/72)*1000+Math.floor(z/72);
 const edges=[];
 for(const line of lines){
  let length=0;
  for(let i=1;i<line.points.length;i++){
   const [x,z,h=0,w=line.half,bank=h/7.5]=line.points[i-1],
    [b,c,k=0,width=line.half,slope=k/7.5]=line.points[i],dx=b-x,dz=c-z,l=Math.hypot(dx,dz);
   if(l<.001)continue;
   const e={line,w,dw:width-w,bank,db:slope-bank,x,z,dx,dz,l,h,dh:k-h,along:length,ux:dx/l,uz:dz/l};
   edges.push(e);length+=l;
   for(let a=Math.floor((Math.min(x,b)-30)/72);a<=Math.floor((Math.max(x,b)+30)/72);a++)
    for(let j=Math.floor((Math.min(z,c)-30)/72);j<=Math.floor((Math.max(z,c)+30)/72);j++){
     const id=a*1000+j;if(!grid.has(id))grid.set(id,[]);grid.get(id).push(e);
    }
  }
  line.length=length;
 }
 function near(x,z,out={},skip=null,global=false){
  let best=Infinity;out.edge=null;
  for(const e of global?edges:grid.get(key(x,z))||[]){
   if(e.line===skip)continue;
   const s=Math.min(e.l,Math.max(0,(x-e.x)*e.ux+(z-e.z)*e.uz));
   const dx=x-e.x-e.ux*s,dz=z-e.z-e.uz*s,d=Math.hypot(dx,dz)-(e.w+e.dw*s/e.l);
   if(d>=best)continue;
   best=d;out.edge=e;out.dx=dx;out.dz=dz;out.s=e.along+s;
   out.offset=dz*e.ux-dx*e.uz;out.height=e.h+e.dh*s/e.l;out.bank=e.bank+e.db*s/e.l;
  }
  return best;
 }
 // The same route samples drive the map, kerbs, bend preview and clock.
 function sample(metres,out={}){
  const total=lines[0].length,s=((metres%total)+total)%total;
  let lo=0,hi=edges.length-1;
  while(lo<hi){const mid=(lo+hi+1)>>1;if(edges[mid].along<=s)lo=mid;else hi=mid-1;}
  const e=edges[lo],t=(s-e.along)/e.l;
  out.x=e.x+t*e.dx;out.z=e.z+t*e.dz;out.y=e.h+e.dh*t;out.bank=e.bank+e.db*t;out.ux=e.ux;out.uz=e.uz;return out;
 }
 const curveStart={},curveEnd={};
 function curvature(s){
  const a=section(s-12,curveStart),b=section(s+12,curveEnd);
  return Math.atan2(a.ux*b.uz-a.uz*b.ux,a.ux*b.ux+a.uz*b.uz)/24;
 }
 const hit={};
 function contacts(car,resolve,hits=[]){
  const sn=Math.sin(car.psi),cs=Math.cos(car.psi),radius=car.spec.width/2,arm=car.spec.length/2-radius;
  for(let side=-1;side<=1;side+=2){
   const a=side*arm;
   // The white line ends the racing surface. The wall is beyond the kerb and apron.
   const d=radius+near(car.x+sn*a,CITY-car.s-cs*a,hit)-(hit.edge?.line.runoff||0);
   if(d<=0||!hit.edge)continue;
   const r=Math.hypot(hit.dx,hit.dz),nx=-hit.dx/r,nz=-hit.dz/r;
   car.x+=nx*d;car.s-=nz*d;
   const impact=resolve(car,[a,0],[sn*nx-cs*nz,cs*nx+sn*nz],{x:0,y:0},Infinity,.08,.28);
   if(impact>0)hits.push({id:'edge',impact,
    forward:a-radius*(sn*nx-cs*nz),right:-radius*(cs*nx+sn*nz)});
  }
  return hits;
 }
 function recover(car){
  near(car.x,CITY-car.s,hit,null,true);
  car.x-=hit.dx;car.s+=hit.dz;
  const {ux,uz}=hit.edge;
  const reverse=!hit.edge.line.race&&Math.sin(car.psi)*ux-Math.cos(car.psi)*uz<0;
  car.psi=Math.atan2(ux,-uz)+(reverse?Math.PI:0);
 }
 const length=lines.reduce((a,l)=>a+l.length,0);
 const {height,slope,section}=raceSurface({sample,near,length});
 return {lines,edges,near,contacts,recover,sample,curvature,length,height,slope,section};
}

export const gp=course([{name:'Kaze GP',race:true,half:GP_EDGE,runoff:GP_WALL-GP_EDGE,points:gpPath}]);
