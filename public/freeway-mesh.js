// Low-level mesh writer shared by the freeway, terrain and landmark builders.
// Compact vertex format: position f32x3, normal i8x4, uv f32x2, tint u8x4.
// `tint` rgb is an sRGB colour multiplier, alpha is self-illumination (glow).
import * as THREE from './assets/three.module.js';
import {LOOP_RADIUS,roadX,roadSlope} from './route.js';

const R=LOOP_RADIUS;
export class MeshData{
 constructor(capacity=4096,withSection=false){this.n=0;this.cap=capacity;this.ni=0;this.position=new Float32Array(capacity*3);this.normal=new Int8Array(capacity*4);this.uv=new Float32Array(capacity*2);this.tint=new Uint8Array(capacity*4);this.section=withSection?new Uint8Array(capacity):null;this.sectionValue=0;this.indices=new Uint32Array(capacity*3);}
 grow(){const c=this.cap*2,g=(a,k)=>{const b=new a.constructor(c*k);b.set(a);return b;};this.position=g(this.position,3);this.normal=g(this.normal,4);this.uv=g(this.uv,2);this.tint=g(this.tint,4);if(this.section)this.section=g(this.section,1);this.cap=c;}
 vertex(x,y,z,nx,ny,nz,u,v,t){
  if(this.n===this.cap)this.grow();const i=this.n++,l=Math.hypot(nx,ny,nz)||1;
  this.position[i*3]=x;this.position[i*3+1]=y;this.position[i*3+2]=z;
  this.normal[i*4]=Math.round(nx/l*127);this.normal[i*4+1]=Math.round(ny/l*127);this.normal[i*4+2]=Math.round(nz/l*127);
  this.uv[i*2]=u;this.uv[i*2+1]=v;
  this.tint[i*4]=t[0];this.tint[i*4+1]=t[1];this.tint[i*4+2]=t[2];this.tint[i*4+3]=t[3];
  if(this.section)this.section[i]=this.sectionValue;
  return i;
 }
 tri(a,b,c){if(this.ni+3>this.indices.length){const n=new Uint32Array(this.indices.length*2);n.set(this.indices);this.indices=n;}this.indices[this.ni++]=a;this.indices[this.ni++]=b;this.indices[this.ni++]=c;}
 quad(a,b,c,d){this.tri(a,b,c);this.tri(a,c,d);}
 get triangles(){return this.ni/3;}
}

// One BufferGeometry from several MeshData parts, one group (material index) per part.
export function toGeometry(parts){
 parts=parts.filter(Boolean);const n=parts.reduce((a,p)=>a+p.n,0),ni=parts.reduce((a,p)=>a+p.ni,0),section=parts.some(p=>p.section);
 const position=new Float32Array(n*3),normal=new Int8Array(n*4),uv=new Float32Array(n*2),tint=new Uint8Array(n*4),sections=section?new Uint8Array(n):null,index=n<65536?new Uint16Array(ni):new Uint32Array(ni),g=new THREE.BufferGeometry();
 let vo=0,io=0;
 parts.forEach((p,material)=>{position.set(p.position.subarray(0,p.n*3),vo*3);normal.set(p.normal.subarray(0,p.n*4),vo*4);uv.set(p.uv.subarray(0,p.n*2),vo*2);tint.set(p.tint.subarray(0,p.n*4),vo*4);if(sections&&p.section)sections.set(p.section.subarray(0,p.n),vo);
  for(let i=0;i<p.ni;i++)index[io+i]=p.indices[i]+vo;g.addGroup(io,p.ni,material);vo+=p.n;io+=p.ni;});
 g.setAttribute('position',new THREE.BufferAttribute(position,3));g.setAttribute('normal',new THREE.BufferAttribute(normal,4,true));g.setAttribute('uv',new THREE.BufferAttribute(uv,2));g.setAttribute('tint',new THREE.BufferAttribute(tint,4,true));
 if(sections)g.setAttribute('section',new THREE.BufferAttribute(sections,1));
 g.setIndex(new THREE.BufferAttribute(index,1));g.computeBoundingSphere();g.computeBoundingBox();return g;
}

// Road frame: everything is placed with the same curved mapping as roadPoint().
export function frame(s){const a=s/R;return {s,c:Math.cos(a),n:Math.sin(a),rx:roadX(s),sl:roadSlope(s)};}
export const PX=(f,x)=>R-(R-f.rx-x)*f.c,PZ=(f,x)=>-(R-f.rx-x)*f.n;
export function tangent(f,x){const r=R-f.rx-x,tx=f.sl*f.c+r*f.n/R,tz=f.sl*f.n-r*f.c/R,l=Math.hypot(tx,tz);return [tx/l,tz/l];}
export function rows(s0,s1,step){const out=[];const n=Math.max(1,Math.round((s1-s0)/step));for(let i=0;i<=n;i++)out.push(frame(s0+(s1-s0)*i/n));return out;}

