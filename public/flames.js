import * as THREE from 'three';
import {tips} from './afterfire.js';

// Render a small volume anchored in each tailpipe. Each pixel integrates
// turbulent burning gas along its line of sight, so the flame remains a
// tapered jet when the camera orbits the vehicle.
const geometries=new Map();
function exhaustGeometry(id){
 if(geometries.has(id))return geometries.get(id);
 const {x,y,z}=tips[id],box=new THREE.BoxGeometry(1,1,1).toNonIndexed();
 const positions=[],origins=[];
 for(const offset of x){
  const vertices=box.attributes.position;
  for(let i=0;i<vertices.count;i++){
   positions.push(vertices.getX(i)*.76,vertices.getY(i)*.76,(.5+vertices.getZ(i))*1.55);
   origins.push(offset,y,z);
  }
 }
 const g=new THREE.BufferGeometry();
 g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 g.setAttribute('origin',new THREE.Float32BufferAttribute(origins,3));
 geometries.set(id,g);return g;
}

const vertexShader=`
attribute vec3 origin;
varying vec3 p,ray;
varying float outlet;
void main(){
 p=position;
 outlet=origin.x;
 vec4 eye=modelViewMatrix*vec4(p+origin,1.);
 ray=(isOrthographic?vec3(0.,0.,-1.):eye.xyz)*mat3(modelViewMatrix);
 gl_Position=projectionMatrix*eye;
}
`;
const fragmentShader=`
varying vec3 p,ray;
varying float outlet;
uniform float age,power,seed,reach,radius,blue,boost,clock;
float hash(vec3 n){
 n=fract(n*.1031);
 n+=dot(n,n.yzx+33.33);
 return fract((n.x+n.y)*n.z);
}
float noise3(vec3 x){
 vec3 p0=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 vec3 d=vec3(0.,1.,0.);
 return mix(mix(mix(hash(p0),hash(p0+d.yxx),f.x),mix(hash(p0+d),hash(p0+d.yyx),f.x),f.y),
            mix(mix(hash(p0+d.xxy),hash(p0+d.yxy),f.x),mix(hash(p0+d.xyy),hash(p0+d.yyy),f.x),f.y),f.z);
}
void main(){
 vec3 dir=normalize(ray);
 vec3 inv=1./(dir+vec3(.000001));
 vec3 edge=max((vec3(-.38,-.38,0.)-p)*inv,(vec3(.38,.38,1.55)-p)*inv);
 float stepLen=max(0.,min(edge.z,min(edge.x,edge.y)))/24.;
 float phase=mix(age*11.,clock*39.,boost)+seed+outlet*75.;
 float drive=max((1.-smoothstep(.30,1.,age))*power,boost*(.94+.06*sin(phase)));
 float extent=reach*(.48+.64*drive)*(.47+.53*smoothstep(-.04,.20,age))*(.94+.07*sin(phase));
 // A sustained jet has a shorter turbulent fringe than an overrun pop.
 extent=mix(extent,(1.02+.25*reach)*(.96+.055*sin(phase)),boost);
 float jitter=hash(vec3(gl_FragCoord.xy,phase));
 vec3 energy=vec3(0.);
 for(int i=0;i<24;i++){
  vec3 q=p+dir*stepLen*(float(i)+jitter);
  float t=q.z/extent;
  if(t>1.12||t<0.)continue;
  vec2 uv=q.xy;
  uv.y-=q.z*(.035+.12*t*t+.028*sin(t*17.-phase));
  uv.x-=q.z*(outlet*.17+.055*t*sin(t*9.-phase));
  // The P1 has a wide, flattened nozzle. The M4 has two pairs of pipes.
  if(radius>.08)uv.x*=.64;
  float barrel=radius*(.72+.77*smoothstep(0.,.27,t))+.03*sin(t*3.14);
  float width=barrel*(1.-.66*smoothstep(.18,1.,t));
  float r=length(uv)/max(.001,width);
  if(r>2.)continue;
  vec3 stream=vec3(uv*21.,q.z*7.-mix(age*7.,clock*18.,boost)+seed+outlet*17.);
  float gas=.74*noise3(stream)+.26*noise3(stream*2.63);
  float density=.92-r+1.2*(gas-.5)*(.4+1.94*t);
  float tail=smoothstep(.04,.43,1.-t+(gas-.52)*.86);
  float core=smoothstep(.27,.99,density)*tail;
  float fringe=smoothstep(-.38,.53,density)*tail;
  float jet=1.-smoothstep(blue*.45,blue+.22,t+(gas-.5)*.2);
  vec3 rim=mix(vec3(1.2,.092,.004),vec3(.032,.18,1.4),jet);
  vec3 axis=mix(vec3(1.35,.59,.056),vec3(.105,.81,1.4),jet);
  rim=mix(rim,mix(vec3(.015,.2,1.9),vec3(.38,.04,1.8),t),boost);
  axis=mix(axis,mix(vec3(.86,1.7,2.3),vec3(.09,.58,2.2),t),boost);
  float lick=1.-smoothstep(.0,.19,abs(density-.3));
  float fade=smoothstep(age*.29-.15,age*.29+.015,t);
  energy+=(rim*(fringe*.5+.44*lick*tail)+axis*core*1.38)*mix(fade,1.,boost)*stepLen;
 }
 vec3 c=energy*(1.25/max(radius,.055))*(.5+.5*drive)*drive;
 // Limit the hottest channel so bloom keeps the blue base and amber tip.
 c=vec3(1.31)*(1.-exp(-c*.7));
 gl_FragColor=vec4(c,1.);
}
`;
export function exhaust(parent,local=false){
 const root=new THREE.Group();root.name='Exhaust afterfire';parent.add(root);
 const uniforms={};for(const key of ['age','power','seed','reach','blue','radius','boost','clock'])uniforms[key]={value:0};
 const material=new THREE.ShaderMaterial({uniforms,vertexShader,fragmentShader,transparent:true,
  depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
 const mesh=new THREE.Mesh(exhaustGeometry('bmw'),material);
 mesh.userData.playerEffect=true;mesh.frustumCulled=false;mesh.visible=false;root.add(mesh);
 const light=local?new THREE.PointLight(0xff803b,0,3.4):null;
 if(light)root.add(light);
 else root.matrixAutoUpdate=false;
 let previous=0,kind=null,age=1;
 return {
  update(id,packet,dt,matrix,nitro=false){
   const tip=tips[id];
   if(matrix){root.matrix.copy(matrix);root.matrixWorldNeedsUpdate=true;}
   if(id!==kind){age=1;previous=0;kind=id;}
   if(!packet)age=1;
   if(tip&&(nitro||packet)){
    mesh.geometry=exhaustGeometry(id);
    uniforms.reach.value=tip.length;uniforms.blue.value=tip.blue;
    uniforms.radius.value=tip.radius;
    if(packet&&packet!==previous){
     age=0;uniforms.seed.value=packet%37;
     uniforms.power.value=(packet%256)/255;
    }
    if(light)light.position.set(0,tip.y,tip.z+.27);
   }
   previous=packet;
   uniforms.age.value=Math.min(age,1);
   uniforms.boost.value=nitro?1:0;
   mesh.visible=!!tip&&(nitro||age<1);
   if(light){
    light.color.setHex(nitro?0x438aff:0xff803b);
    light.intensity=mesh.visible?(nitro?2.4:(id==='p1' ? .63 : 1.7)*uniforms.power.value*(1-age)):0;
   }
   if(mesh.visible){
    uniforms.clock.value=(uniforms.clock.value+dt)%60;
    if(age<1)age+=dt/tip.duration;
   }
  },
  dispose(){parent.remove(root);material.dispose();}
 };
}
