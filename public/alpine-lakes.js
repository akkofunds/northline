import * as T from 'three';
import {waterLevel,uphill,VILLAGES} from './grand-loop.js';
import {point} from './alpine-terrain.js';

// Set hulls at lake elevation, independent of the grade or banking above.
// The camber runs from the head down to the boom, picking up the sun as
// the driver's line of sight changes across the water.
export function lakes(root){
 const material=new T.MeshStandardMaterial({roughness:.69,side:T.DoubleSide,vertexColors:true});
 for(const [s,side] of [[781,1],[3710,-1],[3990,1],[22560,1],[23077,-1],[23225,1]]){
  const verts=[],colors=[],indices=[],color=new T.Color();
  const surface=waterLevel(s);
  function quad(a,b,c,d,tint){
   const j=verts.length/3;
   verts.push(...a,...b,...c,...d);
   indices.push(j,j+1,j+2,j+2,j+1,j+3);
   color.set(tint);
   for(let k=0;k<4;k++)colors.push(color.r,color.g,color.b);
  }
  const count=s===781?6:4;
  for(let i=0;i<count;i++){
   const p=point(s+(i-2)*49),d=side*(76+(i*43+s)%89);
   const x=p.x+Math.cos(p.h)*d,z=p.z+Math.sin(p.h)*d;
   const yaw=-p.h+.73*Math.sin(i*11+s),c=Math.cos(yaw),u=Math.sin(yaw);
   const scale=.82+.22*Math.sin(s+i*1.73);
   const v=(a,b,r)=>[x+scale*(c*a+u*r),surface+b*scale,z+scale*(c*r-u*a)];
   const stripe=[0xe55a22,0x09345e,0x09777a,0xffc743][(s+i)%4];
   for(const n of [-1,1]){
    for(let j=0;j<6;j++){
     const hull=(k,y)=>v(k*2.5-7.5,y,(1.96+y*.36)*n*(1-Math.pow(Math.abs((k-3)/3),2.26)));
     quad(hull(j,-.44),hull(j+1,-.44),hull(j,1.03),hull(j+1,1.03),stripe);
     quad(hull(j,1.03),hull(j+1,1.03),hull(j,1.4),hull(j+1,1.4),0xfffce8);
     quad(hull(j,1.4),hull(j+1,1.4),v(j*2.5-7.5,1.4,0),v(j*2.5-5,1.4,0),0xb7b1a2);
    }
   }
   quad(v(-.12,1.2,0),v(.12,1.2,0),v(-.12,21,0),v(.12,21,0),0x45484b);
   for(const n of [-1,1])for(let r=0;r<9;r++)for(let j=0;j<4;j++){
    const sail=(row,col)=>{
     const h=row/9,t=col/4;
     return v(n*(.26+t*(n<0?7.4:6.8)*(1-.98*h)),2.61+h*(n<0?17.92:14.7)+t*.38,1.62*(1-h)*Math.sin(t*Math.PI));
    };
    quad(sail(r,j),sail(r,j+1),sail(r+1,j),sail(r+1,j+1),n<0&&(r===6||r===1)?stripe:r%2?0xe6e3da:0xfffdf4);
   }
  }
  const g=new T.BufferGeometry();g.setIndex(indices);
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);mesh.name='Lake regatta';root.add(mesh);
 }
}

const villages=['Lac d’Azur','Les Pins','Talblick','Alpenwiesen','Sonnenalp','Bergdorf','Sattel','Bellevue','Montclair'];
export function villageSigns(root,at,beam,batch){
 for(const [i,s] of VILLAGES.entries()){
  const c=document.createElement('canvas');c.width=512;c.height=156;
  const g=c.getContext('2d');
  g.fillStyle='#f6f7ef';g.fillRect(0,0,512,156);
  g.fillStyle='#154984';g.fillRect(6,6,500,144);
  g.textBaseline='middle';g.textAlign='center';g.fillStyle='#ffffff';g.font='bold 80px Arial';g.fillText(villages[i],256,81,438);
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  const sign=new T.Mesh(new T.PlaneGeometry(4.2,1.28),new T.MeshLambertMaterial({map}));
  const side=Math.sign(uphill(s)),x=side*12;
  const m=s-46;
  sign.position.copy(at(m,x,2.42));sign.rotation.y=-point(m).h;
  for(const n of [-1,1])beam(at(m+.1,x+n*1.42,-2),at(m+.1,x+n*1.42,2.83),.084,.09,0x7d817e);
  sign.name=villages[i];root.add(sign);batch('Road sign');
 }
}
