import * as T from 'three';
import {gpPath} from './gp-path.js';

// Distance field over the infield and the first wooded ridges. Rasterize
// every piece of the route before raising any land. The flat apron stays
// clear even between two close turns on different parts of the lap.
const pitch=16,cols=352,rows=256,stride=cols+1,west=-2816,north=-2880;
export function ridgeField(){
 const d=new Float32Array((rows+1)*stride).fill(Infinity);
 for(const [x,z] of gpPath)d[Math.round((z-north)/pitch)*stride+Math.round((x-west)/pitch)]=0;
 const diagonal=pitch*Math.SQRT2;
 for(let j=1;j<rows;j++)for(let i=1;i<cols;i++){
  const k=j*stride+i;
  d[k]=Math.min(d[k],pitch+Math.min(d[k-1],d[k-stride]),diagonal+Math.min(d[k-stride-1],d[k-stride+1]));
 }
 for(let j=rows-1;j>0;j--)for(let i=cols-1;i>0;i--){
  const k=j*stride+i;
  d[k]=Math.min(d[k],pitch+Math.min(d[k+1],d[k+stride]),diagonal+Math.min(d[k+stride-1],d[k+stride+1]));
 }
 const h=new Float32Array(d.length);
 for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
  const k=j*stride+i,x=west+i*pitch,z=north+j*pitch;
  const border=Math.min(i,j,cols-i,rows-j);
  const base=T.MathUtils.smoothstep(d[k],82,365)*T.MathUtils.smoothstep(border,0,16);
  const folds=62+21*Math.sin(.01*x+.014*z)+15*Math.cos(.032*z-.008*x)
   +8*Math.sin(.061*x+.007*z)+3*Math.sin(.28*x-.12*z);
  h[k]=-2.87+base*folds;
 }
 return {h,d,cols,rows,pitch,west,north};
}

// Tiles share border samples and use the distant crown atlas. No geometry
// generation, texture uploads or scattering occurs as the driver moves.
export function woodedRidges(root,grove,reserve){
 const {h,d}=ridgeField(),tiles=[];
 const surface=new T.MeshLambertMaterial({vertexColors:true});
 const matrix=new T.Matrix4(),size=new T.Vector3(),tint=new T.Color();
 let seed=54908;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const side=32;
 for(let row=0;row<rows;row+=side)for(let col=0;col<cols;col+=side){
  const v=[],colors=[],indices=[],trees=[];
  for(let z=0;z<=side;z++)for(let x=0;x<=side;x++){
   const k=(row+z)*stride+col+x,y=h[k],a=west+(col+x)*pitch,b=north+(row+z)*pitch;
   v.push(a,y,b);
   const cover=.52+.28*Math.sin(.023*a+.007*b)+.21*Math.cos(.046*b-.013*a);
   tint.setRGB(.049,.088,.053).multiplyScalar(.89+.48*random()+.31*(1-cover));
   colors.push(tint.r,tint.g,tint.b);
   if(!x||!z)continue;
   const n=z*(side+1)+x;
   indices.push(n-side-2,n-1,n,n-side-2,n,n-side-1);
   if(d[k]<95||y<-2.8)continue;
   for(let j=0;j<2;j++){
    if(random()>.36+.69*cover)continue;
    const u=random(),w=random(),height=11+random()*12;
    if(!reserve(a-pitch*u,b-pitch*w,height))continue;
    // Interpolate the triangle on the same side of the diagonal.
    const floor=y+(h[k-stride-1]-y)*Math.min(u,w)+(u>w?
     (u-w)*(h[k-1]-y):(w-u)*(h[k-stride]-y));
    trees.push(a-pitch*u,floor-1.5,b-pitch*w,height);
   }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);geo.computeVertexNormals();geo.computeBoundingSphere();
  const land=new T.Mesh(geo,surface);
  land.name='Kaze foothills';root.add(land);
  const crowns=new T.InstancedMesh(grove.geometry,grove.material,trees.length/4);
  crowns.name='Kaze ridge trees';crowns.userData.closeDetail=true;
  for(let k=0;k<trees.length;k+=4){
   const t=trees[k+3],width=t*(.96+random()*.51);
   matrix.makeRotationY(random()*Math.PI*2).scale(size.set(width,t,width)).setPosition(trees[k],trees[k+1],trees[k+2]);
   crowns.setMatrixAt(k/4,matrix);crowns.setColorAt(k/4,tint.setRGB(.86,.91,1.08).multiplyScalar(.53+random()*.42));
  }
  crowns.computeBoundingSphere();root.add(crowns);
  tiles.push({land,crowns,box:geo.boundingSphere});
 }
 return (eye,lean)=>{
  for(const tile of tiles){
   const distance=eye.distanceToSquared(tile.box.center);
   tile.land.visible=distance<(tile.box.radius+(lean?1050:2120))**2;
   tile.crowns.visible=distance<(tile.box.radius+(lean?515:1050))**2;
  }
 };
}
