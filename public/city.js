import {clearRoadFootprint,crossingLayout} from './road-layout.js';
import {barrierGeometry} from './barrier-geometry.js';
import * as THREE from 'three';
import {mergeGeometries} from './assets/BufferGeometryUtils.js';
import {roadX,roadHeading,hash01,getRouteSeed,roadPoint,LOOP_RADIUS,rampCenter,rampSlope,hasServiceRoad,serviceCenter,serviceRight,EXIT_START,separatedService} from './route.js';
export function urbanHighway(scene,asphalt){
 const root=new THREE.Group();scene.add(root);const chunks=new Map();let detail=1,ahead=9;
 const concrete=new THREE.MeshStandardMaterial({color:'#a69d8c',roughness:.92});
 const ground=new THREE.MeshStandardMaterial({color:'#777766',roughness:1});
 const paint=new THREE.MeshStandardMaterial({color:'#e5e0cd',roughness:.8});
 const yellow=new THREE.MeshStandardMaterial({color:'#e0b24b',roughness:.8});
 const steel=new THREE.MeshStandardMaterial({color:'#626e73',metalness:.6,roughness:.4});
 const c=document.createElement('canvas');c.width=256;c.height=512;const ctx=c.getContext('2d');ctx.fillStyle='#303e47';ctx.fillRect(0,0,256,512);
 for(let y=0;y<512;y+=16)for(let x=0;x<256;x+=16){ctx.fillStyle=(hash01(x+y*17,811)<.22)?'#c4b18a':'#5c7883';ctx.fillRect(x+2,y+2,11,10);}
 const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
 const glass=new THREE.MeshStandardMaterial({map:tex,color:'#a8bcc3',metalness:.5,roughness:.3});
 const brick=new THREE.MeshStandardMaterial({map:tex,color:'#b29981',roughness:.65});
 const glow=new THREE.MeshStandardMaterial({color:'#bdedce',emissive:'#49b687',emissiveIntensity:1.1});
 const foliage=document.createElement('canvas');foliage.width=256;foliage.height=384;const fc=foliage.getContext('2d');let rs=451;const fr=()=>{rs=(rs*1664525+1013904223)>>>0;return rs/4294967296;};
 function branch(x,y,length,angle,width,depth){const nx=x+Math.sin(angle)*length,ny=y-Math.cos(angle)*length;fc.strokeStyle='#67563c';fc.lineWidth=width;fc.beginPath();fc.moveTo(x,y);fc.lineTo(nx,ny);fc.stroke();if(depth){branch(nx,ny,length*.72,angle-.3-fr()*.2,width*.65,depth-1);branch(nx,ny,length*.72,angle+.3+fr()*.2,width*.65,depth-1);}else for(let j=0;j<90;j++){const a=fr()*6.28,r=Math.sqrt(fr())*27;fc.fillStyle='hsl('+(82+fr()*24)+' 28% '+(24+fr()*25)+'%)';fc.beginPath();fc.ellipse(nx+Math.cos(a)*r,ny+Math.sin(a)*r,1.5+fr()*3,1+fr()*2,a,0,6.28);fc.fill();}}
 branch(128,380,102,0,10,4);const foliageMap=new THREE.CanvasTexture(foliage);foliageMap.colorSpace=THREE.SRGBColorSpace;const leaf=new THREE.MeshStandardMaterial({map:foliageMap,alphaTest:.45,side:THREE.DoubleSide,roughness:1});const bark=new THREE.MeshStandardMaterial({color:'#6e5945',roughness:1});const water=new THREE.MeshStandardMaterial({color:'#426d78',roughness:.2,metalness:.45});const roof=new THREE.MeshStandardMaterial({color:'#899398',roughness:.7});
 const materials=[concrete,ground,paint,yellow,steel,glass,brick,glow,asphalt];
 function build(index){index=((index%52)+52)%52;const g=new THREE.Group(),buckets=new Map();const start=index*180;const district=Math.floor(hash01(Math.floor(index/3),92)*4);let seed=((index+10000)*7243)^getRouteSeed();const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 function add(geo,mat){const a=geo.attributes.position;for(let i=0;i<a.count;i++){const st=-a.getZ(i),p=roadPoint(st,a.getX(i)-roadX(st));a.setXYZ(i,p.x,a.getY(i),p.z);}geo.computeVertexNormals();if(!buckets.has(mat))buckets.set(mat,[]);buckets.get(mat).push(geo);}
 function cube(x,y,s,w,h,d,mat,angle=0){const geo=new THREE.BoxGeometry(w,h,d);if(mat===glass||mat===brick){const uv=geo.attributes.uv;for(let k=0;k<uv.count;k++)uv.setXY(k,uv.getX(k)*Math.max(w,d)/24,uv.getY(k)*h/50);}geo.rotateY(angle);geo.translate(roadX(s)+x,y,-s);add(geo,mat);}
 function strip(left,right,height,mat,offset=0){const pos=[],uv=[],ids=[];for(let i=0;i<=30;i++){const s=start+i*6;pos.push(roadX(s)+left,height,-s,roadX(s)+right,height,-s);uv.push(0,s*.15,1,s*.15);if(i<30){let a=i*2;ids.push(a,a+1,a+2,a+1,a+3,a+2);}}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(ids);geo.computeVertexNormals();add(geo,mat);}
 strip(-220,220,-.5,ground);strip(-30,8.8,0,asphalt);strip(-10.5,-8.6,.02,concrete);
 for(const x of [-29,-13,-7.9])strip(x,x+.12,.025,x===-7.9?yellow:paint);
 for(let st=start;st<start+180;st+=12)for(const x of [-4,0,4,-25,-21,-17])ribbon(x-.06,x+.06,.026,.026,paint,st+7,st+3);
 // Continuous swept road and barriers avoid protruding segment ends.
 function ribbon(left,right,y0,y1,mat,end=Infinity,begin=start){const pos=[],uv=[],ids=[];const origin=Math.max(start,begin),finish=Math.min(start+180,end);if(finish<=origin)return;const steps=Math.ceil((finish-origin)/3);for(let i=0;i<=steps;i++){const st=origin+(finish-origin)*i/steps;const l=typeof left==='function'?left(st):left,r=typeof right==='function'?right(st):right;pos.push(roadX(st)+l,y0,-st,roadX(st)+r,y1,-st);uv.push(0,st*.15,1,st*.15);if(i<steps){let n=i*2;ids.push(n,n+1,n+2,n+1,n+3,n+2);}}const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(ids);add(geo,mat);}
 function rail(center,end=start+180,begin=start){begin=Math.max(start,begin);end=Math.min(start+180,end);if(end<=begin)return;const geometry=barrierGeometry(center,begin,end);if(!buckets.has(concrete))buckets.set(concrete,[]);buckets.get(concrete).push(geometry);}

 rail(()=>-30);rail(()=>-9.6);
 // Only open the freeway edge where the slip road physically meets it.
 let run=null;for(let st=start;st<=start+180;st+=3){const closed=st<start+180&&(!hasServiceRoad(st)||separatedService(st));if(closed&&run===null)run=st;if(!closed&&run!==null){rail(()=>9,st,run);ribbon(7.94,8.06,.026,.026,paint,st,run);run=null;}}
 const serviceBegin=start<420?start:Math.max(start,EXIT_START),serviceEnd=start<420?Math.min(start+180,420):start+180;
 if(start<420||start+180>EXIT_START){ribbon(st=>Math.max(8.8,serviceCenter(st)-3.2),st=>serviceRight(st)+.2,.018,.018,asphalt,serviceEnd,serviceBegin);rail(st=>serviceRight(st)+.2*Math.min(1,(serviceRight(st)-9)/3),serviceEnd,serviceBegin);ribbon(st=>serviceRight(st)-1+.8*Math.min(1,(serviceRight(st)-9)/3),st=>serviceRight(st)-.88+.8*Math.min(1,(serviceRight(st)-9)/3),.03,.03,paint,serviceEnd,serviceBegin);
 let inner=null;for(let st=serviceBegin;st<=serviceEnd;st+=3){const separated=st<serviceEnd&&serviceCenter(st)-3>8.7;if(separated&&inner===null)inner=st;if(!separated&&inner!==null){rail(s=>serviceCenter(s)-3.2,st,inner);ribbon(s=>serviceCenter(s)-2.8,s=>serviceCenter(s)-2.68,.03,.03,paint,st,inner);inner=null;}}
 // A single-lane slip road has edge lines, not a dashed line through its center.
 }
 for(let st=start+10;st<start+180;st+=45){for(const side of [1,-1]){const x=side>0?(hasServiceRoad(st)?serviceRight(st)+3:10.5):-31.5;cube(x,5.4,st,.18,10.8,.18,steel);cube(x-side*1.6,10.7,st,3.4,.13,.18,steel);cube(x-side*3,10.6,st,1.1,.08,.4,paint);}}
 // Parking courtyard connected across the lap seam to the entrance slip road.
 if(index===51||index===0){for(let st=start+12;st<start+180;st+=12){if(st<65||st>9280){for(let x=35;x<=59;x+=3.4)cube(x,.04,st,.10,.025,6,paint);cube(47,.04,st+3,24,.025,.1,paint);}}}
 if(index===51){const st=9318;cube(73,2.3,st,17,4.6,26,brick);cube(63.9,2.2,st,.12,3.4,20,glass);cube(68,4.8,st,24,.35,30,roof);for(const ds of [-13,13])cube(64,2.4,st+ds,.3,4.8,.3,steel);cube(72,5.1,st,15,.3,24,steel);for(const ds of [-19,19]){cube(65,.5,st+ds,4,1,2,concrete);tree(66,st+ds,5);}for(const ds of [-7,0,7]){cube(65,.6,st+ds,1.4,.15,2.4,roof);cube(65,.3,st+ds,.25,.6,.25,steel);cube(63.8,.45,st+ds,.6,.15,2.4,bark);}cube(64,3.9,st, .15,.06,22,glow);}
 // Buildings sit along frontage roads with parking podiums and roof equipment.
 for(let n=0;n<Math.ceil((district===0?7:district===2?10:18)*detail);n++){const s=start+rnd()*180,side=n%2?1:-1;const x=side>0?(index<4||index>=49?110:40)+rnd()*170:-65-rnd()*150;const h=district===0?7+rnd()*18:district===2?8+rnd()*12:20+rnd()**2*130,w=13+rnd()*24,d=14+rnd()*30;
 if(!clearRoadFootprint(x,s,w+5,d+5,3)||Math.abs(s-(start+90))<28&&index>2&&hash01(index,44)<.23)continue;cube(x,h/2,s,w,h,d,n%3?glass:brick);cube(x,2,s,w+5,4,d+5,concrete);cube(x,h+1,s,w*.5,2,d*.45,steel);
 if(h>55){cube(x,h+5,s,w*.72,10,d*.72,glass);cube(x,h+11,s,w*.46,3,d*.46,roof);cube(x,h+18,s,.3,12,.3,steel);}
 if(district===2){for(let j=0;j<3;j++)cube(x-w/2+3+j*5,2,s-d/2-.15,3.5,4,.2,steel);}
 if(h>80){cube(x-w/2,h/2,s,.35,h,.35,glow);cube(x+w/2,h/2,s,.35,h,.35,glow);cube(x,h,s,w,.35,.35,glow);}
 }

 // Park strips, sound walls, local streets and industrial detail vary by district.
 function tree(x,st,h){for(let j=0;j<3;j++){const crown=new THREE.PlaneGeometry(h*.85,h);crown.rotateY(j*Math.PI/3);crown.translate(roadX(st)+x,h/2,-st);add(crown,leaf);}}
 for(let n=0;n<Math.ceil((district===0?36:14)*detail);n++){const st=start+8+rnd()*164;if((st>=450&&st<8800)||n%2===0)tree(n%2?15+rnd()*7:-36-rnd()*7,st,5+rnd()*5);}
 for(let st=start;st<start+180;st+=18){if(st>480&&st<8800)cube(22,-.04,st,1.5,.15,17,concrete);cube(-44,-.04,st,1.5,.15,17,concrete);}
 if(district===0&&index>3&&index<49){strip(72,112,-.3,water);for(let st=start;st<start+180;st+=24){tree(64,st,7+rnd()*4);cube(70,0,st,1,.7,24,concrete);cube(114,0,st,1,.7,24,concrete);}}
 if(district===2&&index>3&&index<49){for(let n=0;n<8;n++){const st=start+rnd()*180,x=48+rnd()*32;cube(x,1.3,st,2.5,2.6,12,n%2?brick:steel);cube(x,3.9,st,2.5,2.6,12,roof);}const st=start+100;cube(-74,18,st,1,36,1,steel);cube(-63,35,st,26,.7,.7,yellow);cube(-52,25,st,.12,20,.12,steel);}
 if(district===3){for(let st=start;st<start+180;st+=6)cube(-33,2,st,.4,4,5.9,brick);}
 // Roadside billboard structures, parking stalls and parked vehicles.
 if(index>2&&index<49&&hash01(index,35)>.55){const st=start+45;cube(21,5,st,.5,10,.5,steel);cube(21,10,st,9,3,.3,district===2?brick:glass);cube(21,8.4,st,10,.2,1,steel);}
 for(let n=0;n<Math.ceil(10*detail);n++){const st=start+10+n*16;cube(-58,.02,st,4,.03,.12,paint);if(rnd()>.3){cube(-59,.55,st+5,1.8,.8,4.3,n%2?steel:brick);cube(-59,1.1,st+5,1.5,.5,2.2,glass);}}

 if(index>2&&index<49)strip(24,32,-.1,asphalt);strip(-53,-45,-.1,asphalt);
 if(index>2&&hash01(index,44)<.23){
 const st=start+90,layout=crossingLayout(st),middle=(layout.left+layout.right)/2,width=layout.right-layout.left;
 cube(middle,(layout.deckBottom+layout.deckTop)/2,st,width,layout.deckTop-layout.deckBottom,16,concrete);
 cube(middle,layout.deckTop+.035,st,width,.07,14,asphalt);
 for(const ds of [-7.7,7.7])cube(middle,layout.deckTop+.55,st+ds,width,1.1,.4,concrete);
 for(const ds of [-5.8,5.8])cube(middle,layout.deckTop+.085,st+ds,width,.025,.12,paint);
 // Sloped earth approaches connect the deck to ground instead of ending in midair.
 function approach(inner,outer){const verts=[],uvs=[];for(const [x,y] of [[inner,layout.deckTop],[outer,-.1]])for(const ds of [-8,8]){verts.push(roadX(st+ds)+x,y,-st-ds);uvs.push(x*.1,ds*.1);}const surface=new THREE.BufferGeometry();surface.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));surface.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));surface.setIndex(inner<outer?[0,1,2,1,3,2]:[0,2,1,1,2,3]);add(surface,asphalt);for(const ds of [-8,8]){const p=[roadX(st+ds)+inner,layout.deckTop,-st-ds,roadX(st+ds)+outer,-.1,-st-ds,roadX(st+ds)+inner,-.5,-st-ds];const bank=new THREE.BufferGeometry();bank.setAttribute('position',new THREE.Float32BufferAttribute(p,3));bank.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,0,1],2));bank.setIndex(ds*(outer-inner)>0?[0,2,1]:[0,1,2]);add(bank,ground);}}
 approach(layout.left,layout.left-110);approach(layout.right,layout.right+110);
 for(const x of layout.supports){if(!clearRoadFootprint(x,st,2.4,4.5))throw Error('Bridge support overlaps road');cube(x,layout.deckBottom/2,st,2.4,layout.deckBottom,4.5,concrete);cube(x,layout.deckBottom-.35,st,5,.7,6,concrete);}
 }
 if(index>3&&index<49&&hash01(index,77)<.07){ // Fictional observation tower.
 const s=start+80,x=95;cube(x,44,s,5,88,5,concrete);const geo=new THREE.SphereGeometry(12,16,12);geo.translate(roadX(s)+x,94,-s);add(geo,glass);for(let y=87;y<103;y+=4){const ring=new THREE.TorusGeometry(Math.sqrt(Math.max(1,144-(y-94)**2)),.25,5,32);ring.rotateX(Math.PI/2);ring.translate(roadX(s)+x,y,-s);add(ring,glow);}
 }
 if(index%2===0||index===51){const s=start+125;if(index!==51){const right=hasServiceRoad(s)?serviceRight(s)+1.2:10.2;cube((right-10)/2,9.5,s,right+10,.3,.3,steel);for(const x of [-10,right])cube(x,4.75,s,.22,9.5,.22,steel);}else for(const x of [64,76])cube(x,5.2,s,.15,1.5,.15,steel);
 const c=document.createElement('canvas');c.width=1024;c.height=256;const ct=c.getContext('2d');ct.fillStyle='#144d3d';ct.fillRect(0,0,1024,256);ct.strokeStyle='#e5e9da';ct.lineWidth=7;ct.strokeRect(8,8,1008,240);ct.fillStyle='#fff';ct.textAlign='center';ct.font='48px Arial';ct.fillText(index===51?'NORTHLINE MEET / PARK & CRUISE':index===50?'EXIT RIGHT / NORTHLINE MEET':index===0?'FREEWAY ENTRANCE / MERGE LEFT':['RIVERSIDE PARKWAY / RIVER DISTRICT','DOWNTOWN / CENTRAL EXPRESSWAY','WAREHOUSE DISTRICT / EAST LOOP','UPTOWN / NORTH EXPRESSWAY'][district],512,95);ct.font='32px Arial';ct.fillText(index>=50?'MEET COURT     /     FREEWAY RE-ENTRY':index===0?'MERGE LEFT     /     THROUGH LANES':'THROUGH LANES     /     STAY ON THE LOOP',512,180);const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;const material=new THREE.MeshBasicMaterial({map});const sign=new THREE.Mesh(new THREE.BoxGeometry(13,2.6,.15),material);const sp=roadPoint(s,index===51?70:0);sign.position.set(sp.x,index===51?5.8:8,sp.z);sign.rotation.y=-s/LOOP_RADIUS;g.add(sign);g.userData.sign=sign;
 }
 for(const [material,geos] of buckets){const mesh=new THREE.Mesh(mergeGeometries(geos),material);mesh.receiveShadow=true;mesh.castShadow=material!==asphalt&&material!==ground;g.add(mesh);geos.forEach(x=>x.dispose());}root.add(g);return g;
 }
 function disposeChunk(g){root.remove(g);g.traverse(o=>{if(o.isMesh)o.geometry.dispose();});if(g.userData.sign){g.userData.sign.material.map.dispose();g.userData.sign.material.dispose();}}
 return {quality(p){detail=p.detail;ahead=p.chunks;this.reset();},reset(){for(const g of chunks.values())disposeChunk(g);chunks.clear();},update(distance){const index=Math.floor(distance/180);for(let i=index-2;i<=index+ahead;i++)if(!chunks.has(i))chunks.set(i,build(i));for(const [i,g]of chunks)if(i<index-2||i>index+ahead){disposeChunk(g);chunks.delete(i);}const p=roadPoint(distance),a=distance/LOOP_RADIUS;root.rotation.y=a;root.position.set(-p.x*Math.cos(a)-p.z*Math.sin(a),0,p.x*Math.sin(a)-p.z*Math.cos(a));}};
}
