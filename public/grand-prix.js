import * as T from 'three';
import {gp} from './course.js';
import {hill,gpBox} from './gp-path.js';

const ice=0xf4f7f9,red=0xeb3829,blue=0x1254ad,steel=0x687382,black=0x161d29;
function canvasMap(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'));
 const m=new T.CanvasTexture(c);m.colorSpace=T.SRGBColorSpace;m.wrapS=m.wrapT=T.RepeatWrapping;m.anisotropy=4;return m;
}
const tint=new T.Color();
const pos=(p,r,y)=>[p.x-r*p.uz,p.y+r*p.bank+y,p.z+r*p.ux];
export function buildGP(scene){
 let state=11653;
 const random=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
 const root=new T.Group();root.name='Kaze Grand Prix';scene.add(root);
 const cube=new T.BoxGeometry(),pine=new T.ConeGeometry(.5,1,7);
 const crown=new T.IcosahedronGeometry(.51,0);
 const plain=new T.MeshLambertMaterial(),glow=new T.MeshBasicMaterial();
 const batches=new Map(),groups=[],M=new T.Matrix4();
 // Spatial batches keep the far end of the lap off the GPU on low presets.
 function instance(mat,geo,x,y,z,l,h,w,angle,color){
  const key=mat.id+'/'+geo.id+'/'+Math.floor(x/300)+'/'+Math.floor(z/300);
  if(!batches.has(key))batches.set(key,{mat,geo,items:[]});
  const matrix=M.makeRotationY(angle).scale(new T.Vector3(l,h,w)).setPosition(x,y,z).clone();
  batches.get(key).items.push({matrix,color});
 }
 function bar(p,r,y,l,h,w,color,mat=plain,turn=0){
  instance(mat,cube,...pos(p,r,y),l,h,w,Math.atan2(-p.uz,p.ux)+turn,color);
 }
 const signCache=new Map();
 function sign(copy,bg='#092958',fg='#ffffff'){
  const key=copy+bg+fg;
  if(!signCache.has(key)){
   const short=copy.length<=3,W=short?192:1024;
   const map=canvasMap(W,192,c=>{
    c.fillStyle=bg;c.fillRect(0,0,W,192);
    if(!short){
     c.fillStyle='#ff543a';
     for(let n=0;n<3;n++){c.beginPath();const x=n*29+33;c.moveTo(x,140);c.lineTo(x+31,52);c.lineTo(x+51,52);c.lineTo(x+20,140);c.fill();}
    }
    c.fillStyle=fg;c.font='italic 900 '+(short?117:110)+'px Arial';c.textAlign='center';c.textBaseline='middle';
    c.fillText(copy,short?96:571,104,W-(short?24:195));
   });
   signCache.set(key,new T.MeshBasicMaterial({map}));
  }
  return signCache.get(key);
 }
 function face(p,r,h,w,height,material,turn=-Math.PI/2){
  const plane=new T.Mesh(panel,material);plane.position.set(...pos(p,r,h));plane.rotation.y=Math.atan2(-p.uz,p.ux)+turn;
  plane.scale.set(w,height,1);root.add(plane);
 }
 const panel=new T.PlaneGeometry();
 const roadMap=canvasMap(512,512,c=>{
  const pixels=c.createImageData(512,512);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
   const i=(y*512+x)*4;
   const v=83+random()*25-17*Math.pow(Math.cos(x*Math.PI/128),8)+4*Math.sin(x*.14);
   pixels.data.set([v,v+1,v+4,255],i);
  }
  c.putImageData(pixels,0,0);
  for(let i=0;i<360;i++){
   c.fillStyle='rgba(10,14,26,.06)';c.fillRect(random()*512,random()*512,.5+random()*2,random()*130);
  }
  c.fillStyle='rgba(14,16,22,.6)';c.fillRect(0,511,512,1);
 });
 const asphalt=new T.MeshStandardMaterial({map:roadMap,side:T.DoubleSide,roughness:.77});
 const stripes=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const fence=new T.MeshBasicMaterial({side:T.DoubleSide,alphaTest:.4,map:canvasMap(128,128,c=>{
  c.strokeStyle='#56606c';c.lineWidth=1.5;c.beginPath();
  for(let n=-128;n<256;n+=16){c.moveTo(n,0);c.lineTo(n+128,128);c.moveTo(n,0);c.lineTo(n-128,128);}c.stroke();
 })});
 const ribbons=new Map();
 function strip(mat,a,b,c,d,col=ice,u=1,v=1,start=0,left=0){
  if(!ribbons.has(mat))ribbons.set(mat,{verts:[],indices:[],uv:[],colors:[]});
  const {verts,indices,uv,colors}=ribbons.get(mat),i=verts.length/3;
  verts.push(...a,...b,...c,...d);indices.push(i,i+1,i+2,i+1,i+3,i+2);
  uv.push(left,start,u,start,left,start+v,u,start+v);
  tint.set(col);for(let k=0;k<4;k++)colors.push(tint.r,tint.g,tint.b);
 }
 function flush(){
  for(const [mat,{verts,indices,uv,colors}] of ribbons){
   const g=new T.BufferGeometry();
   for(const [key,arr,item] of [['position',verts,3],['uv',uv,2],['color',colors,3]])g.setAttribute(key,new T.Float32BufferAttribute(arr,item));
   g.setIndex(indices);g.computeVertexNormals();
   const mesh=new T.Mesh(g,mat);mesh.receiveShadow=true;root.add(mesh);groups.push(mesh);
  }
  ribbons.clear();
 }
 const count=Math.ceil(gp.length/3),step=gp.length/count;
 const section=i=>gp.section(i*step);
 let a=section(0);
 for(let i=0;i<count;i++){
  const b=section(i+1),s=step*i,straight=s<445||s>gp.length-260;
  const road=(x,y,X,Y,col,mat=stripes,u=1,v=1,t=0)=>strip(mat,pos(a,x,y),pos(a,X,Y),pos(b,x,y),pos(b,X,Y),col,u,v,t);
  // Shorter diagonals keep the asphalt beneath the tyres where the
  // bank twists on an incline. Retain one continuous texture across it.
  for(let j=0;j<4;j++){
   const l=(j-2)*4.4,r=(j-1)*4.4;
   strip(asphalt,pos(a,l,0),pos(a,r,0),pos(b,l,0),pos(b,r,0),ice,(j+1)/4,step/16,s/16,j/4);
  }
  for(const n of [-1,1]){
   road(n*8.37,.018,n*8.58,.018,ice);
   road(n*8.8,.002,n*9.93,.05,(i>>1)%2?red:ice);
   road(n*9.93,.031,n*11.4,.03,0x088f87);
   road(n*11.4,.03,n*14.2,.025,straight?0x737982:0x626971);
   road(n*14.2,.024,n*20,0,straight?0x646a74:(i%8<4?0x77934c:0x708949));
   road(n*20,0,n*43,-3.5,0x6d8945);
   const side=n*14.45;
   road(side,0,side,1.08,straight?0xc1c6cd:Math.floor(i/4)%3?0xe6e7e8:blue);
   road(side,1.08,side+n*.48,1.14,0xbac3cc);
   road(side+n*.26,1.1,side+n*.26,3.15,ice,fence,2,1);
   if(!(i%2))bar(a,side+n*.26,1.65,.11,3.35,.11,steel);
   if(i%26===0){
    bar(a,n*15.2,6,.16,12,.16,steel);
    bar(a,n*14,11.9,.34,.17,2.6,steel);bar(a,n*12.95,11.72,1.8,.24,.82,ice,glow);
   }
   if(!straight&&i%3!==1){
    const r=(31+random()*62)*n,x=a.x-r*a.uz,z=a.z+r*a.ux;
    if(gp.near(x,z)>19){
     const y=hill(x,z)-2.7,h=7+random()*14;
     instance(plain,cube,x,y+h*.25,z,.6,h*.51,.6,0,0x554539);
     const evergreen=random()<.55,shade=random()*.36+.72;
     for(let k=0;k<(evergreen?4:3);k++){
      const w=h*(evergreen?.49-k*.085:.55);
      const color=tint.set(evergreen?0x295c49:0x527338).multiplyScalar(shade+k*.113).getHex();
      if(evergreen)instance(plain,pine,x,y+h*(.39+k*.145),z,w,h*.49,w,random(),color);
      else instance(plain,crown,x+(k-1)*h*.178,y+h*(k===1?.84:.63),z+h*(random()-.5)*.25,w,h*.61,w,random(),color);
     }
    }
   }
  }
  a=b;if(i%100===99||i===count-1)flush();
 }
 const land=new T.PlaneGeometry(5800,5500,148,148);land.rotateX(-Math.PI/2);
 const heights=land.attributes.position,colors=[];
 for(let i=0;i<heights.count;i++){
  const x=heights.getX(i),z=heights.getZ(i)-450,d=Math.hypot(x,z+470);
  const far=Math.max(0,d-1200),h=hill(x,z)-3+far*(.13+.057*Math.sin(x*.005+z*.003)+.023*Math.cos(z*.012)+random()*.012);
  heights.setXYZ(i,x,h,z);tint.set(h>165?0x728da6:h>70?0x466778:far>0?0x395d49:0x708946).multiplyScalar(.86+random()*.14);colors.push(tint.r,tint.g,tint.b);
 }
 land.setAttribute('color',new T.Float32BufferAttribute(colors,3));land.computeVertexNormals();
 root.add(new T.Mesh(land,stripes));
 // The front of every grid box is shared with gridStart on the server.
 for(let i=0;i<20;i++){
  const [x,r]=gpBox(i),p=gp.section(x-5);
  bar(p,r,.022,.18,.022,3.3,ice);
  for(const n of [-1,1])bar(gp.section(x-5.72),r+n*1.58,.022,1.58,.022,.15,ice);
 }
 for(let i=0;i<40;i++)for(let j=0;j<3;j++)bar(gp.section((j-1)*.42),-8.19+i*.42,.021,.42,.026,.42,(i+j)%2?black:ice);
 const lights=[];
 function gantry(s,text,start=false){
  const p=gp.section(s);
  for(const n of [-1,1])bar(p,n*13.7,4,.78,8,.86,steel);
  bar(p,0,7.8,1,2.55,28.6,black);
  face(gp.section(s-.55),0,7.8,15.6,2.42,sign(text,'#101929'));
  if(start){
   bar(p,0,5.96,.65,1.43,5.66,black);
   for(const side of [-1,0,1]){
    const led=new T.Mesh(new T.SphereGeometry(.45,12,8),new T.MeshBasicMaterial());
    led.position.set(...pos(gp.section(s-.4),side*1.54,5.92));lights.push(led);root.add(led);
   }
  }
 }
 gantry(32,'KAZE   /   GP',true);gantry(1480,'NORTHLINE');gantry(3380,'RIDGE   /   02');gantry(5300,'KAZE   /   03');
 for(const s of [536,1140,1640,1930,2490,2960,3970,4410,4960,5620]){
  for(const d of [150,100,50]){
   const p=gp.section(s-d),side=gp.curvature(s+65)>0?-1:1;
   bar(p,side*12,1.1,.14,2.2,.14,steel);
   face(p,side*12,2.1,1.85,1.5,sign(String(d),'#f6f8fa','#142440'));
  }
 }
 // Pit building, glass suites and an occupied covered grandstand.
 for(let i=-16;i<32;i++){
  const p=gp.section(i*10);
  bar(p,-22,5.35,10,10.7,12,0xcad0d8);
  bar(p,-15.93,2.22,8.9,4.4,.22,0x293444);
  bar(p,-15.8,4.97,10,.8,.52,i%4?blue:red);
  bar(p,-15.92,7.4,9.65,3.3,.22,0x26425a);
  bar(p,-20,10.82,10,.68,15,0xe2e6e8);
  for(let n=0;n<4;n++)bar(gp.section(i*10+n*2.5-3.75),-15.75,7.4,.12,3.33,.2,steel);
  if(i%5===1)face(p,-15.36,7.5,13,2.1,sign('KAZE  MOTORSPORT'),0);
  bar(p,27,8.1,.3,16.2,.3,steel);
  bar(p,23.4,15.2,10,.39,18.7,ice);
  bar(p,14.12,15,10,.9,.33,i%4?blue:red);
  for(let j=0;j<11;j++){
   const y=j*.78+.95;
   bar(p,16.5+j*1.03,y/2,10,y,1.07,0x9399a1);
   bar(p,16.5+j*1.03,y+.25,10,.49,1,j%4===0?ice:blue);
   for(let k=0;k<11;k++)if(random()>.33){
    const q=gp.section(i*10+k*.89-4.45);
    bar(q,16.4+j*1.03,y+.72,.56,.74,.44,[red,black,ice,0xefa338,0x335fb9][Math.floor(random()*5)]);
    bar(q,16.39+j*1.03,y+1.24,.29,.31,.29,random()>.6?0x573b2d:0xc98765);
   }
  }
 }
 // Broad direction bands on the outside of slower corners.
 for(const s of [605,1260,1390,1810,2060,2630,3140,4160,4500,5060,5740,5970]){
  const side=gp.curvature(s)>0?-1:1;
  for(let k=-3;k<=3;k++){
   const p=gp.section(s+k*10);
   face(p,side*14.18,1.9,3.6,1.45,sign(side<0?'❯❯':'❮❮','#c6291a'),side<0?-.28:Math.PI+.28);
  }
 }
 // A wheel beyond the first turn provides a sight line from the pit exit.
 const wheel=new T.Group();wheel.position.set(797,59,-83);wheel.rotation.y=-1.14;root.add(wheel);
 const disc=new T.Group();wheel.add(disc);
 for(const radius of [47,50]){
  const ring=new T.Mesh(new T.TorusGeometry(radius,.54,5,80),new T.MeshBasicMaterial({color:ice}));disc.add(ring);
 }
 for(let i=0;i<24;i++){
  const t=i*Math.PI/12;
  const arm=new T.Mesh(cube,plain);arm.scale.set(.27,49,.32);arm.rotation.z=t;arm.position.set(-24.5*Math.sin(t),24.5*Math.cos(t),0);disc.add(arm);
  const car=new T.Mesh(cube,new T.MeshLambertMaterial({color:i%2?red:blue}));
  car.scale.set(4,3.5,4);car.position.set(-49*Math.sin(t),49*Math.cos(t),0);disc.add(car);
 }
 for(const n of [-1,1]){
  const leg=new T.Mesh(cube,plain);leg.scale.set(2,67,2);leg.position.set(n*13,-29,-3);leg.rotation.z=n*.42;wheel.add(leg);
 }
 for(const {mat,geo,items} of batches.values()){
  const mesh=new T.InstancedMesh(geo,mat,items.length);
  items.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tint.set(color));});
  mesh.computeBoundingSphere();root.add(mesh);groups.push(mesh);
 }
 batches.clear();
 for(const o of groups)if(!o.isInstancedMesh)o.geometry.computeBoundingSphere();
 let range=1300;
 return {course:gp,quality:q=>{range=q.lowCar?560:1350;},update(time,night,elapsed,camera){
  for(const mesh of groups){
   const b=mesh.isInstancedMesh?mesh.boundingSphere:mesh.geometry.boundingSphere;
   mesh.visible=camera.position.distanceToSquared(b.center)<(range+b.radius)**2;
  }
  lights.forEach((l,i)=>l.material.color.set(elapsed==null?0x200904:elapsed>=0?0x42ff69:elapsed>=i-3?0xff1d0c:0x200904));
 }};
}
