import * as THREE from 'three';
import {RGBELoader} from './assets/RGBELoader.js';
export function lighting(scene,renderer,sun){
 const sky=new THREE.Mesh(new THREE.SphereGeometry(10000,32,20),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{top:{value:new THREE.Color('#527ca1')},horizon:{value:new THREE.Color('#e8cdae')}},vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 v;uniform vec3 top;uniform vec3 horizon;void main(){float h=normalize(v).y;vec3 col=mix(horizon,top,pow(max(h,0.),.4));float sun=pow(max(dot(normalize(v),normalize(vec3(-.7,.22,-1.))),0.),550.);col+=vec3(1.,.68,.32)*sun*2.;gl_FragColor=vec4(col,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}'}));scene.add(sky);
 new RGBELoader().load('./assets/sunset.hdr',texture=>{texture.mapping=THREE.EquirectangularReflectionMapping;const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromEquirectangular(texture).texture;scene.environmentIntensity=1.05;texture.dispose();pmrem.dispose();});
 return mode=>{const day=mode==='day';sun.color.set(day?'#fff4df':'#fff0d9');sun.intensity=day?2.6:2.1;sun.position.set(-55,day?90:65,-65);scene.fog.color.set(day?'#bccbd4':'#b9cdd4');sky.material.uniforms.top.value.set(day?'#6797c4':'#5989af');sky.material.uniforms.horizon.value.set(day?'#cbd8dc':'#cfdee1');renderer.toneMappingExposure=day?1:.95;};
}
function seeded(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}
export function forest(group){
 const rnd=seeded(173);const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const ctx=canvas.getContext('2d');
 function branch(x,y,len,a,width,depth){const nx=x+Math.sin(a)*len,ny=y-Math.cos(a)*len;ctx.strokeStyle='#665f48';ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(nx,ny);ctx.stroke();if(depth>0){branch(nx,ny,len*.7,Math.max(-1.1,a-.24-rnd()*.2),width*.67,depth-1);branch(nx,ny,len*.68,Math.min(1.1,a+.24+rnd()*.2),width*.67,depth-1);}else{for(let i=0;i<90;i++){const r=Math.sqrt(rnd())*52,ang=rnd()*Math.PI*2;const l=24+rnd()*24;ctx.fillStyle=`hsl(${80+rnd()*22} 28% ${l}%)`;ctx.beginPath();ctx.ellipse(nx+Math.cos(ang)*r,ny+Math.sin(ang)*r*.65,2+rnd()*5,1+rnd()*3,rnd()*6,0,Math.PI*2);ctx.fill();}}}
 branch(256,510,150,0,15,5);const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
 const material=new THREE.MeshStandardMaterial({map:texture,alphaTest:.45,side:THREE.DoubleSide,roughness:1,emissive:'#63734a',emissiveIntensity:.18});
 const count=780;const trees=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),material,count*3);trees.castShadow=true;trees.receiveShadow=true;const d=new THREE.Object3D();
 for(let i=0;i<count;i++){const side=i%2?1:-1;const z=i<320?-Math.floor(i/2)*14:-rnd()*2200;const x=side>0?15+rnd()*44:-37-rnd()*65;const h=9+rnd()*10;for(let j=0;j<3;j++){d.position.set(x,h/2,z);d.scale.set(h*.85,h,1);d.rotation.set(0,j*Math.PI/3+rnd()*.2,0);d.updateMatrix();trees.setMatrixAt(i*3+j,d.matrix);trees.setColorAt(i*3+j,new THREE.Color().setHSL(.22+rnd()*.06,.12,.65+rnd()*.3));}}
 group.add(trees);
}
export function terrain(scene){
 const geo=new THREE.PlaneGeometry(1900,2600,180,180);geo.rotateX(-Math.PI/2);const p=geo.attributes.position,colors=[];
 for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i)-1000;let y=-.4;
 if(x<-65){const ramp=Math.min(1,(-x-65)/180);y+=ramp*(12+Math.pow(Math.sin(x*.009+z*.0017),2)*65+Math.sin(z*.007)*12+Math.sin(x*.025+z*.014)*7);}
 if(x>65)y=-1.5-Math.min(4,(x-65)/15);p.setXYZ(i,x,y,z);const color=new THREE.Color();color.setHSL(.21+Math.sin(x*.01+z*.02)*.015,.17,y>65?.2:.15+Math.sin(x*.04+z*.05)*.02);colors.push(color.r,color.g,color.b);}
 geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geo.computeVertexNormals();const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));mesh.receiveShadow=true;scene.add(mesh);
}
