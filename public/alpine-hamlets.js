import * as T from 'three';
import {point,bank} from './alpine-terrain.js';
import {VILLAGES,uphill} from './grand-loop.js';

// One atlas across the valley. Baked shadows under the shutters, eaves and
// window reveals carry detail into the distance and onto the lighter presets.
function textures(){
 const c=document.createElement('canvas');c.width=c.height=2048;
 const g=c.getContext('2d');
 let seed=713;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function fill(color,...rect){g.fillStyle=color;g.fillRect(...rect);}
 function wash(y,h){
  const fade=g.createLinearGradient(0,y,0,y+h);
  fade.addColorStop(0,'#180d0add');fade.addColorStop(1,'#311b1200');fill(fade,0,y,512,h);
 }
 for(let i=0;i<16;i++){
  g.save();g.translate(i%4*512,Math.floor(i/4)*512);g.beginPath();g.rect(0,0,512,512);g.clip();
  const stain=['#754332','#ab6b42','#4c332a','#ded5be'][i%4];
  const shutter=['#31564c','#703428','#92714b','#5e746c'][i%4];
  if(i<12){
   fill(i<4?'#e9dfc6':stain,0,0,512,512);
   if(i>=4&&i%4!==3){
    for(let y=0;y<512;y+=18){
     fill('#331c19a0',0,y,512,2);fill('#e1ad7840',0,y+2,512,1);
     if(rand()<.48)fill('#28211d22',0,y,512,18);
    }
    for(let j=0;j<2300;j++)fill(j%2?'#fff5b912':'#240d0c26',rand()*512,rand()*512,12+rand()*85,rand()*1.4);
   }
   const n=i<8?4:2;
   for(let j=0;j<n;j++){
    const x=256+(j-(n-1)/2)*124,y=i<8?86:336,w=48,h=113;
    fill('#21130c47',x-51,y+8,109,h+21);
    fill('#4b3027',x-30,y-7,60,h+14);
    const window=g.createLinearGradient(0,y,0,y+h);
    window.addColorStop(0,'#14212b');window.addColorStop(.51,'#718094');window.addColorStop(.54,'#304753');window.addColorStop(1,'#161e23');
    fill(window,x-w/2,y,w,h);fill('#edddbf',x-1.5,y,3,h);fill('#edddbf',x-25,y+36,50,3);
    for(const a of [x-53,x+30]){
     fill(shutter,a,y-5,23,h+10);
     for(let y1=y+2;y1<y+h;y1+=6)fill('#0c0e1199',a+3,y1,17,2);
    }
    fill('#3a2624',x-34,y+h+6,68,9);fill('#b59070',x-34,y+h+6,68,3);
   }
   if(i<8){
    fill('#2b1b19',0,249,512,15);wash(264,56);
    for(let j=0;j<4;j++){
     const x=41+j*124;
     fill('#25191980',x-6,311,67,177);fill('#5b3928',x,311,55,179);
     fill(j%3?'#203039':'#85725d',x+4,317,47,114);
     for(const h of [334,370,406])fill('#dcb995',x+4,h,47,3);
     fill('#dcb995',x+25,315,3,115);
    }
    fill('#5b5048',0,484,512,28);wash(0,88);
   }
  }else if(i===12||i===13){
   const roof=i===12;
   fill('#382e2a',0,0,512,512);
   const h=roof?16:32,w=roof?24:63;
   for(let j=0;j<512/h;j++)for(let k=-1;k<512/w;k++){
    const x=(k+(j%2)*.5)*w,y=j*h,v=Math.floor((roof?58:122)+rand()*(roof?24:48));
    fill('rgb('+v+','+(v+(roof?2:-5))+','+(v+(roof?6:-12))+')',x,y,w-1,h-2);
    fill('#f5e5cf33',x,y,w,2);
   }
  }else if(i===14){
   fill('#e7dec7',0,0,512,512);
   for(const [radius,color] of [[232,'#463527'],[214,'#dfb767'],[204,'#172331']]){
    g.fillStyle=color;g.beginPath();g.arc(256,256,radius,0,Math.PI*2);g.fill();
   }
   g.translate(256,256);
   for(let j=0;j<12;j++){fill('#ffe4a3',-7,-184,14,43);g.rotate(Math.PI/6);}
   g.rotate(1);fill('#fff3ce',-8,-169,16,198);g.rotate(-2);fill('#fff3ce',-11,-121,22,140);
  }else{
   fill('#b62217',0,0,512,512);fill('#fff9ed',210,83,92,346);fill('#fff9ed',83,210,346,92);
   for(let j=0;j<512;j++)fill('rgba(38,11,4,'+(.17+.15*Math.sin(j*.031))+')',j,0,1,512);
  }
  g.restore();
 }
 const map=new T.CanvasTexture(c);map.anisotropy=4;map.colorSpace=T.SRGBColorSpace;
 return new T.MeshLambertMaterial({map,side:T.DoubleSide});
}

