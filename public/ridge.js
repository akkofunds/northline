import * as THREE from 'three';
import {streetHeight,smoothRise,PEAKS} from './elevation.js';
import {streetDistance} from './streets.js';
import {nightUniforms} from './night-materials.js';

// Cut into the hillside around the pavement. Return a sampler for trees
// and rock outcrops using the very same triangles that get rendered.
export function buildRidge(group){
 const step=12,n=32,nx=8*n,nz=11*n,x0=-8148,z0=-6540;
 const heights=new Float32Array((nx+1)*(nz+1));
 const index=(i,j)=>j*(nx+1)+i;
 for(let j=0;j<=nz;j++)for(let i=0;i<=nx;i++){
  const x=x0+i*step,z=z0+j*step;
  const envelope=smoothRise(0,26,Math.min(i,nx-i,j,nz-j));
  const wash=.5+.25*Math.cos((x+z)/167)+.25*Math.sin(x/78-z/98);
  const cut=smoothRise(20,48,streetDistance(x,z));
  heights[index(i,j)]=streetHeight(x,z)-.22+envelope*cut*(6+wash*24+3*Math.cos(x/17+z/14));
 }
 const m=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.96});
 m.onBeforeCompile=s=>{
  s.uniforms.grain=nightUniforms.noiseMap;
  s.vertexShader='varying vec3 hill; varying float slope;\n'+s.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nhill=position; slope=normal.y;');
  s.fragmentShader='uniform sampler2D grain; varying vec3 hill; varying float slope;\n'+s.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 p=hill.xz+hill.y*vec2(.26,.39);
   float v=texture2D(grain,p*.009).r*.4+texture2D(grain,p*.044).g*.23+texture2D(grain,p*.002).b*.37;
   vec3 grass=mix(vec3(.03,.046,.011),vec3(.24,.29,.086),v);
   vec3 rock=mix(vec3(.055,.043,.034),vec3(.34,.325,.29),v);
   diffuseColor.rgb=mix(rock,grass,smoothstep(.65,.97,slope+v*.28-.14));
  `);
 };
 for(let z=0;z<nz;z+=n)for(let x=0;x<nx;x+=n){
  const geo=new THREE.PlaneGeometry(n*step,n*step,n,n);
  geo.rotateX(-Math.PI/2);
  const pos=geo.attributes.position;
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++)
   pos.setXYZ(j*(n+1)+i,x0+(x+i)*step,heights[index(x+i,z+j)],z0+(z+j)*step);
  geo.computeVertexNormals();
  const tile=new THREE.Mesh(geo,m);tile.receiveShadow=true;tile.name='Ridge';group.add(tile);
 }
 return (x,z)=>{
  const a=(x-x0)/step,b=(z-z0)/step,i=Math.floor(a),j=Math.floor(b);
  if(i<0||i>=nx||j<0||j>=nz)return -.15;
  const u=a-i,v=b-j,h=heights[index(i,j)],hx=heights[index(i+1,j)],hz=heights[index(i,j+1)];
  return u+v<=1?h*(1-u-v)+hx*u+hz*v:heights[index(i+1,j+1)]*(u+v-1)+hx*(1-v)+hz*(1-u);
 };
}

// Mountains are persistent world objects, independent of the streaming
// radius for buildings. Fade by fragment depth before the 9.5 km far plane.
export function mountains(group,geometry,material){
 material.transparent=true;
 material.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',
   'diffuseColor.a*=1.-smoothstep(7050.,9250.,length(vViewPosition));\n#include <opaque_fragment>');
 };
 for(const [i,[x,z,r,h]] of PEAKS.entries()){
  const peak=new THREE.Mesh(geometry,material);
  peak.position.set(x,-49,z);peak.scale.set(r,h*r,r);peak.rotation.y=(i%4)*Math.PI/2;
  peak.name='Mountain';group.add(peak);
 }
}
