import * as THREE from './assets/three.module.js';
import {LOOP_RADIUS} from './route.js';
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
export function alpineHeight(r,a){
 const coast=1300+Math.sin(a*5)*25+Math.sin(a*11)*12;
 if(r<1410)return -11+10.4*smooth(coast,1410,r);
 if(r<1710)return -.6;
 const rise=smooth(1710,2900,r),ridge=.48+.25*Math.sin(a*7+.6)+.16*Math.sin(a*13-1)+.11*Math.cos(a*23);
 const peaks=480+1100*Math.abs(ridge)+240*Math.sin(r*.002+a*4);
 const rock=55*Math.sin(r*.019+a*37)+22*Math.sin(r*.047-a*61);
 return -.6+rise*(peaks+rock)*(.72+.28*Math.sin(r*.0015));
}
export function alpineGeometry(radial=100,angular=192){
 const pos=[],colors=[],indices=[],c=new THREE.Color();
 for(let j=0;j<=radial;j++){const r=900+(6500-900)*j/radial;for(let i=0;i<=angular;i++){const a=i/angular*Math.PI*2,y=alpineHeight(r,a);pos.push(LOOP_RADIUS-r*Math.cos(a),y,-r*Math.sin(a));
 const rock=smooth(160,560,y),snow=smooth(680+Math.sin(a*17)*120,1040+Math.sin(a*9)*90,y);c.set('#536747').lerp(new THREE.Color('#727d7b'),rock).lerp(new THREE.Color('#e6edef'),snow);c.multiplyScalar(.88+.12*Math.sin(a*31+r*.021));colors.push(c.r,c.g,c.b);
 if(j<radial&&i<angular){const k=j*(angular+1)+i;indices.push(k,k+1,k+angular+1,k+1,k+angular+2,k+angular+1);}}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.setIndex(indices);g.computeVertexNormals();return g;
}
export function alpineLandscape(root){
 const mountainMaterial=new THREE.MeshLambertMaterial({vertexColors:true});
 mountainMaterial.onBeforeCompile=shader=>{
 shader.vertexShader='varying vec3 alpinePos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nalpinePos=position;');
 shader.fragmentShader='varying vec3 alpinePos;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat grain=sin(alpinePos.x*.21+sin(alpinePos.z*.13)*2.)*sin(alpinePos.y*.3+alpinePos.z*.19);float strata=sin(alpinePos.y*.09+sin(alpinePos.x*.008)*4.+alpinePos.z*.02);diffuseColor.rgb*=.9+grain*.055+strata*.09;');
 };const terrain=new THREE.Mesh(alpineGeometry(),mountainMaterial);root.add(terrain);
 const lakeMaterial=new THREE.MeshPhongMaterial({color:'#246d78',specular:'#b5d7db',shininess:85,transparent:false});
 lakeMaterial.onBeforeCompile=shader=>{shader.uniforms.lakeTime={value:0};lakeMaterial.userData.shader=shader;shader.vertexShader='varying vec3 lakePosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlakePosition=position;');shader.fragmentShader='uniform float lakeTime;varying vec3 lakePosition;\n'+shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(normal+vec3(sin(lakePosition.x*.085+lakeTime*.5)*.065,cos(lakePosition.y*.11+lakeTime*.35)*.05,0.));');};
 const lake=new THREE.Mesh(new THREE.CircleGeometry(1390,128),lakeMaterial);lake.rotation.x=-Math.PI/2;lake.position.set(LOOP_RADIUS,-6,0);root.add(lake);
 // Low altitude wisps use a few soft sheets, no fullscreen volumetric passes.
 const canvas=document.createElement('canvas');canvas.width=128;canvas.height=64;const ctx=canvas.getContext('2d'),grad=ctx.createRadialGradient(64,32,0,64,32,64);grad.addColorStop(0,'rgba(218,233,236,.22)');grad.addColorStop(1,'rgba(218,233,236,0)');ctx.fillStyle=grad;ctx.fillRect(0,0,128,64);const mistMat=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:true});const wisps=[];
 for(let i=0;i<8;i++){const a=i*Math.PI/4,m=new THREE.Mesh(new THREE.PlaneGeometry(900,95),mistMat);m.position.set(LOOP_RADIUS+Math.cos(a)*750,32+i%3*13,Math.sin(a)*750);m.rotation.y=-a;root.add(m);wisps.push(m);}
 return {quality(p){wisps.forEach((m,i)=>m.visible=p.shadows||i%2===0);},update(time){if(lakeMaterial.userData.shader)lakeMaterial.userData.shader.uniforms.lakeTime.value=time;}};
}
