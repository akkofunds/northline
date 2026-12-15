import * as T from 'three';

// A small, tileable turbulence field shared by both tyres. The red and
// green channels advect the denser folds independently as the wake rolls.
function turbulence(){
 const n=128,data=new Uint8Array(n*n*4),field=new Float32Array(data.length);
 let seed=415;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const grid=Float32Array.from({length:n*n},random);
 const fade=t=>t*t*(3-2*t);
 for(let channel=0;channel<4;channel++){
  let gain=.51;
  for(let cells=4;cells<=64;cells*=2){
   const offset=Math.floor(random()*n*n);
   const at=(x,y)=>grid[(offset+(x%cells)+n*(y%cells))%grid.length];
   for(let i=0;i<n;i++){
    const y=i*cells/n,iy=Math.floor(y),v=fade(y-iy);
    for(let j=0;j<n;j++){
     const x=j*cells/n,ix=Math.floor(x),u=fade(x-ix);
     const a=(1-u)*at(ix,iy)+u*at(ix+1,iy),b=(1-u)*at(ix,iy+1)+u*at(ix+1,iy+1);
     field[(i*n+j)*4+channel]+=gain*((1-v)*a+v*b);
    }
   }
   gain*=.52;
  }
 }
 for(let i=0;i<data.length;i++)data[i]=Math.min(255,field[i]*255);
 const texture=new T.DataTexture(data,n,n);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipmapLinearFilter;
 texture.generateMipmaps=texture.needsUpdate=true;
 return texture;
}

// One draw call, no per-frame allocation. Emit along the actual contact
// paths between rendered frames, including when a device misses a frame.
export function tyreSmoke(scene){
 const count=112,g=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(2,2);
 g.index=quad.index;g.setAttribute('position',quad.attributes.position);
 function field(name,n){
  const attribute=new T.InstancedBufferAttribute(new Float32Array(count*n),n);
  attribute.setUsage(T.DynamicDrawUsage);g.setAttribute(name,attribute);return attribute;
 }
 const source=field('source',3),wake=field('wake',3),state=field('puff',4);
 for(let i=0;i<count;i++)state.setX(i,2);
 const mat=new T.ShaderMaterial({
  uniforms:{clouds:{value:turbulence()},daylight:{value:1}},
  transparent:true,depthWrite:false,
  vertexShader:`
   attribute vec3 source,wake;
   attribute vec4 puff;
   varying vec2 uvSmoke;
   varying vec3 effect;
   void main(){
    float age=puff.x;
    if(age>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
    float strength=puff.y,seed=puff.z,side=puff.w;
    float growth=sqrt(age+.01);
    vec3 centre=source+wake*(1.-exp(-age*3.));

    vec3 flow=mat3(viewMatrix)*wake;
    float width=(.11+growth*(.72+seed*.58)+age*1.35)*(.75+.5*strength);
    float height=width*(.57+.19*seed);
    centre.y+=height*.86+age*age*(.35+.75*seed);
    vec4 view=viewMatrix*vec4(centre,1.);
    vec2 local=position.xy;
    local.x+=local.y*(.32*side+.25*sin(12.*seed+age*3.));
    view.xy+=local*vec2(width*(1.18+.28*abs(flow.x)),height);
    uvSmoke=position.xy;
    effect=vec3(age,strength,seed);
    gl_Position=projectionMatrix*view;
   }`,
  fragmentShader:`
   uniform sampler2D clouds;
   uniform float daylight;
   varying vec2 uvSmoke;
   varying vec3 effect;
   void main(){
    float age=effect.x,seed=effect.z;
    vec2 p=uvSmoke;
    vec2 offset=vec2(seed,fract(seed*13.7));
    vec2 flow=offset+vec2(.09,-.19)*age;
    vec4 curl=texture2D(clouds,p*.33+flow);
    vec2 q=p+(curl.rg-.5)*.82;
    vec4 folds=texture2D(clouds,q*.67+offset.yx+vec2(-age*.09,age*.12));
    float density=curl.b*.41+folds.a*.39+folds.r*.20;
    float edge=1.-smoothstep(.62,1.,max(abs(p.x),abs(p.y)));
    float plume=smoothstep(.09,.65,density+.13-.56*dot(q,q))*edge;
    float life=smoothstep(0.,.045,age)*(1.-smoothstep(.15,.96,age));
    float opacity=plume*life*(.11+.24*effect.y);
    vec3 light=mix(vec3(.27,.33,.43),vec3(.82,.84,.88),daylight);
    gl_FragColor=vec4(light*(.68+.56*density+.08*p.y),opacity);
    #include <colorspace_fragment>
   }`
 });
 const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;mesh.renderOrder=3;mesh.visible=false;scene.add(mesh);
 const feet=[new T.Vector3(),new T.Vector3()],last=feet.map(p=>p.clone()),point=new T.Vector3();
 const wind=new T.Vector3(),right=new T.Vector3();
 let index=0,since=0,heat=0,previous=null,continuing=false;
 return (car,matrix,dt,low,night)=>{
  const size=low?64:count;
  if(previous!==car||g.instanceCount!==size){
   for(let i=0;i<count;i++)state.setX(i,2);
   mesh.visible=false;index=0;heat=0;continuing=false;previous=car;g.instanceCount=size;
  }
  const lateral=car.v-car.spec.cgToRear*car.r;
  const sliding=Math.hypot(lateral,.6*Math.max(0,car.spinSpeed));
  const work=car.drift*T.MathUtils.smoothstep(sliding,1.6,10);
  heat=T.MathUtils.damp(heat,work,work>heat?7:5,dt);
  const emit=heat>.04&&sliding>1.2&&car.u>4;
  if(!emit&&!mesh.visible){continuing=false;return;}
  let live=false;
  for(let i=0;i<size;i++){
   const age=state.getX(i);
   if(age>=1)continue;
   state.setX(i,age+dt/(.98+.54*state.getZ(i)));live=true;
  }
  if(emit){
   for(let j=0;j<2;j++)feet[j].set((j-.5)*car.spec.track,.085,car.spec.cgToRear).applyMatrix4(matrix);
   if(!continuing||feet[0].distanceToSquared(last[0])>36){
    for(let j=0;j<2;j++)last[j].copy(feet[j]);
    since=0;
   }
   const interval=low ? .047 : .027;
   right.setFromMatrixColumn(matrix,0);
   wind.setFromMatrixColumn(matrix,2).multiplyScalar(-.067*car.u).addScaledVector(right,.12*car.v);
   since+=dt;
   while(since>=interval){
    since-=interval;
    for(let j=0;j<2;j++){
     const side=j*2-1,seed=Math.random();
     point.lerpVectors(last[j],feet[j],1-since/dt);
     source.setXYZ(index,point.x,point.y,point.z);
     point.copy(wind).addScaledVector(right,side*(.19+seed*.57)).multiplyScalar(.74+.44*Math.random());
     wake.setXYZ(index,point.x,point.y,point.z);
     state.setXYZW(index,since/1.25,heat,seed,side);
     index=(index+1)%size;live=true;
    }
    source.needsUpdate=wake.needsUpdate=true;
   }
   for(let j=0;j<2;j++)last[j].copy(feet[j]);
  }
  continuing=emit;mesh.visible=live;state.needsUpdate=true;
  mat.uniforms.daylight.value=1-night;
 };
}
