import {bloomSource} from './material-patch.js';
import * as THREE from 'three';
import {SECTORS,sectorAt,CROSSINGS} from './grand-loop.js';
import {ROAD,TUNNELS,basis,deckPoint,frame,isCovered} from './track.js';

export const inGallery=(road,metres)=>road===ROAD.downtown&&metres>=245&&metres<=545;

function texture(w,h,draw){
 const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
 const c=canvas.getContext('2d');draw(c);
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=8;
 return map;
}

const districts={
 'BAYSHORE LINE':['湾岸線','B','Bayshore'], 'BAYSHORE':['湾岸線','B','Bayshore'],
 'INNER RING':['都心環状線','C1','Inner Ring'], 'SKYLINE':['新宿方面','4','Skyline'],
 'WESTPORT':['西埠頭','11','Westport'],'MIDTOWN':['六本木','3','Midtown'],
 'DOWNTOWN':['銀座','C1','Downtown'],'RIVERSIDE':['隅田川','6','Riverside'],
 'EAST BAY':['有明','B','East Bay'],'HARBOR':['芝浦','11','Harbor'],
 'AIRPORT':['羽田空港','1','Airport'],'UPTOWN':['上野','1','Uptown'],
 'PARKING':['休憩所','P','Parking'],'PARKING AREA':['休憩所','P','Parking']
};
export function directionMap(label,sub,turn,area=null){
 const name=label.replace(/^CITY · /,'').toUpperCase();
 const [jp,id,en]=area||districts[name]||['首都高速','首',name];
 return texture(1024,384,c=>{
  c.fillStyle='#026345';c.fillRect(0,0,1024,384);
  c.strokeStyle=c.fillStyle='#ecffef';c.lineWidth=8;c.strokeRect(12,12,1000,360);
  c.textAlign='center';c.textBaseline='middle';
  const text=(s,x,y,h,w)=>{c.font='bold '+h+'px "Yu Gothic",sans-serif';c.fillText(s,x,y,w);};
  c.beginPath();c.arc(122,119,77,0,7);c.stroke();text(id,122,126,86,130);
  text(jp,502,118,118,525);text(en,502,239,69,528);
  c.save();c.translate(895,188);c.rotate(turn==='right'?Math.PI*.23:turn==='left'?-.72:0);
  c.beginPath();c.moveTo(0,-120);c.lineTo(86,-15);c.lineTo(28,-15);c.lineTo(28,126);
  c.lineTo(-28,126);c.lineTo(-28,-15);c.lineTo(-86,-15);c.closePath();c.fill();c.restore();
  if(sub.startsWith('EXIT')){c.fillRect(39,247,168,86);c.fillStyle='#01634f';text('出口',123,293,58,148);c.fillStyle='#fff';}
  text(sub==='NO HESI'?'TOKYO  EXPRESSWAY':sub,502,326,37,483);
 });
}

