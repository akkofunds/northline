import * as T from 'three';
import {railway} from './alpine-rail.js';
import {woodlands} from './alpine-forest.js';
import {GRAND,deckPoint} from './track.js';
import {LOWER_LAKE,RESERVOIR} from './grand-loop.js';
import {surface,massif,slopes,rangeBackdrop,outcrops} from './alpine-terrain.js';
import {noise} from './night-materials.js';
import {landmarks} from './grand-landmarks.js';

const start=GRAND.start;
function water(root){
 const mat=new T.MeshStandardMaterial({color:0x158f99,roughness:.23,metalness:.32,side:T.DoubleSide});
 const clock={value:0};
 mat.onBeforeCompile=shader=>{
  shader.uniforms.ripples={value:noise()};shader.uniforms.elapsed=clock;
  shader.vertexShader='varying vec3 vSea;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nvSea=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader='varying vec3 vSea; uniform sampler2D ripples; uniform float elapsed;\n'+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    vec2 p=vSea.xz*.026;
    vec2 wave=texture2D(ripples,p*vec2(.6,2.1)+.01*elapsed).rg
             +texture2D(ripples,p.yx*vec2(.55,1.4)-.014*elapsed).gr-1.;
    normal=normalize(normal+mat3(viewMatrix)*vec3(wave.x,0.,wave.y)*.33);
   `);
 };
 const sea=new T.Mesh(new T.PlaneGeometry(38000,35000),mat);
 sea.rotation.x=-Math.PI/2;sea.position.set(24000,LOWER_LAKE,0);root.add(sea);
 const pos=[],idx=[];
 const {from,to,height,width}=RESERVOIR;
 for(let s=from;s<=to;s+=10){
  const i=pos.length/3;
  for(const d of [-width,width]){
   const p=deckPoint(start+s,d);
   pos.push(p.x,height,p.z);
  }
  if(i)idx.push(i-2,i-1,i,i,i-1,i+1);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setIndex(idx);g.computeVertexNormals();root.add(new T.Mesh(g,mat));
 return clock;
}

export async function grandScenery(scene){
 const root=new T.Group();root.name='Alpenpass';scene.add(root);
 const material=await surface();
 const terrain=massif(root,material),backdrop=rangeBackdrop(root,material);
 const banks=slopes(root,material),clock=water(root);
 outcrops(root,material,banks);
 const structures=landmarks(root),rail=railway(root);
 const range=await terrain,woods=await woodlands(root,range);
 let lean=false;
 return {
  quality(q){lean=q.lean;},
  update(camera,lamps,time){
   clock.value=time;backdrop(camera);
   for(const mesh of banks){
    const b=mesh.geometry.boundingSphere;
    mesh.visible=camera.position.distanceToSquared(b.center)<((lean?1120:2300)+b.radius)**2;
   }
   for(const mesh of range){
    const b=mesh.geometry.boundingSphere;
    mesh.visible=camera.position.distanceToSquared(b.center)<((lean?5600:7900)+b.radius)**2;
   }
   structures(camera,lamps,lean,time);woods(camera,lean);rail(camera,time);
  }
 };
}
