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
 const positions=[],uv=[],bounds=[new T.Box3(),new T.Box3(),new T.Box3()];
 for(const [i,pane] of panes.entries()){
  if(!pane.length)continue;
  const box=bounds[i].setFromArray(pane),size=box.getSize(v);
  box.getCenter(centre);
  const side=i-1;
  // One reversed rear panorama. Each wing looks outward, with some
  // overlap so a car moves from the centre to the door without vanishing.
  const scale=side?.305:.367,aspect=side?1.88:3.76;
  for(let j=0;j<pane.length;j+=3){
   const x=(pane[j]-centre.x)/size.x,y=(pane[j+1]-centre.y)/size.y;
   positions.push(pane[j],pane[j+1],pane[j+2]);
   uv.push(.5-side*.299-scale*x,.557+scale*4/aspect*y);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.userData.panes=bounds;
 return g;
}

// Project only the eight corners of each pane's local bounds, once per
// displayed frame. The rear feed can refresh independently of head motion.
function screenRect(box,clip,v,out){
 out.set(2,2,-1,-1);
 if(box.isEmpty())return;
 const a=box.min,b=box.max;
 for(let i=0;i<8;i++){
  v.set(i&1?a.x:b.x,i&2?a.y:b.y,i&4?a.z:b.z,1).applyMatrix4(clip);
  if(v.w<=.001)continue;
  const x=.5+.5*v.x/v.w,y=.5+.5*v.y/v.w;
  out.x=Math.min(out.x,x);out.y=Math.min(out.y,y);
  out.z=Math.max(out.z,x);out.w=Math.max(out.w,y);
 }
}

export class CockpitMirrors{
 constructor(hdr=true){
  this.camera=new T.PerspectiveCamera(37,4,.17,14000);
  this.frustum=new T.Frustum();
  this.matrix=new T.Matrix4();this.corner=new T.Vector4();
  this.target=new T.WebGLRenderTarget(768,192,{type:hdr?T.HalfFloatType:T.UnsignedByteType});
  this.material=new T.MeshBasicMaterial({map:this.target.texture,side:T.DoubleSide,fog:false,color:0xf2f9ff});
  // Recover small details after the rear panorama is reduced to the
  // size of the glass. Limit the correction at high-contrast headlights.
  this.material.onBeforeCompile=s=>{
   s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
    vec2 px=max(1./vec2(textureSize(map,0)),fwidth(vMapUv));
    // Resolve the footprint of the display pixel. Supersampled mirrors
    // otherwise shimmer on narrow railings, distant trees and grilles.
    vec2 dx=dFdx(vMapUv)*.25,dy=dFdy(vMapUv)*.25;
    vec3 image=.25*(texture2D(map,vMapUv+dx+dy).rgb+texture2D(map,vMapUv-dx+dy).rgb+
      texture2D(map,vMapUv+dx-dy).rgb+texture2D(map,vMapUv-dx-dy).rgb);
    vec3 smoothImage=.25*(texture2D(map,vMapUv+vec2(px.x,0.)).rgb+
      texture2D(map,vMapUv-vec2(px.x,0.)).rgb+texture2D(map,vMapUv+vec2(0.,px.y)).rgb+
      texture2D(map,vMapUv-vec2(0.,px.y)).rgb);
    vec3 detail=clamp((image-smoothImage)*.52,-.16*image,.16*image);
    float luma=dot(image,vec3(.21,.72,.07));
    diffuseColor.rgb*=(image+detail)*(1.+.29*(1.-smoothstep(.03,.57,luma)));
   `);
  };
  this.elapsed=0;
 }
 fit(ride){
  const panel=new T.Mesh(mirrorFaces(ride),this.material);
  panel.name='Rear and door mirrors';panel.visible=false;
  ride.parts.add(panel);ride.mirrors=panel;
 }
 project(camera,uniforms){
  const pane=this.panel;
  if(!pane?.visible){
   uniforms.glass0.value.set(2,2,-1,-1);
   uniforms.glass1.value.set(2,2,-1,-1);
   uniforms.glass2.value.set(2,2,-1,-1);
   return;
  }
  pane.updateWorldMatrix(true,false);
  camera.updateWorldMatrix(true,false);
  const clip=this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(pane.matrixWorld);
  const boxes=pane.geometry.userData.panes;
  screenRect(boxes[0],clip,this.corner,uniforms.glass0.value);
  screenRect(boxes[1],clip,this.corner,uniforms.glass1.value);
  screenRect(boxes[2],clip,this.corner,uniforms.glass2.value);
 }
 prepare(ride,active,lean,dt,width=lean?768:1152){
  const panel=active?ride.mirrors:null;
  const changed=this.panel!==panel;
  if(changed&&this.panel)this.panel.visible=false;
  this.panel=panel;this.due=false;
  if(!panel)return null;
  const cam=this.camera,interval=1/(lean?30:60);
  this.elapsed+=dt;
  this.due=changed||!panel.visible||this.target.width!==width||this.elapsed>=interval-.0001;
  if(!this.due)return null;
  this.elapsed=changed?0:Math.max(0,Math.min(interval*.98,this.elapsed-interval));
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
