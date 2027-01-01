import * as T from 'three';
import {gp} from './course.js';
import {forestPass,ridgeTunnel} from './gp-path.js';

export const terraces=[[525,1,13],[706,1,15],[3210,-1,18],[3980,1,12],[8240,-1,14],[10020,1,9],[11430,-1,9],[14600,1,20],[15340,-1,15]];

// Ribbon artwork stays attached to the wall at bends. All panels, pit
// signs and emergency arrows share a single texture and a draw per cell.
export function venue({bar,instance,plain,glazing,led,canvasMap,pos,root,groups}){
 const navy=0x111c2d,steel=0x676e7a,white=0xdedfd9,red=0xd8301c;
 const decals=canvasMap(1024,1024,c=>{
  const bands=[
   ['#101923','#faf8ee','N O R T H L I N E'],['#cc2a18','#fff8e3','KAZE   MOTORSPORT'],
   ['#f4ebdb','#21354a','風    KAZE   CIRCUIT'],['#193964','#eceef1','APEX   /   RACING'],
   ['#ffd248','#211c1b','N  1     PERFORMANCE'],['#111820','#d1f8f1','RACE    CONTROL'],
   ['#0e1720','#79f6ac',''],['#196052','#ffffff','EXIT      +      100 m']
  ];
  for(const [i,[bg,ink,copy]] of bands.entries()){
   c.save();c.translate(0,i*128);c.fillStyle=bg;c.fillRect(0,0,1024,128);
   if(i<5){
    for(let k=0;k<3;k++){
     c.fillStyle=i===0||i===2?'#e64127':ink;
     c.beginPath();const a=k*26+45;c.moveTo(a,99);c.lineTo(a+37,29);c.lineTo(a+55,29);c.lineTo(a+18,99);c.fill();
    }
   }
   c.font='italic 900 82px Arial, sans-serif';c.textAlign='center';c.textBaseline='middle';
   c.fillStyle=ink;c.fillText(copy,i<5?578:512,70,i<5?753:960);
   if(i===6)for(let x=96;x<1024;x+=208){
    c.fillStyle=ink;
    for(let y=0;y<9;y++)c.fillRect(x-7,16+10*y,14,9);
    for(const n of [-1,1])for(let j=0;j<7;j++)c.fillRect(x+n*j*7-6,93-j*7,12,9);
   }
   const gradient=c.createLinearGradient(0,0,0,128);
   for(const [x,a] of [[0,.43],[.1,0],[.69,.05],[1,.53]])gradient.addColorStop(x,'rgba(9,13,19,'+a+')');
   c.fillStyle=gradient;c.fillRect(0,0,1024,128);c.restore();
  }
 });
 const artwork=new T.MeshLambertMaterial({map:decals,side:T.DoubleSide});
 const lightbox=new T.MeshBasicMaterial({map:decals,side:T.DoubleSide});
 const cells=new Map();
 function print(p,q,r,b,h,row,lit=false){
  const key=Math.floor(p.x/280)+':'+Math.floor(p.z/280)+':'+lit;
  if(!cells.has(key))cells.set(key,{lit,xyz:[],uv:[],idx:[]});
  const {xyz,uv,idx}=cells.get(key),i=xyz.length/3;
  const u=r>0?1:0,v=1-(row+1)/8+.002;
  xyz.push(...pos(p,r,b),...pos(p,r,b+h),...pos(q,r,b),...pos(q,r,b+h));
  uv.push(u,v,u,v+.121,1-u,v,1-u,v+.121);
  idx.push(i,i+1,i+2,i+2,i+1,i+3);
 }
 // The longer walls break into separate trackside liveries per sector.
 for(const side of [-1,1]){
  for(let i=0;i<gp.length-7;i+=7){
   if(forestPass(i+4)||ridgeTunnel(i+4)||i>406&&i<15920&&Math.sin(i*.029+side)<-.21)continue;
   const tile=(Math.floor(i/154)+(side>0?1:3))%5;
   print(gp.section(i),gp.section(i+7),side*14.27,.235,.825,tile);
  }
 }
 // The timing suites stand above the roof line at the end of the pits.
 const p=gp.section(241);
 bar(p,-26,17,19,13,15,navy);
 for(let k=0;k<3;k++){
  const y=12.1+4.14*k,w=24+3*k;
  bar(p,-25,y,w,3.4,17,0x4d6276,glazing);
  bar(p,-25,y+1.94,w+1,.51,18,white);
  bar(p,-16.04,y-1.48,w,.31,.19,k===2?red:navy);
  for(let j=-4;j<=4;j++)bar(gp.section(241+w*j/9),-16.42,y,.16,3.5,.32,navy);
  for(let j=-3;j<=3;j++)bar(gp.section(241-w/2),-25+j*2.29,y,.24,3.5,.14,navy);
 }
 bar(p,-25,22.95,35,1.34,19,navy);
 bar(p,-15.38,22.16,35,.075,.22,0xffedd2,led);
 print(gp.section(234),gp.section(248),-15.45,22.31,1.33,5,true);
 for(let i=0;i<5;i++){
  const x=gp.section(231+i*5);
  bar(x,-25,26, .14,6,.13,steel);
  for(const y of [27,28,28.7])bar(x,-25,y,.19,.15,2.28,white);
 }
 // Small covered marshal posts. The paired orange silhouettes sit behind
 // a low sill, with roof lights and signal boards facing the approaching cars.
 for(const s of [478,880,1523,1867,2512,2952,3505,4180,4720,5420,6170,7020,7830,8530,9625,10280,10975,11320,12680,13240,14155,15050,15700]){
  const p=gp.section(s),side=gp.curvature(s+55)>0?-1:1,d=side*17.8;
  bar(p,d,.37,4.6,2.99,4.33,steel);
  bar(p,d,1.96,4.61,.59,4.44,navy);
  bar(p,d,4.22,5.33,.34,5.22,white);
  bar(p,d,4.02,5.4,.16,5.26,red);
  for(const n of [-1,1]){
   const post=gp.section(s+n*2.19);
   for(const j of [-1,1])bar(post,d+j*2.03,3,.13,2.18,.13,steel);
   const marshal=gp.section(s+n*.78);
   bar(marshal,d,2.49,.52,.84,.41,0xff691d);
   bar(marshal,d,2.65,.53,.11,.42,white);
   bar(marshal,d,3.07,.27,.31,.26,0x362824);
   bar(marshal,d,3.22,.31,.19,.32,white);
  }
 }
 // Banks of ducted jet fans with black throats and stainless rims.
 const duct=new T.CylinderGeometry(1,1,1,18).rotateZ(Math.PI/2);
 for(let s=10360;s<10729;s+=86){
  const p=gp.section(s);
  for(const side of [-1,1]){
   const d=side*5.15;
   bar(p,d,8.27,2.88,1.41,.12,steel);
   for(const [x,l,r,color] of [[0,4.62,1.45,steel],[-2.28,.26,1.58,white],[-2.43,.09,1.33,0x121829],[-2.49,.11,.39,steel]]){
    const q=gp.section(s+x);
    instance(plain,duct,...pos(q,d,7.32),l,r/2,r/2,Math.atan2(-q.uz,q.ux),color);
   }
   bar(p,side*14.02,3.64,6.13,1.14,.21,navy);
   print(gp.section(s-3),gp.section(s+3),side*13.87,3.17,.97,7,true);
  }
 }
 // Overhead lane signals also read correctly from the cockpit.
 const arrows=new T.PlaneGeometry();
 const uv=arrows.attributes.uv;
 for(let i=0;i<uv.count;i++)uv.setY(i,.126+uv.getY(i)*.123);
 for(const s of [10328,10477,10639]){
  const p=gp.section(s);
  bar(p,0,6.87,.39,1.34,10.37,navy);
  for(const n of [-1,1])bar(p,n*4.6,7.91,.11,2.05,.13,steel);
  instance(lightbox,arrows,...pos(gp.section(s-.22),0,6.87),9.86,1.15,1,Math.atan2(-p.uz,p.ux)-Math.PI/2,white);
 }
 for(const {lit,xyz,idx,uv} of cells.values()){
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(idx);g.computeVertexNormals();
  const mesh=new T.Mesh(g,lit?lightbox:artwork);mesh.receiveShadow=!lit;
  mesh.name='Circuit graphics';root.add(mesh);groups.push(mesh);
 }
}