// One mesh per surface type. Only copy nearby instances into the draw list
// when the viewer moves a few metres. Skip sound screens across the water.
export function expressway(scene){
 const root=new THREE.Group();root.name='Tokyo Expressway';scene.add(root);
 const cube=new THREE.BoxGeometry(),panel=new THREE.PlaneGeometry();
 const surfaces=new Map();
 function register(key,geometry,mat,range=440,power){
  if(power||key==='light')bloomSource(mat);
  surfaces.set(key,{geometry,mat,range,power,count:0,cells:new Map()});
 }
 function print(key,map,power,range=480,geometry=panel,cut=0){
  register(key,geometry,new THREE.MeshStandardMaterial({map,emissive:0xffffff,emissiveMap:map,
   roughness:.49,side:THREE.DoubleSide,alphaTest:cut}),range,power);
 }
 register('steel',cube,new THREE.MeshStandardMaterial({roughness:.48,metalness:.25,emissive:0x13161e}));
 register('light',cube,new THREE.MeshBasicMaterial({color:new THREE.Color(2.8,2.8,2.8),toneMapped:false}),660);
 for(const [key,dir] of [['left',-1],['right',1]]){
  print(key,texture(512,128,c=>{
   c.fillStyle='#f5f1db';c.fillRect(0,0,512,128);c.fillStyle='#df2913';
   for(let j=-1;j<4;j++){
    const x=j*171;c.beginPath();c.moveTo(x,0);c.lineTo(x+90,0);c.lineTo(x+90+dir*62,64);
    c.lineTo(x+90,128);c.lineTo(x,128);c.lineTo(x+dir*62,64);c.fill();
   }
   c.fillStyle='#190e1c2b';for(let y=0;y<128;y+=4)c.fillRect(0,y,512,1);
  }),.72,280);
 }
 print('mesh',texture(512,256,c=>{
  c.strokeStyle='#64737c';c.lineWidth=2;
  for(let x=-256;x<780;x+=12){c.beginPath();c.moveTo(x,0);c.lineTo(x-256,256);c.moveTo(x,0);c.lineTo(x+256,256);c.stroke();}
  c.fillStyle='#96a5ad';for(const y of [0,125,249])c.fillRect(0,y,512,7);
  c.fillRect(0,0,7,256);c.fillRect(505,0,7,256);
 }),.1,360,panel,.24);
 print('panel',texture(768,384,c=>{
  const g=c.createLinearGradient(0,0,0,384);g.addColorStop(0,'#333c48');g.addColorStop(.48,'#8a8581');g.addColorStop(1,'#525664');
  c.fillStyle=g;c.fillRect(0,0,768,384);
  for(let i=0;i<12000;i++){c.fillStyle='rgba(4,2,0,'+(i%5*.019)+')';c.fillRect(i*719%769,i*i*329%383,1+i%4,1+i%7);}
  c.fillStyle='#2e353e';for(let y=0;y<=384;y+=48)c.fillRect(0,y,768,3);
  c.fillRect(0,0,8,384);
  for(let x=12;x<768;x+=26)for(let y=8;y<384;y+=12)c.fillRect(x,y,7,3);
 }),.29,420);
 print('hazard',texture(256,256,c=>{
  c.fillStyle='#ffca43';c.fillRect(0,0,256,256);c.lineWidth=39;c.strokeStyle='#df3020';
  for(let y=-120;y<380;y+=116){c.beginPath();c.moveTo(0,y+110);c.lineTo(128,y);c.lineTo(256,y+110);c.stroke();}
 }),.65,315,cube);
 SECTORS.forEach(area=>print(area.name,directionMap(area.name,'TOKYO GRAND LOOP','up',[area.jp,'G',area.name.toUpperCase()]),.81));
 const R=new THREE.Vector3(),U=new THREE.Vector3(),F=new THREE.Vector3(),P=new THREE.Vector3();
 function put(key,s,x,y,w,h,d=1,turn=0,colour=0xffffff){
  const {r,u,f}=basis(s),p=deckPoint(s,x,y);
  const matrix=new THREE.Matrix4().makeBasis(R.fromArray(r),U.fromArray(u),F.fromArray(f).negate());
  if(turn)matrix.multiply(new THREE.Matrix4().makeRotationY(turn));
  matrix.scale(P.set(w,h,d)).setPosition(p.x,p.y,p.z);
  const entry=surfaces.get(key),cell=Math.floor(p.x/150)*1000+Math.floor(p.z/150);
  if(!entry.cells.has(cell))entry.cells.set(cell,[]);
  entry.cells.get(cell).push({matrix,colour,x:p.x,z:p.z});entry.count++;
 }
 const gray=0x737c83,amber=0xff9e38,ice=0xbfefff;
 function portal(s,type){
  const left=-7.19,right=8.71;
  for(const x of [left,right]){
   put('steel',s,x,3.99,.29,6.3,.38,0,gray);
   put('hazard',s,x,1.67,.55,1.17,.57);
  }
  put('steel',s,(left+right)/2,7.02,right-left+.45,.49,.41,0,gray);
  put(type,s-.32,.3,6.93,7.75,2.91);
  for(let i=-1;i<=1;i++)put('light',s-.91,.31+i*2.03,5.44,1.41,.063,.24,0,ice);
 }
 const loop=ROAD.grand;
 for(let s=615;s<loop.length;s+=1570){
  if(isCovered(loop.index,s))continue;
  portal(loop.start+s,sectorAt(s+620).name);
 }
 // Portal cable trays, inspection lights and horizontal wall strips.
 for(const t of TUNNELS)if(t.road===loop.index)for(let l=t.from+4;l<t.to;l+=8){
  const s=loop.start+l;
  for(const n of [-1,1]){
   const x=n<0?-7.44:8.95;
   for(const y of [2.93,3.12,4.91])put('steel',s,x,y,.13,.09,8.16,0,0x544039);
   put('light',s,x-n*.24,4.69,.14,.14,3.62,0,0xff942e);
   put('light',s,x-n*.28,1.34,.11,.11,.84,0,0xffc792);
  }
 }
 for(let l=0;l<loop.length;l+=8){
   if(isCovered(loop.index,l))continue;
   const s=loop.start+l,f=frame(s);
   const style=sectorAt(l).style,bay=style==='bay',urban=style==='city'||style==='port';
   const direct=f.k>0?1:-1;
   const outer=direct===1?-6.93:8.4;
   if(Math.abs(f.k)>.00126){
    put(direct>0?'right':'left',s,outer,.66,5.59,.74,1,direct*Math.PI/2);
    put('light',s,outer,1.24,.13,.13,.22,0,amber);
   }
   if(urban&&!CROSSINGS.some(([a,b])=>l>=a&&l<=b)&&Math.floor(l/235)%4!==0){
    const n=Math.floor(l/350)%2?1:-1;
    const x=n>0?8.77:-7.27;
    put(Math.floor(l/450)%3?'mesh':'panel',s,x,2.33,8.07,2.54,1,-n*Math.PI/2);
    put('steel',s,x,2.32,.12,2.59,.12,0,gray);
    put('steel',s,x,3.64,.1,.1,8.08,0,gray);
   }
   if(l%24===0)for(const x of [-6.88,8.36])put('light',s,x,.76,.1,.13,.39,0,bay?ice:amber);
 }
 for(const [a,b] of CROSSINGS)for(let l=a;l<b;l+=6)for(const x of [-7.21,8.74]){
  put('light',loop.start+l,x,1.23,.095,.095,6.08,0,0x7fc9ff);
 }
 const colour=new THREE.Color(),last=new THREE.Vector3(Infinity,0,0);
 for(const [key,s] of surfaces){
  if(!s.count){surfaces.delete(key);continue;}
  const mesh=s.mesh=new THREE.InstancedMesh(s.geometry,s.mat,s.count);
  mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0,colour);mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);mesh.count=0;root.add(mesh);
 }
 return function update(camera,level,range){
  const p=camera.position,move=last.distanceToSquared(p)>100;
  for(const {cells,mesh,mat,power,range:limit} of surfaces.values()){
   if(power)mat.emissiveIntensity=power*(.1+.9*level);
   if(!move)continue;
   const r=Math.min(limit,range);let count=0;
   for(let a=Math.floor((p.x-r)/150);a<=Math.floor((p.x+r)/150);a++)
    for(let b=Math.floor((p.z-r)/150);b<=Math.floor((p.z+r)/150);b++)
     for(const obj of cells.get(a*1000+b)||[]){
      if((obj.x-p.x)**2+(obj.z-p.z)**2>r*r)continue;
      mesh.setMatrixAt(count,obj.matrix);mesh.setColorAt(count++,colour.set(obj.colour));
     }
   mesh.count=count;mesh.visible=count>0;
   if(count)for(const attribute of [mesh.instanceMatrix,mesh.instanceColor]){
    attribute.clearUpdateRanges();attribute.addUpdateRange(0,count*attribute.itemSize);attribute.needsUpdate=true;
   }
  }
  if(move)last.copy(p);
 };
}
