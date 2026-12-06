// Perspective helpers for the dashboard map. World points use roadPoint()
// coordinates: x and z on the ground plane, y up (the same frame the game uses).
export class MapCamera{
 // Look from eye to target (arrays [x,y,z]); focal length and centre in pixels.
 set(eye,target,focal,cx,cy,near=2){
  let fx=target[0]-eye[0],fy=target[1]-eye[1],fz=target[2]-eye[2];const fl=Math.hypot(fx,fy,fz)||1;fx/=fl;fy/=fl;fz/=fl;
  let rx=-fz,rz=fx;const rl=Math.hypot(rx,rz)||1;rx/=rl;rz/=rl;
  this.eye=eye;this.r=[rx,0,rz];this.u=[-rz*fy,rz*fx-rx*fz,rx*fy];this.f=[fx,fy,fz];
  this.focal=focal;this.cx=cx;this.cy=cy;this.near=near;return this;
 }
 // Camera space: [right, up, depth].
 view(x,y,z){const e=this.eye,dx=x-e[0],dy=y-e[1],dz=z-e[2],r=this.r,u=this.u,f=this.f;return [dx*r[0]+dz*r[2],dx*u[0]+dy*u[1]+dz*u[2],dx*f[0]+dy*f[1]+dz*f[2]];}
 screen(v){return [this.cx+this.focal*v[0]/v[2],this.cy-this.focal*v[1]/v[2]];}
 // Screen position and depth, or null behind the near plane.
 project(x,y,z){const v=this.view(x,y,z);return v[2]<this.near?null:[this.cx+this.focal*v[0]/v[2],this.cy-this.focal*v[1]/v[2],v[2]];}
 // Screen height of the ground horizon (points at infinity straight ahead).
 horizon(){const f=this.f,h=Math.hypot(f[0],f[2])||1,hx=f[0]/h,hz=f[2]/h,up=hx*this.u[0]+hz*this.u[2],depth=hx*f[0]+hz*f[2];return depth>1e-4?this.cy-this.focal*up/depth:-Infinity;}
}

// Choose focal length and vertical centre so the horizon lands on horizonY and
// a reference ground point (the player) lands on pointY.
export function fitChase(camera,point,horizonY,pointY){
 camera.focal=1;camera.cy=0;const a=-camera.horizon(),v=camera.view(...point),b=v[1]/v[2];
 camera.focal=(pointY-horizonY)/(a-b);camera.cy=horizonY+camera.focal*a;return camera;
}

// Split a run of camera-space points where it crosses the near plane.
export function clipPath(points,near){
 const runs=[];let run=[];
 for(let i=0;i<points.length;i++){
  const p=points[i],inside=p[2]>=near;
  if(i>0){const q=points[i-1],was=q[2]>=near;
   if(inside!==was){const t=(near-q[2])/(p[2]-q[2]),c=[q[0]+(p[0]-q[0])*t,q[1]+(p[1]-q[1])*t,near];run.push(c);if(!inside){runs.push(run);run=[];}}}
  if(inside)run.push(p);
 }
 if(run.length>1)runs.push(run);
 return runs.filter(r=>r.length>1);
}

// Sutherland–Hodgman against the near plane for a closed polygon.
export function clipPolygon(points,near){
 const out=[];
 for(let i=0;i<points.length;i++){
  const p=points[i],q=points[(i+points.length-1)%points.length],pin=p[2]>=near,qin=q[2]>=near;
  if(pin!==qin){const t=(near-q[2])/(p[2]-q[2]);out.push([q[0]+(p[0]-q[0])*t,q[1]+(p[1]-q[1])*t,near]);}
  if(pin)out.push(p);
 }
 return out;
}