export function hamlets(root,parts,batch,meshes){
 const stone=0x8e7969,oak=0x4c2e23,slate=0x39383a;
 const material=textures();
 for(const [id,centre] of VILLAGES.entries()){
  const vertices=[],indices=[],uv=[];
  const n=Math.sign(uphill(centre));
  function panel(tile,a,b,c,d,triangle=false){
   const k=vertices.length/3,u=(tile%4)*.25,v=1-Math.floor(tile/4)*.25;
   vertices.push(...a,...b,...c);indices.push(k,k+1,k+2);
   uv.push(u+.001,v-.249,u+.249,v-.249,u+(triangle?.125:.001),v-.001);
   if(!triangle){vertices.push(...d);indices.push(k+2,k+1,k+3);uv.push(u+.249,v-.001);}
  }
  function build(s,d,style,scale,tower,angle){
   const p=point(s),yaw=-p.h+(n<0?Math.PI:0);
   const rot=new T.Matrix4().makeRotationY(yaw+angle);
   const origin=new T.Vector3(p.x+Math.cos(p.h)*d*n,bank(s,p,n,d)-.3,p.z+Math.sin(p.h)*d*n);
   const pt=(x,y,z)=>new T.Vector3(x,y,z).multiplyScalar(scale).applyMatrix4(rot).add(origin);
   function box(x,y,z,w,h,b,color,tilt=0,lit=false){
    const m=rot.clone();
    if(tilt)m.multiply(new T.Matrix4().makeRotationX(tilt));
    m.scale(new T.Vector3(w*scale,h*scale,b*scale)).setPosition(pt(x,y,z));
    parts[+lit].push({m,c:color});
   }
   const floors=style%2?2:1,H=6*floors,peak=H+4.1;
   box(0,-7,0,9.95,14,12.95,stone);
   for(const a of [-1,1]){
    panel(13,pt(5*a,-5,-6.5),pt(5*a,-5,6.5),pt(5*a,0,-6.5),pt(5*a,0,6.5));
    panel(13,pt(-5,-5,6.5*a),pt(5,-5,6.5*a),pt(-5,0,6.5*a),pt(5,0,6.5*a));
   }
   for(const a of [-1,1]){
    for(let j=0;j<floors;j++){
     const y=j*6,tile=style%4+(j||floors===1?4:0);
     for(const [x,z,b,r] of [[5*a,-6.5,5*a,6.5],[-5,6.5*a,5,6.5*a]]){
      panel(tile,pt(x,y,z),pt(b,y,r),pt(x,y+6,z),pt(b,y+6,r));
     }
     if(j||floors===1){
      box(-5.85,y+.45,0,1.87,.28,13.4,oak);
      box(-6.72,y+1.54,0,.16,.16,13.4,oak);
      for(let k=-20;k<=20;k++)box(-6.68,y+.97,k*.322,.13,1,.172,oak);
      for(const k of [-4.7,-1.55,1.55,4.7]){
       box(-6.86,y+1.38,k,.41,.32,2.23,0x5b3024);
       box(-6.93,y+1.59,k,.48,.19,2.25,0x375028);
       for(let r=-2;r<=2;r++)box(-7.03,y+1.69+.06*Math.cos(r*5+k),k+r*.42,.41,.22,.33,r%2?0xe53525:0xb11540);
       box(-5.03,y+4.38,k,.055,1.24,1.19,0xffca7a,0,true);
      }
     }
    }
    panel(8+style%4,pt(5*a,H,-6.5),pt(5*a,H,6.5),pt(5*a,peak,0),null,true);
    box(0,H+1.63,3.95*a,13.48,.28,9.39,oak,a*.563);
    panel(12,pt(-6.76,H-.7,7.9*a),pt(6.76,H-.7,7.9*a),pt(-6.76,peak+.24,0),pt(6.76,peak+.24,0));
    box(0,H-.69,7.91*a,13.5,.26,.24,slate);
    box(-5.09,H*.5,6.45*a,.25,H,.29,oak);
   }
   box(0,peak+.21,0,13.7,.22,.28,slate);
   box(2,peak-1.44,2.56,1.1,4,1,0xb3a296);
   box(2,peak+.6,2.56,1.37,.29,1.28,slate);
   if(tower){
    const top=19.8;
    box(.6,6,8.95,5.25,27.4,5.25,0xe4d9bd);
    for(const y of [12.7,17.6,19.64])box(.6,y,8.95,5.64,.39,5.64,oak);
    for(let k=0;k<4;k++){
     const corner=(a,y,w)=>pt(.6+w*(Math.sin(a)+Math.cos(a)),y,8.95+w*(Math.cos(a)-Math.sin(a)));
     const a=k*Math.PI/2,b=a+Math.PI/2;
     panel(14,corner(a,13,2.64),corner(b,13,2.64),corner(a,17.4,2.64),corner(b,17.4,2.64));
     panel(12,corner(a,top,3.44),corner(b,top,3.44),pt(.6,32,8.95),null,true);
    }
    box(.6,32.55,8.95,.14,2.51,.14,oak);box(.6,33.05,8.95,.15,.16,1.4,oak);
   }
   if(tower||style===2){
    box(-8.19,3.89,-3,.1,9.8,.1,slate);
    for(let k=0;k<8;k++){
     const flag=(i,y)=>pt(-8.19-i*.35,y-.12*i/8,-3+.17*Math.sin(i*1.8));
     panel(15,flag(k,5.87),flag(k+1,5.87),flag(k,8.62),flag(k+1,8.62));
     const l=uv.length;
     for(let j=0;j<4;j++)uv[l-8+j*2]=.751+.248*(k+j%2)/8;
    }
   }
  }
  for(let i=0;i<10;i++){
   const seed=id*13+i*5,s=centre+i*24+3*Math.sin(seed);
   build(s,22.8+6.7*(1+Math.sin(seed*2.7)),seed%4,.77+.22*Math.sin(seed*1.7),i===2+id%5,.14*Math.sin(seed));
   if(i%2===0)build(s+9,45+1.3*Math.cos(seed),seed%4,.72,false,-.27);
  }
  // A continuous stone retaining wall stepping up with the terrace.
  for(let j=-3;j<40;j++){
   function end(s,h){
    const p=point(s);return new T.Vector3(p.x+n*14.8*Math.cos(p.h),p.y+h,p.z+n*14.8*Math.sin(p.h));
   }
   const a=centre+j*6,b=a+6;
   panel(13,end(a,-.86),end(b,-.86),end(a,1.96),end(b,1.96));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
  const mesh=new T.Mesh(g,material);mesh.name='Alpine facades';mesh.castShadow=mesh.receiveShadow=true;
  mesh.layers.enable(1);root.add(mesh);meshes.push(mesh);
  batch('Village');
 }
}
