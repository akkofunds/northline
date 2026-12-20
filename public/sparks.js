import * as T from 'three';

// Only the strongest contact in a physics frame can start a shower.
// Keep each particle's origin and road normal from the instant of impact.
export function impactSparks(scene){
 const capacity=80,quad=new T.PlaneGeometry(2,2),g=new T.InstancedBufferGeometry();
 g.index=quad.index;g.setAttribute('position',quad.attributes.position);
 function field(name,n){
  const attr=new T.InstancedBufferAttribute(new Float32Array(capacity*n),n);
  attr.setUsage(T.DynamicDrawUsage);g.setAttribute(name,attr);return attr;
 }
 const start=field('start',3),velocity=field('velocity',3),up=field('up',3),state=field('life',2);
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`
   attribute vec3 start,velocity,up;
   attribute vec2 life;
   varying vec2 uvSpark;
   varying float fade;
   void main(){
    float t=life.x;
    float speed=dot(velocity,up);
    vec3 across=velocity-speed*up;
    float h=.36+speed*t-4.905*t*t;
    // Ground contact kills most of the vertical energy.
    vec3 p=start+across*(1.-exp(-3.4*t))*.294+up*(h>0.?h:-.26*h);
    vec3 v=across*exp(-3.4*t)+up*(speed-9.81*t)*(h>0.?1.:-.26);
    vec4 eye=viewMatrix*vec4(p,1.);
    vec2 dir=(mat3(viewMatrix)*v).xy;
    float len=length(dir);
    dir/=max(len,.001);
    float width=.018+.019*life.y;
    eye.xy+=dir*(position.x-1.)*(width+len*.014)+vec2(-dir.y,dir.x)*width*position.y;
    uvSpark=position.xy;
    fade=1.-smoothstep(.05,life.y,t);
    gl_Position=projectionMatrix*eye;
   }`,
  fragmentShader:`
   varying vec2 uvSpark;
   varying float fade;
   void main(){
    float core=(1.-abs(uvSpark.y))*smoothstep(-1.,.43,uvSpark.x);
    vec3 glow=mix(vec3(1.13,.094,.002),vec3(3.,1.68,.42),core*fade);
    gl_FragColor=vec4(glow,core*fade);
   }`
 });
 const sparks=new T.Mesh(g,mat);
 sparks.frustumCulled=false;sparks.name='Impact sparks';sparks.visible=false;sparks.renderOrder=4;
 g.instanceCount=0;scene.add(sparks);
 const point=new T.Vector3(),v=new T.Vector3(),basis=new T.Matrix3();
 let cooldown=0,last;
 return (car,matrix,dt,contacts,low)=>{
  if(last!==car){g.instanceCount=0;cooldown=0;last=car;}
  cooldown-=dt;
  let live=0;
  for(let i=0;i<g.instanceCount;i++){
   const age=state.getX(i)+dt;
   if(age>=state.getY(i))continue;
   if(i!==live){
    start.copyAt(live,start,i);velocity.copyAt(live,velocity,i);
    up.copyAt(live,up,i);state.copyAt(live,state,i);
   }
   state.setX(live++,age);
  }
  let hit;
  if(cooldown<=0)for(const contact of contacts){
   if(contact.impact>(hit?.impact??1.3)&&Number.isFinite(contact.forward)&&Number.isFinite(contact.right))hit=contact;
  }
  if(hit){
   cooldown=.085;
   const count=Math.min(capacity-live,low?12:30,6+Math.round(3*hit.impact));
   point.set(hit.right,0,-hit.forward).applyMatrix4(matrix);
   const m=matrix.elements;basis.setFromMatrix4(matrix);
   for(let i=0;i<count;i++){
    const scale=.07+Math.random()*.5;
    v.set(car.v*scale-Math.sign(hit.right)*Math.random()*3,.35+Math.random()*Math.min(5.6,1.6+hit.impact*.48),-car.u*scale+Math.random()*5);
    v.applyMatrix3(basis);
    start.setXYZ(live,point.x,point.y,point.z);
    velocity.setXYZ(live,v.x,v.y,v.z);up.setXYZ(live,m[4],m[5],m[6]);
    state.setXY(live++,0,.32+Math.random()*.35);
   }
  }
  g.instanceCount=live;sparks.visible=live>0;
  if(live)state.needsUpdate=start.needsUpdate=velocity.needsUpdate=up.needsUpdate=true;
 };
}
