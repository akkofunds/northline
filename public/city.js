import * as THREE from 'three';
import {mergeGeometries} from './assets/BufferGeometryUtils.js';
import {roadX,roadHeading} from './route.js';
export function urbanHighway(scene,asphalt){
 const root=new THREE.Group();scene.add(root);const chunks=new Map();
 const concrete=new THREE.MeshStandardMaterial({color:'#a69d8c',roughness:.92});
 const ground=new THREE.MeshStandardMaterial({color:'#777766',roughness:1});
 const paint=new THREE.MeshStandardMaterial({color:'#e5e0cd',roughness:.8});
 const yellow=new THREE.MeshStandardMaterial({color:'#e0b24b',roughness:.8});
 const steel=new THREE.MeshStandardMaterial({color:'#626e73',metalness:.6,roughness:.4});
 const c=document.createElement('canvas');c.width=256;c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='#303e47';ctx.fillRect(0,0,256,512);
 for(let y=0;y<512;y+=16)for(let x=0;x<256;x+=16){ctx.fillStyle=((x*7+y*3)%51<18)?'#c4b18a':'#5c7883';ctx.fillRect(x+2,y+2,11,10);}
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
 const glass=new THREE.MeshStandardMaterial({map:tex,color:'#a8bcc3',metalness:.5,roughness:.3});
 const brick=new THREE.MeshStandardMaterial({map:tex,color:'#b29981',roughness:.65});
 const glow=new THREE.MeshStandardMaterial({color:'#bdedce',emissive:'#49b687',emissiveIntensity:1.1});
 const materials=[concrete,ground,paint,yellow,steel,glass,brick,glow,asphalt];
 function build(index){const g=new THREE.Group(),buckets=new Map();const start=index*180;let seed=(index+10000)*7243;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 function add(geo,mat){if(!buckets.has(mat))buckets.set(mat,[]);buckets.get(mat).push(geo);}
 function cube(x,y,s,w,h,d,mat,angle=0){const geo=new THREE.BoxGeometry(w,h,d);geo.rotateY(angle);geo.translate(roadX(s)+x,y,-s);add(geo,mat);}
 function strip(left,right,height,mat,offset=0){const pos=[],uv=[],ids=[];for(let i=0;i<=30;i++){const s=start+i*6;pos.push(roadX(s)+left,height,-s,roadX(s)+right,height,-s);uv.push(0,s*.15,1,s*.15);if(i<30){let a=i*2;ids.push(a,a+1,a+2,a+1,a+3,a+2);}}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(ids);geo.computeVertexNormals();add(geo,mat);}
 strip(-220,220,-.5,ground);strip(-30,8.8,0,asphalt);strip(-10.5,-8.6,.02,concrete);
 for(const x of [-29,-11.5,-7.9,8])strip(x,x+.12,.025,x===-7.9?yellow:paint);
 for(let s=start;s<start+180;s+=12)for(const x of [-4,0,4,-25.5,-21.5,-17.5])cube(x,.035,s,.12,.025,4,paint,-roadHeading(s));
 for(let s=start;s<start+180;s+=6)for(const x of [-30,9,-9.6])cube(x,.43,s,.45,.85,6.2,concrete,-roadHeading(s));
 for(let s=start+10;s<start+180;s+=45){for(const x of [10.5,-31.5]){cube(x,5.4,s,.18,10.8,.18,steel);cube(x+(x>0?-1.6:1.6),10.7,s,3.4,.13,.18,steel);cube(x+(x>0?-3:3),10.6,s,1.1,.08,.4,paint);}}
 // Buildings sit along frontage roads with parking podiums and roof equipment.
 for(let n=0;n<16;n++){const s=start+rnd()*180,side=n%2?1:-1;const x=side>0?40+rnd()*170:-65-rnd()*150;const h=12+rnd()**2*115,w=13+rnd()*20,d=14+rnd()*23;
 cube(x,h/2,s,w,h,d,n%3?glass:brick);cube(x,2,s,w+5,4,d+5,concrete);cube(x,h+1,s,w*.5,2,d*.45,steel);
 if(h>80){cube(x-w/2,h/2,s,.35,h,.35,glow);cube(x+w/2,h/2,s,.35,h,.35,glow);cube(x,h,s,w,.35,.35,glow);}
 }
 strip(24,32,-.1,asphalt);strip(-53,-45,-.1,asphalt);
 if(index%4===2){ // Elevated crossing freeway, pillars, and an arcing flyover.
 const s=start+90;cube(-5,6.3,s,300,.8,14,concrete,.18);cube(-5,6.75,s,300,.1,12,asphalt,.18);
 for(let x=-120;x<150;x+=35)if(x>12||x<-33)cube(x,3,s,2,6,3,concrete);
 for(let j=0;j<25;j++){const t=j/24,st=start-30+t*260,x=18+95*Math.sin(t*1.5),y=1+t*9;cube(x,y,st,7,.6,12,concrete,-.4);if(j%5===0)cube(x,y/2,st,1.4,y,1.4,concrete);}
 }
 if(index%6===1){ // Reunion-inspired observation tower, fictional placement.
 const s=start+80,x=95;cube(x,44,s,5,88,5,concrete);const geo=new THREE.SphereGeometry(12,16,12);geo.translate(roadX(s)+x,94,-s);add(geo,glass);for(let y=87;y<103;y+=4){const ring=new THREE.TorusGeometry(Math.sqrt(Math.max(1,144-(y-94)**2)),.25,5,32);ring.rotateX(Math.PI/2);ring.translate(roadX(s)+x,y,-s);add(ring,glow);}
 }
 if(index%2===0){const s=start+125;cube(0,9.5,s,20,.25,.25,steel);for(const x of [-9,9])cube(x,4.7,s,.22,9.4,.22,steel);
 const c=document.createElement('canvas');c.width=1024;c.height=256;const ct=c.getContext('2d');ct.fillStyle='#144d3d';ct.fillRect(0,0,1024,256);ct.strokeStyle='#e5e9da';ct.lineWidth=7;ct.strokeRect(8,8,1008,240);ct.fillStyle='#fff';ct.textAlign='center';ct.font='48px Arial';ct.fillText(['DOWNTOWN  /  CENTRAL EXPWY','NORTH 75  /  UPTOWN','DEEP ELLUM  /  EAST DALLAS'][Math.abs(index/2)%3],512,95);ct.font='32px Arial';ct.fillText('THROUGH LANES     ↓     ↓     EXIT ½ MILE',512,180);const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;const material=new THREE.MeshBasicMaterial({map});const sign=new THREE.Mesh(new THREE.BoxGeometry(13,2.6,.15),material);sign.position.set(roadX(s),8,-s);g.add(sign);g.userData.sign=sign;
 }
 for(const [material,geos] of buckets){const mesh=new THREE.Mesh(mergeGeometries(geos),material);mesh.receiveShadow=true;mesh.castShadow=material!==asphalt&&material!==ground;g.add(mesh);geos.forEach(x=>x.dispose());}root.add(g);return g;
 }
 return {update(distance){const index=Math.floor(distance/180);for(let i=index-2;i<=index+9;i++)if(!chunks.has(i))chunks.set(i,build(i));for(const [i,g]of chunks)if(i<index-2||i>index+9){root.remove(g);g.traverse(o=>{if(o.isMesh)o.geometry.dispose();});if(g.userData.sign){g.userData.sign.material.map.dispose();g.userData.sign.material.dispose();}chunks.delete(i);}root.position.set(-roadX(distance),0,distance);}};
}
