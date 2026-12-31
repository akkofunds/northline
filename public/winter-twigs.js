import * as T from './assets/three.module.js';

// In the forest bake every limb has a longitudinal UV seam. Its last
// segment gives us the tip and growth direction even after mesh packing.
// Add slender terminal shoots only to trees that have lost their leaves.
export function winterTwigs(wood,seed){
 const {position,uv}=wood.attributes,index=wood.index.array;
 const parent=new Int32Array(position.count).fill(-1);
 const next=new Uint8Array(position.count);
 for(let i=0;i<index.length;i+=3)for(let k=0;k<3;k++){
  let a=index[i+k],b=index[i+(k+1)%3];
  if(uv.getX(a)>.0001||uv.getX(b)>.0001)continue;
  if(uv.getY(a)<uv.getY(b))[a,b]=[b,a];
  parent[b]=a;next[a]=1;
 }
 const vertices=[],widths=[],right=new T.Vector3(),up=new T.Vector3(0,1,0);
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 function fork(start,d,length,w,depth){
  const angle=rand()*6.283185;
  const axis=new T.Vector3(Math.sin(angle),rand()-.15,Math.cos(angle));
  const end=start.clone().addScaledVector(d,length);
  right.crossVectors(d,axis).setLength(w);
  // Cross two tapered fins to retain the silhouette from either side.
  for(let i=0;i<2;i++){
   const a=start.clone().addScaledVector(right,-1),b=start.clone().add(right);
   vertices.push(...a.toArray(),...b.toArray(),...end.toArray());
   widths.push(w,w,w*.19);
   right.crossVectors(right,d);
  }
  if(depth===0)return;
  fork(end,d.clone().addScaledVector(axis,.42).normalize(),length*.71,w*.73,depth-1);
  fork(start.clone().lerp(end,.69),d.clone().addScaledVector(axis,-.83).addScaledVector(up,.55).normalize(),length*.83,w*.68,depth-1);
 }
 for(let i=0;i<parent.length;i++){
  if(parent[i]<0||next[i]||position.getY(i)<.17)continue;
  const start=new T.Vector3().fromBufferAttribute(position,i);
  const d=start.clone().sub(new T.Vector3().fromBufferAttribute(position,parent[i])).normalize();
  fork(start,d.addScaledVector(up,.28).normalize(),.043+.051*rand(),.002,3);
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
 g.setAttribute('twigWidth',new T.Float32BufferAttribute(widths,1));
 g.computeBoundingSphere();
 return g;
}
