import * as T from 'three';
import {GRAND} from './track.js';
import {uphill,inside,VILLAGES,BORES,CROSSINGS,sectorAt} from './grand-loop.js';
import {bank,point} from './alpine-terrain.js';
import {forest} from './gp-forest.js';

// Draw a single needle atlas at load time. Tiered, drooping boughs
// break up the outline even on the distant crossed spruce crowns.
function spruce(random){
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=1024;
 const ctx=canvas.getContext('2d');
 function twig(x,y,u,v,w,c){
  ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
 }
 twig(256,1024,256,422,11,'#544137');
 twig(256,435,256,16,5,'#453d31');
 const shades=['#24342e','#253b34','#334b36','#385442','#456343','#537149','#618053'];
 for(let i=0;i<201;i++){
  const t=random(),y=16+t*822,dir=random()<.5?1:-1;
  const w=(5+224*t**.84)*(.34+random()*.66),h=w*(.27+random()*.6)-12;
  const light=Math.floor(random()*3);
  twig(256,y,256+w*dir,y+h,2+3*t,shades[light]);
  for(let k=0;k<34;k++){
   const f=k/34,x=256+dir*w*f,v=y+h*f;
   const dx=dir*(.2+random())*(6+18*t),dy=(-.2+random())*(.6+1-f)*(15+29*t);
   twig(x,v,x+dx,v+dy,3+4*t,shades[light+1]);
   for(let j=0;j<8;j++){
    const q=random(),sx=x+dx*q,sy=v+dy*q;
    twig(sx,sy,sx+dir*(4+12*random()),sy+(random()-.38)*(12+15*t),1.1+random()*2.3,shades[light+Math.floor(5*random())]);
   }
  }
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 map.anisotropy=4;
 const mat=new T.MeshLambertMaterial({map,alphaTest:.3,alphaToCoverage:true,side:T.DoubleSide});
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
    '#include <normal_fragment_begin>\nnormal *= faceDirection;');
 };
 const pos=[],uv=[],idx=[],normals=[];
 for(let i=0;i<3;i++){
  const a=i*Math.PI/3,x=.25*Math.sin(a),z=.25*Math.cos(a),j=pos.length/3;
  pos.push(-x,0,-z,x,0,z,x,1,z,-x,1,-z);
  uv.push(0,0,1,0,1,1,0,1);idx.push(j,j+1,j+2,j,j+2,j+3);
  normals.push(-x*3,.53,-z*3,x*3,.53,z*3,x,.96,z,-x,.96,-z);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setIndex(idx);
 return {mat,g};
}

export async function woodlands(root,hills){
 let seed=3003;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const {g,mat}=spruce(random);
 const cells=new Map(),key=(x,z)=>Math.floor(x/260)*2048+Math.floor(z/260);
 function tree(x,y,z,h){
  const k=key(x,z);
  if(!cells.has(k))cells.set(k,[]);
  const w=h*(.58+random()*.6);
  cells.get(k).push({x,z,y,h,w,rotation:random()*Math.PI,tint:.64+random()*.92});
 }
 for(const mesh of hills){
  const v=mesh.geometry.attributes.position.array;
  // Use barycentric coordinates on the drawn triangles to avoid
  // regular planting rows. Leave clearance for the entire road corridor.
  const index=mesh.geometry.index.array,dist=mesh.userData.clearance;
  for(let i=0;i<index.length;i+=3){
   const a=index[i],b=index[i+1],c=index[i+2];
   if(dist[a]<118||dist[a]>1450||random()<.3)continue;
   const u=random(),w=(1-u)*random(),t=1-u-w;
   const y=u*v[a*3+1]+w*v[b*3+1]+t*v[c*3+1];
   if(y<35||y>620)continue;
   const x=u*v[a*3]+w*v[b*3]+t*v[c*3],z=u*v[a*3+2]+w*v[b*3+2]+t*v[c*3+2];
   if(Math.sin(.006*x+Math.cos(.008*z)*2)+Math.sin(.013*z-.002*x)<-.38)continue;
   tree(x,y-2,z,14+random()*13);
  }
  delete mesh.userData.clearance;
 }
 const shrubs=await forest(root,plant=>{
  for(let s=0;s<GRAND.length;s+=3+random()*2.5){
   if(inside(s,BORES)>0||inside(s,CROSSINGS)>-130)continue;
   const p=point(s),style=sectorAt(s).style;
   if(p.y>694)continue;
   for(const n of [-1,1]){
    const high=uphill(s)*n>0;
    if(!high&&style==='lake'&&Math.sin(.023*s)>.04)continue;
    if(high&&VILLAGES.some(c=>s>=c-27&&s<c+249))continue;
    const cluster=Math.sin(s*.015)+.5*Math.sin(s*.032+n);
    if((style==='pasture'||style==='village')&&cluster<.35)continue;
    const density=style==='woods'?1:.53+cluster*.35;
    if(random()<density){
     for(let j=0;j<4;j++){
      if(!high&&j>=2)continue;
      const d=14+10*j+random()*8,y=bank(s,p,n,d);
      if(y<26)continue;
      tree(p.x+n*d*Math.cos(p.h),y-1.15,p.z+n*d*Math.sin(p.h),9+random()*14);
     }
    }
    if(high&&random()<.84){
     const d=10.5+random()*3;
     plant({x:p.x,z:p.z,y:bank(s,p,n,d),ux:Math.sin(p.h),uz:-Math.cos(p.h)},n*d,
      1.45+random()*2.35,'bush',false);
    }
   }
  }
 });
 const m=new T.Matrix4(),scale=new T.Vector3(),tint=new T.Color(),sets=[];
 for(const trees of cells.values()){
  const mesh=new T.InstancedMesh(g,mat,trees.length);
  mesh.name='Norway spruce';
  trees.forEach((t,i)=>{
   m.makeRotationY(t.rotation).scale(scale.set(t.w,t.h,t.w)).setPosition(t.x,t.y,t.z);
   mesh.setMatrixAt(i,m);mesh.setColorAt(i,tint.setScalar(t.tint));
  });
  mesh.computeBoundingSphere();sets.push(mesh);root.add(mesh);
 }
 return (camera,lean)=>{
  shrubs(camera,lean);
  for(const mesh of sets){
   const b=mesh.boundingSphere;
   const dist=camera.position.distanceToSquared(b.center);
   mesh.visible=dist<((lean?680:1440)+b.radius)**2;
   mesh.castShadow=!lean&&dist<(b.radius+85)**2;
  }
 };
}
