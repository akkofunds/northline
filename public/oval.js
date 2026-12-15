import {assetURL} from './load-screen.js';
import {GLTFLoader} from './assets/GLTFLoader.js';
import {raceCourse,oval} from './course.js';
import {Heat,lapTime} from './heat.js';

// Original geometry, hierarchy and image slots. Split the file at the
// embedded image boundaries to keep each download below 32 MiB. The
// decompressed bytes concatenate to the artist's exact GLB (see test).
async function sourceOval(nativeTextures,report){
 const root='./assets/oval/';let received=0;
 async function read(file,compressed){
  const r=await fetch(assetURL(root+file));
  if(!r.ok)throw Error('Missing oval data '+file);
  const blob=await (compressed?new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).blob():r.blob());
  received+=blob.size;report?.(received);return blob;
 }
 const {parts}=await (await fetch(root+'manifest.json')).json();
 const blob=new Blob(await Promise.all(parts[0].map(file=>read(file,true))));
 const header=new DataView(await blob.slice(0,20).arrayBuffer());
 const end=20+header.getUint32(12,true);
 const json=JSON.parse(await blob.slice(20,end).text());
 const urls=[];
 function uri(data){
  const url=URL.createObjectURL(data);urls.push(url);return url;
 }
 try{
  const geometry=blob.slice(end+8);
  json.buffers=[{byteLength:geometry.size,uri:uri(geometry)}];
  const views=json.images.map(im=>json.bufferViews[im.bufferView]);
  json.bufferViews=json.bufferViews.slice(0,Math.min(...json.images.map(im=>im.bufferView)));
  await Promise.all(json.images.map(async(im,i)=>{
   // Use the supplied full resolution on MAX. Smaller GPU mip levels
   // keep the two 8K maps from exhausting memory on other presets.
   const mip=!nativeTextures&&[0,1,2,3,4,6,11,13].includes(i);
   const files=mip?['mip-'+i+'.webp']:parts[i+1];
   const chunks=await Promise.all(files.map(file=>read(file,false)));
   const type=mip?'image/webp':im.mimeType;
   const image=new Blob(chunks,{type});
   im.uri=uri(mip?image:image.slice(0,views[i].byteLength,type));
   im.mimeType=type;delete im.bufferView;
  }));
  // Three no longer reads the legacy spec/gloss extension. Map its
  // original diffuse slots and glossiness onto the standard material.
  for(const m of json.materials){
   const sg=m.extensions?.KHR_materials_pbrSpecularGlossiness;
   if(!sg)continue;
   m.pbrMetallicRoughness={baseColorFactor:sg.diffuseFactor,baseColorTexture:sg.diffuseTexture,
    metallicFactor:0,roughnessFactor:1-sg.glossinessFactor};
   delete m.extensions.KHR_materials_pbrSpecularGlossiness;
  }
  json.extensionsUsed=json.extensionsUsed.filter(name=>name!=='KHR_materials_pbrSpecularGlossiness');
  return await new GLTFLoader().parseAsync(json,'');
 }finally{urls.forEach(url=>URL.revokeObjectURL(url));}
}

export async function buildOval(scene,nativeTextures,report){
 const race=await sourceOval(nativeTextures,report);
 const lamps=[];
 race.scene.traverse(o=>{
  if(!o.isMesh)return;
  o.receiveShadow=true;
  const m=o.material;
  o.castShadow=!['grass_1','grass_2','road','gravel','white_line'].includes(m.name);
  if(m.map)m.map.anisotropy=8;
  if(m.name==='white_line'){m.polygonOffset=true;m.polygonOffsetFactor=-1;m.polygonOffsetUnits=-2;}
  const lamp=/startlights_led_([abc])/i.exec(o.name);
  if(lamp){
   o.material=m.clone();lamps.push({index:'abc'.indexOf(lamp[1]),material:o.material});
  }
 });
 scene.add(race.scene);
 return {course:oval,update(time,night,elapsed){
  for(const {index,material} of lamps){
   material.emissive.set(elapsed===null?0x170200:elapsed>=0?0x14ff39:elapsed>=index-3?0xff1000:0x160000);
   material.emissiveIntensity=1.8;
  }
 }};
}

