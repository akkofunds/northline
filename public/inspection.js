import * as THREE from 'three';
import {urbanHighway} from './city.js';
import {RallyTraffic} from './rally-traffic.js';
import {setRouteSeed,hash01,serviceCenter,relativePoint} from './route.js';
const renderer=new THREE.WebGLRenderer({antialias:true});renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(1);document.body.append(renderer.domElement);
const scene=new THREE.Scene();scene.background=new THREE.Color('#9bafba');scene.add(new THREE.HemisphereLight('#ffffff','#68716b',2));const light=new THREE.DirectionalLight('#fff1db',2);light.position.set(-20,40,15);scene.add(light);
const camera=new THREE.PerspectiveCamera(55,innerWidth/innerHeight,.1,2000),traffic=new RallyTraffic(scene,1),car={mesh:new THREE.Group(),z:0,x:0,speed:0,color:1,model:0,braking:false};scene.add(car.mesh);
let seed=1;while(true){setRouteSeed(seed);if(hash01(50,44)<.23)break;seed++;}
const cityScene=new THREE.Group();scene.add(cityScene);const city=urbanHighway(cityScene,new THREE.MeshStandardMaterial({color:'#50585e',roughness:.95}));city.quality({detail:.35,chunks:3});
let side=false;const select=document.getElementById('scene'),result=document.getElementById('result');
function view(){const lamp=select.value==='lamp';cityScene.visible=!lamp;car.mesh.visible=lamp;const s=select.value==='entry'?340:select.value==='exit'?8990:9090;city.update(s);if(lamp){camera.position.set(side?3:0,1.3,6);camera.lookAt(0,.9,0);}else{const x=serviceCenter(s);camera.position.set(x+(side?30:2),side?35:2.3,side?25:12);const p=relativePoint(s+35,serviceCenter(s+35),s);camera.lookAt(p.x,side?0:1,p.z);}result.textContent=lamp?(car.braking?'Braking — both source lens surfaces illuminated':'Running lights — dim red lenses'):`Route ${s} m · seed ${seed}`;}
select.onchange=view;document.getElementById('side').onclick=()=>{side=!side;view();};document.getElementById('brake').onclick=()=>{car.braking=!car.braking;document.getElementById('brake').textContent=car.braking?'Release brakes':'Apply brakes';view();};
await traffic.load();view();function frame(){requestAnimationFrame(frame);traffic.update([car],0);renderer.render(scene,camera);}frame();
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
