import * as T from 'three';

// Small fixed particle pool in world space. The smoke stays on the line
// the rear tyres actually travelled, even when the car countersteers.
export function tyreSmoke(scene){
 const size=54,g=new T.BufferGeometry();
 const xyz=new T.BufferAttribute(new Float32Array(size*3),3),age=new T.BufferAttribute(new Float32Array(size).fill(2),1);
 g.setAttribute('position',xyz);g.setAttribute('age',age);
 const mat=new T.ShaderMaterial({
  uniforms:{pixels:{value:1},level:{value:1}},
  transparent:true,depthWrite:false,
  vertexShader:`
   attribute float age;uniform float pixels;
   varying float life;
   void main(){
    life=age;
    vec4 p=modelViewMatrix*vec4(position,1.);
    p.y+=age*.92;
    gl_Position=projectionMatrix*p;
    gl_PointSize=age>=1.?0.:min(185.,pixels*(.38+age*2.)/max(1.,-p.z));
   }`,
  fragmentShader:`
   varying float life;uniform float level;
   void main(){
    vec2 p=gl_PointCoord-.5;
    float a=max(0.,1.-2.*length(p))*(1.-smoothstep(.1,1.,life));
    a*=.84+.16*sin(p.x*15.+life*6.)*sin(p.y*15.-life*2.);
    gl_FragColor=vec4(vec3(.79,.84,.9)*level,a*.34);
   }`
 });
 const smoke=new T.Points(g,mat);smoke.frustumCulled=false;smoke.renderOrder=3;smoke.visible=false;scene.add(smoke);
 let index=0,since=0;const p=new T.Vector3();
 return (car,matrix,dt,low,night)=>{
  const sliding=car.drift>.12&&car.u>4&&Math.abs(car.slipRear)>.095;
  if(!sliding&&!smoke.visible)return;
  let live=false;since+=dt;
  for(let i=0;i<size;i++){
   if(age.array[i]>=1)continue;
   age.array[i]+=dt*1.28;live=true;
  }
  if(sliding&&since>(low?.064:.032)){
   since=0;
   for(const side of [-1,1]){
    p.set(side*car.spec.track*.5,.24,car.spec.cgToRear).applyMatrix4(matrix);
    xyz.setXYZ(index,p.x,p.y,p.z);age.setX(index,0);index=(index+1)%size;
   }
   xyz.needsUpdate=true;live=true;
  }
  smoke.visible=live;age.needsUpdate=true;
  mat.uniforms.level.value=1-.45*night;
  mat.uniforms.pixels.value=innerHeight*(low?.74:1.1);
 };
}
