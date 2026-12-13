import {SEGMENTS,FUEL,streetDistance} from './streets.js';
import {waterField,roadClearance,PARK,RUNWAY} from './terrain.js';

// Footprints (width along the street, depth, roof height) of the baked GLBs.
// All local +Z faces point towards the road except the helipad block.
const sizes={
 cinema:[18.6,21.4,20.6],flats:[18.6,18.6,17.5],clinic:[37.6,18.6,19.5],
 corner:[18.5,20.7,14],apartments:[54,18,31.7],laundry:[18,18,9],
 factory:[54,18,17.8],shops:[18,18.4,15.4],court:[18,36,5],
 metro0:[34.4,51.1,77.5],metro1:[24.1,16.7,32.3],metro2:[23.8,34.7,53.5],
 metro3:[29.1,31.4,63.3],metro4:[63,37,87.2],metro5:[21,18,44.3]
};
[[19,19,47],[35,19,108],[29,25,94],[33,18,123],[25,25,78],[29,17,63],[33,18,67],
 [18,12,30],[26,17,56],[40,35,199],[17,17,15],[28,28,133],[18,26,37],[30,22,105],
 [19,22,34],[11,23,28],[15,24,54]].forEach((a,i)=>sizes['mid'+i]=a);

const retail=['metro1','corner','metro5','shops','flats','laundry','mid7','mid14','clinic','mid10','mid15','apartments','cinema'];
const finance=['metro2','mid1','mid2','mid3','metro3','mid8','mid4','mid5','mid6','mid0','metro0','metro4','mid9','mid11','mid13','metro5'];
const housing=['mid12','mid16','mid7','mid10','mid14','mid15','apartments','flats','corner','metro1','court','mid0','mid5'];
const docks=['factory','mid10','clinic','apartments','mid14','shops','laundry','mid15','corner'];

// Separating axes of the two rectangles. Check oriented lots rather than
// circles so two adjacent storefronts can share a street wall.
function overlaps(a,b){
 const x=b.x-a.x,z=b.z-a.z;
 if(x*x+z*z>(a.radius+b.radius+1)**2)return false;
 const c=Math.abs(a.ux*b.ux+a.uz*b.uz),s=Math.abs(a.ux*b.uz-a.uz*b.ux);
 return Math.abs(x*a.ux+z*a.uz)<a.w+b.w*c+b.d*s+.3&&
  Math.abs(z*a.ux-x*a.uz)<a.d+b.d*c+b.w*s+.3&&
  Math.abs(x*b.ux+z*b.uz)<b.w+a.w*c+a.d*s+.3&&
  Math.abs(z*b.ux-x*b.uz)<b.d+a.d*c+a.w*s+.3;
}
const footprint=(x,z,ux,uz,w,d)=>({x,z,ux,uz,w,d,radius:Math.hypot(w,d)});
export function planBlocks(towers=[]){
 const lots=[],grid=new Map(),key=(i,j)=>i*1000+j;
 const reserve=b=>{
  const id=key(Math.floor(b.x/90),Math.floor(b.z/90));
  if(!grid.has(id))grid.set(id,[]);
  grid.get(id).push(b);
 };
 for(const t of towers)reserve(footprint(t.x,t.z,Math.cos(t.rot),-Math.sin(t.rot),t.w/2,t.d/2));
 for(const [x,z,h] of FUEL)reserve(footprint(x,z-9*Math.cos(h),1,0,21,26));
 function fits(b){
  const {x,z,w,d,ux,uz,radius}=b;
  const i=Math.floor(x/90),j=Math.floor(z/90);
  for(let a=i-1;a<=i+1;a++)for(let k=j-1;k<=j+1;k++)
   for(const other of grid.get(key(a,k))||[])if(overlaps(b,other))return false;
  if(z>1550&&x>RUNWAY.x0-60&&x<RUNWAY.x1+60)return false;
  if(Math.hypot(x-PARK.x,z-PARK.z)<PARK.r-60)return false;
  if(waterField(x,z)>-radius-2||roadClearance(x,z,60)<radius+16||streetDistance(x,z)<Math.min(w,d)+1)return false;
  // Along the full perimeter, including the backs of buildings near
  // alleys and the corners of plots along a bend.
  for(const side of [-1,1]){
   for(let u=-w;u<w+6;u+=6){
    const t=Math.min(u,w);
    if(streetDistance(x+ux*t-uz*d*side,z+uz*t+ux*d*side)<3.65)return false;
   }
   for(let v=-d+5;v<d;v+=5)
    if(streetDistance(x+ux*w*side-uz*v,z+uz*w*side+ux*v)<3.65)return false;
  }
  return true;
 }
 let seed=9123;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 // Arterials get first choice at corners. Keep homes on local streets,
 // logistics around the docks and taller offices around the Inner Ring.
 for(const e of [...SEGMENTS].sort((a,b)=>b.half-a.half)){
  const {x,z,dx,dz,l,half}=e,ux=dx/l,uz=dz/l;
  if(l<18||half===4.65||half>15||e.road.name==='Apron')continue;
  for(const side of [-1,1]){
   for(let t=1;t<l-12;){
    const a=x+ux*t,b=z+uz*t;
    const core=Math.abs(a)<1630&&b<200&&b>-2460;
    const business=core||b<-750&&b>-2300&&half>=7;
    const port=a<-5200||b>0&&a>2600;
    const pool=port?docks:business&&rand()<(core ? .74:.43)?finance:half<6?housing:retail;
    let name=pool[Math.floor(rand()*pool.length)];
    if(Math.abs(a+4000)<225&&Math.abs(b+1594)<75){
     const block=Math.floor(t/24)+(side>0?2:0);
     name=['metro1','metro3','metro5','metro2','metro0','metro4'][block%6];
    }
    const [width,depth,height]=sizes[name],scale=.92+.14*rand();
    const w=width*scale/2,d=depth*scale/2,offset=half+d+4.5+rand()*1.6;
    const parcel=footprint(a+ux*w-uz*side*offset,b+uz*w+ux*side*offset,ux,uz,w,d);
    if(t+w>l||!fits(parcel)){t+=6;continue;}
    const yaw=Math.atan2(ux,uz)+side*Math.PI/2+(name==='metro4'?Math.PI:0);
    const sy=.93+rand()*.19;
    reserve(parcel);lots.push({...parcel,name,yaw,scale,sy,height:height*sy,seed:rand()});
    t+=2*w+.75+rand()*(half<6?5:1.8);
   }
  }
 }
 return lots;
}