// Solo, peer rooms and public rooms all use Heat. Only the authority
// measures race order. Clients interpolate the clock between packets.
export class LapSession{
 constructor(convoy,hud){
  this.net=convoy;this.hud=hud;
  this.head=document.createElement('div');this.head.className='race-head';
  this.count=document.createElement('div');this.count.className='race-count';
  this.board=document.createElement('ol');hud.replaceChildren(this.head,this.count,this.board);hud.hidden=false;
  this.reset();
 }
 reset(){
  this.local=new Heat(this.net.mode);this.time=0;this.online=!!this.net.code;
  this.ready=this.online?0:1;this.retire=0;this.elapsed=null;this.lock=true;this.data=null;
 }
 action(){
  const h=this.data;
  if(!this.online)return 'restart';
  if(!h)return;
  if(h.closed||h.elapsed===null){
   const next=h.round+Number(h.closed);
   this.ready=this.ready===next?0:next;
   if(this.ready)return 'grid';
  }else if(!this.me?.finish)this.retire=h.round;
 }
 update(dt,car){
  if(this.online&&!this.net.code){this.reset();return 'grid';}
  this.time+=dt;
  const h=this.online?this.net.raceState:this.local.update(this.time,[{id:'you',name:'You',ready:this.ready,x:car.x,distance:car.s}]);
  this.data=h;
  if(!h){this.head.textContent='Waiting for room';return;}
  const me=this.online?this.net.driverId:'you';
  const index=h.rows.findIndex(r=>r.id===me),row=h.rows[index];
  this.me=row;
  const t=this.elapsed=h.elapsed===null?null:h.elapsed+(this.online?Math.min(.35,(performance.now()-h.at)/1000):0);
  this.lock=!row||t===null||t<0||!!row.retired||h.closed;
  const action=this.online?(h.closed?'Rematch':t===null?'Ready':!row||row.finish||row.retired?'Waiting':'Retire'):'Restart';
  if(this.actionLabel!==action){
   this.actionLabel=action;
   for(const id of ['race-key','pause-race-key'])document.getElementById(id).lastChild.textContent=action;
   for(const id of ['race-start','touch-race'])document.getElementById(id).textContent=action;
  }
  const lapLength=raceCourse(this.net.mode).length;
  const go=t!==null&&t>=0&&t<1;
  this.count.textContent=t===null||!row||h.closed?'':t<0?String(Math.ceil(-t)):go?'GO':'';
  const voted=this.ready===h.round+Number(h.closed);
  let message;
  if(t===null)message=(voted?'Ready':'T  ·  Ready up')+'   '+h.ready+' / '+h.count;
  else if(h.closed)message=(row?.finish?'P'+(index+1)+'   '+lapTime(row.finish):'Race over')+'   ·   '+(!this.online?'T  Restart':voted?'Ready':'T  Rematch');
  else if(!row)message='Race in progress  ·  Next grid';
  else if(row.retired)message='Retired  ·  Waiting for finish';
  else if(row.finish)message='P'+(index+1)+'   ·   Finish   '+lapTime(row.finish);
  else message='LAP  1 / 1     '+lapTime(t)+'    ·    '+Math.ceil(Math.max(0,lapLength-row.progress))+' m';
  if(this.head.textContent!==message)this.head.textContent=message;
  if(this.time<(this.refresh||0)&&this.time+.2>this.refresh)return;
  this.refresh=this.time+.12;
  const rows=h.rows.length>6?h.rows.filter((r,k)=>k<5||r.id===me):h.rows;
  this.board.replaceChildren(...rows.map(r=>{
   const li=document.createElement('li');if(r.id===me)li.className='me';
   li.textContent=(h.rows.indexOf(r)+1)+'   '+String(r.name).slice(0,18)+'   '+(r.retired?'DNF':r.finish?lapTime(r.finish):Math.floor(Math.max(0,r.progress)/lapLength*100)+'%');
   return li;
  }));
 }
}
