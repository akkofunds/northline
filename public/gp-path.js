// Kaze GP, flat with the pit straight facing east. Each control is the
// intersection of two tangents and a preferred centreline radius in metres.
export const GP_EDGE=8.8,GP_WALL=14.45,GP_LAPS=2;
export const TUNNEL_IN=10320,TUNNEL_OUT=10740;
// Positive inside a forest sector. Fade its cut banks into the ordinary
// verge in the first and last 32 m without altering the collision surface.
const depth=(s,start,end)=>Math.min(s-start,end-s);
export const passDepth=s=>Math.max(depth(s,938,2870),depth(s,4550,7740),depth(s,11800,13900));
export const forestPass=s=>passDepth(s)>0;
// Shared by the rock face and its tree line. Distances run outward from
// the road centre, heights are relative to the edge of the flat circuit.
export function passBank(s,side){
 const t=Math.max(0,Math.min(1,(passDepth(s)-3)/29)),fade=t*t*(3-2*t);
 // Long folds carry shorter weathered ribs. Keep the crest above
 // the shoulder, and leave the rail and runoff on the flat section.
 const rib=Math.sin(.237*s+side)+.43*Math.sin(.59*s);
 const height=fade*(.55+Math.max(0,side*Math.sin(.013*s)+.36*Math.cos(.035*s))*(9.4+1.02*rib));
 const shoulder=21.6+Math.sin(s*.28),crest=25+1.4*Math.sin(s*.076);
 const slope=r=>-3.5*(r-20)/23*(1-fade);
 return {shoulder,crest,base:height*(.6+.097*rib)+slope(shoulder),top:height+slope(crest)};
}
export const ridgeTunnel=s=>s>TUNNEL_IN&&s<TUNNEL_OUT;
const bends=[
 // East sector. Two staggered squares feed a long bowl.
 [830,0,155],[885,-375,150],[1140,-375,150],[1300,-190,145],
 [1490,-330,167],[1670,-212,170],[1954,-260,200],[2009,-655,170],
 [1740,-805,176],[1446,-505,190],[1135,-572,128],[1300,-862,134],
 [1155,-1066,166],[847,-930,200],
 // Two links through the infield, then a rising-radius left onto the back straight.
 [607,-349,175],[388,-302,130],[251,-476,137],[4,-354,130],
 [-260,-480,119],[-143,-722,130],[176,-808,145],[20,-1130,165],
 [457,-1290,220],[608,-1470,158],[516,-1760,154],
 // North chicane and ridge.
 [-759,-1760,218],[-978,-1552,150],[-1198,-1690,150],[-1455,-1590,154],
 [-1400,-1270,148],[-675,-1355,152],[-538,-1140,110],[-777,-1000,120],
 [-1020,-1130,145],[-1382,-868,193],
 // West sweep. Three separate turns lead to the stadium.
 [-1780,-778,198],[-1770,-431,176],[-1500,-320,142],[-1320,-712,141],
 [-1035,-719,122],[-870,-896,160],[-612,-759,145],[-640,-503,140],
 [-1028,-470,130],[-1115,-213,122],[-852,-142,128],[-588,-358,126],
 [-424,-253,124],[-384,0,132]
];
const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const direction=(a,b)=>Math.atan2(b[1]-a[1],b[0]-a[0]);
const stripe=[5,0];
export const gpTurns=[];
export const gpPath=[[...stripe,0,GP_EDGE,0]];
let length=0;
function add(x,z){
 const p=[x,z,0,GP_EDGE,0];
 length+=distance(gpPath.at(-1),p);
 gpPath.push(p);
}
function straight(x,z){
 const [a,b]=gpPath.at(-1),n=Math.ceil(Math.hypot(x-a,z-b)/4);
 for(let i=1;i<=n;i++)add(a+(x-a)*i/n,b+(z-b)*i/n);
}
for(const [i,p] of bends.entries()){
 const before=bends[i-1]??stripe,after=bends[i+1]??stripe;
 const h=direction(before,p),delta=direction(p,after)-h;
 const angle=Math.atan2(Math.sin(delta),Math.cos(delta)),side=Math.sign(angle);
 // Reserve a real straight between bends so drivers can unwind the wheel.
 const tan=Math.tan(Math.abs(angle)/2);
 const cut=Math.min(p[2]*tan,(Math.min(distance(before,p),distance(p,after))-60)*.5);
 const radius=cut/tan;
 const x=p[0]-cut*Math.cos(h),z=p[1]-cut*Math.sin(h);
 straight(x,z);
 const entry=length,n=Math.ceil(radius*Math.abs(angle)/3);
 for(let j=1;j<=n;j++){
  const a=h+angle*j/n;
  add(x+side*radius*(Math.sin(a)-Math.sin(h)),z+side*radius*(Math.cos(h)-Math.cos(a)));
 }
 gpTurns.push({entry,apex:(entry+length)/2,exit:length,radius,angle});
}
straight(...stripe);
export const GP_LENGTH=length;
export const GP_KM=(GP_LENGTH/1000).toFixed(2);
export const gpBox=i=>[-8*i,i%2===0?-3.7:3.7];