// Sweep a cross-section along road rows. profileAt(f) returns points
// {x,y[,X,Z][,tint]} ordered so that each segment's outward normal is
// cross(segment, forward). Every segment gets flat normals.
function points(f,profile){let len=0;const out=profile.map((q,i)=>{if(i)len+=Math.hypot(q.x-profile[i-1].x,q.y-profile[i-1].y);return {X:q.X??PX(f,q.x),Z:q.Z??PZ(f,q.x),y:q.y,x:q.x,len,tint:q.tint};});for(const q of out)q.t=len?q.len/len:0;return out;}
function segment(m,f0,f1,a0,b0,a1,b1,uv,tint,j){
 // Flat normal of the segment: cross(profile edge, forward).
 const [tx,tz]=tangent(f0,(a0.x+b0.x)/2),ex=b0.X-a0.X,ey=b0.y-a0.y,ez=b0.Z-a0.Z,nx=ey*tz,ny=ez*tx-ex*tz,nz=-ey*tx,slope=Math.abs(ey)/Math.max(1e-6,Math.hypot(ex,ez));
 const id=(q,f)=>{const [u,v]=uv(q,f,j);return m.vertex(q.X,q.y,q.Z,nx,ny,nz,u,v,q.tint||tint(j,q,f,slope));};
 const ia=id(a0,f0),ib=id(b0,f0),ic=id(b1,f1),id2=id(a1,f1);m.quad(ia,ib,ic,id2);
}
const constantTint=t=>typeof t==='function'?t:()=>t;
// Sweep with shared rows (continuous structures such as barriers and rails).
export function sweep(m,frames,profileAt,{uv,tint=[255,255,255,0]}){
 const pts=frames.map(f=>points(f,profileAt(f))),segs=pts[0].length-1,tf=constantTint(tint);
 for(let j=0;j<segs;j++){
  let pa=-1,pb=-1;
  for(let i=0;i<frames.length;i++){
   const f=frames[i],a=pts[i][j],b=pts[i][j+1],[tx,tz]=tangent(f,(a.x+b.x)/2),ex=b.X-a.X,ey=b.y-a.y,ez=b.Z-a.Z,nx=ey*tz,ny=ez*tx-ex*tz,nz=-ey*tx,slope=Math.abs(ey)/Math.max(1e-6,Math.hypot(ex,ez));
   const [ua,va]=uv(a,f,j),[ub,vb]=uv(b,f,j);
   const ia=m.vertex(a.X,a.y,a.Z,nx,ny,nz,ua,va,a.tint||tf(j,a,f,slope)),ib=m.vertex(b.X,b.y,b.Z,nx,ny,nz,ub,vb,b.tint||tf(j,b,f,slope));
   if(pa>=0)m.quad(pa,pb,ib,ia);pa=ia;pb=ib;
  }
 }
}
// One row interval of a cross-section whose shape may change between rows.
export function ribbon(m,f0,f1,profile0,profile1,{uv,tint=[255,255,255,0]}){
 const p0=points(f0,profile0),p1=points(f1,profile1),tf=constantTint(tint);
 for(let j=0;j+1<p0.length;j++){if(Math.abs(p0[j].x-p0[j+1].x)+Math.abs(p0[j].y-p0[j+1].y)+Math.abs(p1[j].x-p1[j+1].x)+Math.abs(p1[j].y-p1[j+1].y)<1e-4)continue;segment(m,f0,f1,p0[j],p0[j+1],p1[j],p1[j+1],uv,tf,j);}
}
// End cap for a closed profile (fan from the centroid), facing -s (dir=-1) or +s.
export function cap(m,f,profile,dir,tint,uv){
 const p=points(f,profile),[tx,tz]=tangent(f,p[0].x),cx=p.reduce((a,q)=>a+q.X,0)/p.length,cy=p.reduce((a,q)=>a+q.y,0)/p.length,cz=p.reduce((a,q)=>a+q.Z,0)/p.length;
 const c=m.vertex(cx,cy,cz,tx*dir,0,tz*dir,uv[0],uv[1],tint),ids=p.map(q=>m.vertex(q.X,q.y,q.Z,tx*dir,0,tz*dir,uv[0],uv[1],tint));
 for(let i=0;i+1<ids.length;i++)dir>0?m.tri(c,ids[i],ids[i+1]):m.tri(c,ids[i+1],ids[i]);
}

// Axis-aligned box in road coordinates (x across, y up, s along). Faces are
// optional; uvs come from face(uvFace) -> [u0,v0,u1,v1] or a constant uv.
export function box(m,s0,s1,x0,x1,y0,y1,tint,uvAt,faces='-x+x-s+s+y-y'){
 const f0=frame(s0),f1=frame(s1),P=(f,x,y)=>[PX(f,x),y,PZ(f,x)];
 const quads={
  '-x':[P(f1,x0,y0),P(f0,x0,y0),P(f0,x0,y1),P(f1,x0,y1)],
  '+x':[P(f0,x1,y0),P(f1,x1,y0),P(f1,x1,y1),P(f0,x1,y1)],
  '-s':[P(f0,x0,y0),P(f0,x1,y0),P(f0,x1,y1),P(f0,x0,y1)],
  '+s':[P(f1,x1,y0),P(f1,x0,y0),P(f1,x0,y1),P(f1,x1,y1)],
  '+y':[P(f0,x0,y1),P(f0,x1,y1),P(f1,x1,y1),P(f1,x0,y1)],
  '-y':[P(f1,x0,y0),P(f1,x1,y0),P(f0,x1,y0),P(f0,x0,y0)]
 };
 for(const key of ['-x','+x','-s','+s','+y','-y']){if(!faces.includes(key))continue;face(m,quads[key],tint,uvAt(key,x1-x0,y1-y0,s1-s0));}
}
// Planar quad a,b,c,d (counter-clockwise when seen from the front).
export function face(m,q,tint,[u0,v0,u1,v1]){
 const [a,b,c]=q,e1=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],e2=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],nx=e1[1]*e2[2]-e1[2]*e2[1],ny=e1[2]*e2[0]-e1[0]*e2[2],nz=e1[0]*e2[1]-e1[1]*e2[0];
 const uv=[[u0,v0],[u1,v0],[u1,v1],[u0,v1]],ids=q.map((p,i)=>m.vertex(p[0],p[1],p[2],nx,ny,nz,uv[i][0],uv[i][1],tint));m.quad(...ids);
}
