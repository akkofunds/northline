import {passWalls} from './pass-walls.js';
import {valleyLines} from './valley-lines.js';
import * as T from 'three';
import {mountainSurface,setElevation,heightGLSL} from './mountain.js';
import {crossings} from './alpine-crossings.js';
import {roadKit} from './road-kit.js';
import {railway} from './alpine-rail.js';
import {woodlands} from './alpine-forest.js';
import {GRAND,deckPoint} from './track.js';
import {LOWER_LAKE,RESERVOIR} from './grand-loop.js';
import {landscape,outcropField} from './landscape.js';
import {surface,massif,slopes} from './alpine-terrain.js';
import {noise} from './night-materials.js';
import {landmarks} from './grand-landmarks.js';

const start=GRAND.start;
function water(root,land){
 const mat=new T.MeshStandardMaterial({color:0x087c84,roughness:.29,metalness:.12,side:T.DoubleSide});
 const clock={value:0};
 mat.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,land);
  shader.uniforms.ripples={value:noise()};shader.uniforms.elapsed=clock;
  shader.vertexShader='varying vec3 vSea;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\nvSea=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader=heightGLSL+'varying vec3 vSea; uniform sampler2D ripples; uniform float elapsed;\n'+shader.fragmentShader
   .replace('#include <normal_fragment_maps>',`
    vec2 p=vSea.xz*.026;
    vec2 wave=texture2D(ripples,p*vec2(.6,2.1)+.01*elapsed).rg
             +texture2D(ripples,p.yx*vec2(.55,1.4)-.014*elapsed).gr-1.;
    vec2 chop=texture2D(ripples,p*vec2(.048,.17)+.002*elapsed).ga-.5;
    normal=normalize(normal+mat3(viewMatrix)*vec3(wave.x+.25*chop.x,0.,wave.y+.44*chop.y)*.26);
   `).replace('#include <opaque_fragment>',`
    // Fine waves smear the skyline across the glacial silt. Limit
    // specular highlights on the lower lake at shallow viewing angles.
    float facing=abs(dot(normal,normalize(vViewPosition)));
    float glint=pow(1.-clamp(facing,0.,1.),4.);
    float basin=texture2D(ripples,p*.009).a;
    vec3 body=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse;
    vec3 depth=body*mix(vec3(.3,.58,.83),vec3(.85,1.41,1.5),basin);
    vec3 sheen=reflectedLight.indirectSpecular+reflectedLight.directSpecular;
    // Estimate the reflected skyline on the same terrain as the road.
    // The mip level grows with distance and ripples break up the reflection.
    vec3 direction=reflect(normalize(vSea-cameraPosition),
      normalize(vec3(wave.x*.064,1.,wave.y*.064)));
    float land=0.;
    for(int j=0;j<8;j++){
     float reach=53.*exp2(float(j));
     vec3 ray=vSea+direction*reach;
     float height=(groundY(ray.xz,float(j)*.63)-ray.y)/reach;
     land=max(land,smoothstep(-.028,.042,height)*(1.-float(j)*.076));
    }
    float ripple=pow(1.-min(1.,abs(chop.x+wave.x*.4)),5.);
    vec3 mirror=mix(vec3(.85,1.21,1.68),vec3(.043,.16,.24),land);
    outgoingLight=depth*(.84-glint*.63)+min(sheen,vec3(.9))*vec3(.29,.53,.68)*(1.-.78*land)
     +glint*body.g*mirror*(1.37+.49*chop.x+.42*ripple);
    #include <opaque_fragment>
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
 const [material,stone,hardware,kit]=await Promise.all([surface(),mountainSurface(),roadKit(root),landscape()]);
 material.userData.schist=kit.stone;
 const terrain=massif(root,stone);
 valleyLines(root);
 const banks=slopes(root,material),clock=water(root,stone.userData.land);
 banks.push(...passWalls(root,material.userData.stone));
 const crags=outcropField(root,kit);
 const structures=landmarks(root,kit),rail=railway(root),bridges=crossings(root);
 let max=false;
 const {chunks:range,survey,terrainRange}=await terrain,woods=await woodlands(root,range,kit);
 setElevation(stone.userData.land,survey);
 let lean=false;
 return {
  survey,
  quality(q){lean=q.lean;max=q.reflections>=512;},
  update(camera,lamps,time,s=start){
   clock.value=time;terrainRange(camera,lean);hardware(s-start,lean);crags(s-start,lean);
   for(const mesh of banks){
    const b=mesh.geometry.boundingSphere;
    mesh.visible=camera.position.distanceToSquared(b.center)<((lean?1120:2300)+b.radius)**2;
   }
   structures(camera,lamps,lean,time);woods(camera,lean,s,max);rail(camera,time);bridges(camera,lamps,lean);
  }
 };
}
