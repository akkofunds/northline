import {bloomSource} from './material-patch.js';
import * as THREE from 'three';
import {SECTORS} from './grand-loop.js';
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
 const root=new THREE.Group();root.name='Pass furniture';scene.add(root);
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
 register('light',cube,new THREE.MeshBasicMaterial({color:new THREE.Color(2.8,2.8,2.8),toneMapped:false}),470);
 register('metal',cube,new THREE.MeshStandardMaterial({color:0x92989f,metalness:.56,roughness:.47}),245);
 register('white',cube,new THREE.MeshLambertMaterial(),325);
 register('glint',cube,new THREE.MeshBasicMaterial(),230);
 for(const [key,n] of [['left',-1],['right',1]]){
  print(key,texture(256,288,c=>{
   c.fillStyle='#f6f7f3';c.fillRect(0,0,256,288);
   c.translate(128,144);c.scale(n,1);
   c.fillStyle='#152029';c.beginPath();
   c.moveTo(-96,-140);c.lineTo(-3,-140);c.lineTo(108,0);c.lineTo(-3,140);c.lineTo(-96,140);c.lineTo(15,0);c.fill();
  }),.3,280);
 }
 for(const [i,area] of SECTORS.entries()){
  print(area.name,texture(768,246,c=>{
   c.fillStyle='#1251a1';c.fillRect(0,0,768,246);
   c.strokeStyle=c.fillStyle='#fafaf7';c.lineWidth=9;c.strokeRect(9,9,750,228);
   c.fillStyle='#e42c27';c.fillRect(36,42,97,97);
   c.fillStyle='#fff';c.fillRect(50,79,69,22);c.fillRect(74,56,22,69);
   c.font='bold 86px Arial';c.fillText(area.name,166,119,546);
   c.font='bold 37px Arial';c.fillText('ALPENPASS    /    '+String(i+1).padStart(2,'0'),169,192);
  }),.25,330);
 }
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
 const loop=ROAD.grand;
 for(const t of TUNNELS)if(t.road===loop.index)for(let l=t.from+4;l<t.to;l+=8){
  for(const n of [-1,1]){
   const x=n<0?-7.38:8.89;
   put('light',loop.start+l,x,4.8,.15,.16,3.9,0,0xffb779);
   put('light',loop.start+l,x-n*.27,1.35,.1,.087,.6,0,0xffd39d);
  }
 }
 for(const area of SECTORS){
  const s=loop.start+area.start+(area.start?85:670);
  for(const x of [8.92,10.87])put('metal',s,x,1.45,.095,2.9,.095);
  put(area.name,s-.1,9.9,2.64,3.85,1.23);
 }
 for(let l=0;l<loop.length;l+=4){
  if(isCovered(loop.index,l))continue;
  const s=loop.start+l;
  for(const x of [-7.11,8.61]){
   put('metal',s,x,.39,.14,.76,.11);
   if(l%20)continue;
   if(l>30600&&l<41700){
    put('white',s,x,1.65,.074,2.13,.074,0,0xe44219);
    for(const h of [2.05,2.43])put('glint',s,x,h,.086,.155,.086);
   }
   put('white',s,x,1.06,.15,.59,.105);
   put('white',s-.06,x,1.18,.154,.25,.025,0,0x15171d);
   put('glint',s-.08,x,1.18,.086,.115,.022,0,x<0?0xffca81:0xffffff);
  }
  if(l%20===0){
   const f=frame(s);
   if(Math.abs(f.k)>.0028){
    const x=f.k>0?-7.2:8.7;
    put('white',s,x,1.27,.066,1.28,.066);
    put(f.k>0?'right':'left',s-.07,x,1.81,.86,.98,1,Math.sign(f.k)*.43);
   }
  }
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
