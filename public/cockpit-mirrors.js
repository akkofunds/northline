import * as T from 'three';

// The P1 has a glass material. In the other two models the glass is part of
// the trim. Pick only triangles on its plane, in metres in the sprung frame.
const glass={
 bmw:{material:/Coloured/,face(x,y,z,n){
  if(x<.118&&y>1.094&&y<1.152)return Math.abs(z+.301)<.002&&Math.abs(n.z)>.998;
  return x>.806&&x<.975&&y>.89&&y<1.01&&Math.abs(z-.344*x+.721+.037*(y-.95))<.004&&n.z>.92&&n.z<.97;
 }},
 aventador:{material:/^PLASTIC$/,face(x,y,z,n,signedX){
  if(x<.111&&y>.929&&y<.997)return Math.abs(z+.505-.367*signedX-.22*(y-.96))<.005&&n.z>.89&&n.z<.95;
  return x>.90&&x<1.13&&y>.75&&y<.895&&Math.abs(z-.37*x+1.024)<.005&&n.z>.91&&n.z<.97;
 }},
 p1:{material:/^Mirror$/,face:()=>true}
};

// Copy the original contours, including the curved corners and asymmetric
// bevels. Never change the source buffers shared with the traffic fleet.
export function mirrorFaces(ride){
 const {material,face}=glass[ride.id],panes=[[],[],[]];
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),normal=new T.Vector3(),v=new T.Vector3(),centre=new T.Vector3();
 ride.parts.updateWorldMatrix(true,true);
 const inverse=ride.parts.matrixWorld.clone().invert(),matrix=new T.Matrix4();
 ride.parts.traverse(mesh=>{
  if(!mesh.isMesh||!material.test(mesh.material.name))return;
  matrix.multiplyMatrices(inverse,mesh.matrixWorld);
  const {index,attributes:{position}}=mesh.geometry;
  const read=(out,i)=>out.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(matrix);
  for(let i=0;i<(index||position).count;i+=3){
   read(a,i);
   if(a.y<.70||a.z< -1||a.z>0)continue;
   read(b,i+1);read(c,i+2);
   centre.copy(a).add(b).add(c).multiplyScalar(1/3);
   normal.subVectors(b,a).cross(v.subVectors(c,a)).normalize();
   const {x,y,z}=centre;
   if(!face(Math.abs(x),y,z,normal,x))continue;
   const pane=panes[Math.abs(x)<.35?1:x<0?0:2];
   for(const p of [a,b,c])pane.push(p.x,p.y,p.z+.0008);
  }
 });
 const positions=[],uv=[];
 for(const [i,pane] of panes.entries()){
  if(!pane.length)continue;
  const bounds=new T.Box3().setFromArray(pane),size=bounds.getSize(v);
  bounds.getCenter(centre);
  const side=i-1;
  // One reversed rear panorama. Each wing looks outward, with some
  // overlap so a car moves from the centre to the door without vanishing.
  const scale=side?.32:.445,aspect=side?1.88:3.76;
  for(let j=0;j<pane.length;j+=3){
   const x=(pane[j]-centre.x)/size.x,y=(pane[j+1]-centre.y)/size.y;
   positions.push(pane[j],pane[j+1],pane[j+2]);
   uv.push(.5-side*.31-scale*x,.552+scale*4/aspect*y);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 return g;
}

export class CockpitMirrors{
 constructor(hdr=true){
  this.camera=new T.PerspectiveCamera(37,4,.17,14000);
  this.frustum=new T.Frustum();
  this.matrix=new T.Matrix4();
  this.target=new T.WebGLRenderTarget(768,192,{type:hdr?T.HalfFloatType:T.UnsignedByteType});
  this.material=new T.MeshBasicMaterial({map:this.target.texture,side:T.DoubleSide,fog:false,color:0xe0f0f6});
  this.elapsed=0;
 }
 fit(ride){
  const panel=new T.Mesh(mirrorFaces(ride),this.material);
  panel.name='Rear and door mirrors';panel.visible=false;
  ride.parts.add(panel);ride.mirrors=panel;
 }
 prepare(ride,active,lean,dt){
  const panel=active?ride.mirrors:null;
  const changed=this.panel!==panel;
  if(changed&&this.panel)this.panel.visible=false;
  this.panel=panel;this.due=false;
  if(!panel)return null;
  const cam=this.camera,width=lean?512:1024;
  this.elapsed+=dt;
  this.due=changed||!panel.visible||this.target.width!==width||this.elapsed>=1/(lean?20:40)-.001;
  if(!this.due)return null;
  this.elapsed=changed?0:Math.max(0,Math.min(.01,this.elapsed-1/(lean?20:40)));
  this.target.setSize(width,width/4);
  const body=ride.parts;
  body.updateWorldMatrix(true,false);
  cam.position.set(0,ride.eye[1]+.09,1.24).applyMatrix4(body.matrixWorld);
  body.getWorldQuaternion(cam.quaternion);
  cam.rotateY(Math.PI);cam.rotateX(-.061);
  cam.updateMatrixWorld(true);
  this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
  return this.frustum;
 }
 // The rear render target uses linear output even on presets that draw
 // directly to the screen. Compile that variant for scenery outside the
 // starting view, too. Restore the target before waiting on the GPU.
 warm(renderer,scene){
  const previous=renderer.getRenderTarget();
  try{
   renderer.setRenderTarget(this.target);
   return renderer.compileAsync(scene,this.camera);
  }finally{
   renderer.setRenderTarget(previous);
  }
 }
 render(renderer,scene,ride){
  if(!this.due)return;
  const target=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
  const {parts,hubs}=ride,bodyVisible=parts.visible,wheelsVisible=hubs.visible;
  try{
   // Leave the spotlights in the light list. Removing the whole
   // player would force new light-count variants of world shaders.
   parts.visible=hubs.visible=false;
   renderer.shadowMap.autoUpdate=false;
   renderer.setRenderTarget(this.target);
   renderer.render(scene,this.camera);
   this.panel.visible=true;
  }finally{
   renderer.setRenderTarget(target);
   renderer.shadowMap.autoUpdate=shadows;
   parts.visible=bodyVisible;hubs.visible=wheelsVisible;
  }
 }
}
