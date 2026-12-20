import {GP_KM,GP_LAPS,gpPath} from './gp-path.js';
import {loadCar} from './cars.js';

const $=id=>document.getElementById(id);
const screen=$('loader'),body=document.body,drive=$('start');
const savedCar=loadCar();
const scenes={
 hesi:['No Hesi','Tokyo Expressway','Tokyo Bay  /  Live traffic'],
 gp:['Racing','Kaze GP',GP_KM+' km  /  '+GP_LAPS+' laps']
};
// Trace the actual centreline as the session loads. No splash image download.
export async function trace(key,svg=$('load-trace')){
 const badge=svg.classList.contains('route-badge');
 const line=badge?svg.querySelector('path'):$('load-line');
 line.removeAttribute('d');
 if(!badge)$('load-outline').removeAttribute('d');
 let loX=Infinity,loZ=Infinity,hiX=-Infinity,hiZ=-Infinity,d='';
 function point(x,z,first){
  loX=Math.min(loX,x);loZ=Math.min(loZ,z);hiX=Math.max(hiX,x);hiZ=Math.max(hiZ,z);
  d+=(first?'M':'L')+Math.round(x)+' '+Math.round(z);
 }
 if(key==='gp'){
  for(let i=0;i<gpPath.length;i+=4)point(gpPath[i][0],gpPath[i][1],!i);
  d+='Z';
 }else{
  const {ROADS,ROAD_SAMPLES}=await import('./track.js');
  if(!badge&&active!==key)return;
  for(const r of ROADS){
   const a=ROAD_SAMPLES[r.index];
   for(let i=0;i<a.count;i+=12)point(a.x[i],a.z[i],!i);
   if(r.closed)d+='Z';
  }
 }
 svg.setAttribute('viewBox',[loX,loZ,hiX-loX,hiZ-loZ].join(' '));
 svg.setAttribute('stroke-width',(hiX-loX)*(badge?.017:key==='gp'?.0068:.0036));
 line.setAttribute('d',d);if(!badge)$('load-outline').setAttribute('d',d);
}
const params=new URLSearchParams(location.search);
export const automatic=params.get('drive')==='1';
let active='',fading,assets={},openingCar=automatic;
export function courseStage(){openingCar=false;}
export const paint=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
function busy(on){
 body.classList.toggle('preparing-car',on);
 drive.disabled=on;
 // Keep the dial usable for a later vehicle swap while Drive is disabled.
 $('tab-garage').inert=$('tab-convoy').inert=on;
 document.querySelector('[data-tab=garage]').disabled=on;
 if(!on)delete drive.dataset.progress;
}
export function progress(value,label,detail=''){
 // A direct switch has one continuous meter covering the car and the course.
 if(automatic&&scenes[active])value=openingCar?value*.3:22+.78*value;
 const percent=Math.round(value)+'%';
 if(active==='garage'||active==='car'){
  drive.style.setProperty('--loaded',percent);
  drive.dataset.progress=percent;
  const restoring=active==='garage'&&savedCar!=='bmw'&&value<64;
  $('load-status').textContent=restoring?'Preparing garage':label;
  if(active==='car')return;
 }
 $('loader-status').textContent=label;
 $('load-detail').textContent=detail;
 $('load-progress').value=value;
 $('load-value').textContent=percent;
 $('load-line').style.strokeDashoffset=100-value;
 $('load-line').style.setProperty('--remaining',(100-value)+'%');
}
export function begin(key,name){
 clearTimeout(fading);active=key;body.classList.remove('ready');
 screen.classList.remove('failed');$('retry').hidden=true;
 if(key==='car'){
  screen.hidden=true;busy(true);progress(2,'Loading '+name);return;
 }
 screen.hidden=false;screen.dataset.stage=key;
 $('menu').inert=true;
 if(key==='garage'){
  busy(true);progress(2,'Opening garage','Preparing Northline');return;
 }
 const [tag,title,meta]=scenes[key];
 $('load-title').textContent=title;$('load-kicker').textContent=tag;
 $('load-tag').textContent=meta;
 trace(key).catch(()=>{});progress(2,'Opening session','Checking local files');
}
export function finish(){
 const opening=active==='garage',car=active==='car';
 if(!car){
  progress(100,'Ready',opening?'Garage ready':'Session ready');
  $('menu').inert=false;
  fading=setTimeout(()=>{if(!active)screen.hidden=true;},350);
 }
 body.classList.remove('opening');body.classList.add('ready');
 if(opening||car){
  busy(false);$('load-status').textContent='Ready to drive';
  if(opening&&!params.has('room')&&document.activeElement===body)drive.focus({preventScroll:true});
 }
 delete drive.dataset.progress;active='';
}
export function fail(label,retry=()=>location.reload()){
 clearTimeout(fading);screen.hidden=false;body.classList.remove('ready');
 screen.classList.add('failed');$('retry').hidden=false;$('retry').onclick=retry;
 $('loader-status').textContent=label;$('load-detail').textContent='Check your connection and try again.';
}
export function assetURL(url){
 if(!url.startsWith('./assets/')&&!url.startsWith('assets/'))return url;
 const file=assets[url.replace(/^\.\//,'')];
 return file?url+'?v='+file.rev:url;
}
export function transfer(e,name='BMW M4',restore=false,url='./assets/bmw.glb'){
 const bytes=e.loaded/1048576;
 const indexed=assets[url.replace(/^\.\//,'')]?.size||0;
 const total=(e.lengthComputable&&e.total>0?e.total:indexed)/1048576;
 const label=bytes.toFixed(1)+(total?' / '+total.toFixed(1):'')+' MB';
 const ratio=total?Math.min(1,bytes/total):0;
 const start=restore?64:8,end=restore?84:active==='car'?85:53;
 progress(start+(end-start)*ratio,'Loading '+name,label);
}
begin(automatic?params.get('mode')==='racing'?'gp':'hesi':'garage');
async function connectCache(){
 if(!navigator.serviceWorker)return;
 try{
  await navigator.serviceWorker.register('./asset-worker.js');
  await navigator.serviceWorker.ready;
  if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));
 }catch{/* A disabled service worker still leaves normal HTTP caching. */}
}
const index=fetch('./asset-index.json',{cache:'no-cache',signal:AbortSignal.timeout(3500)})
 .then(r=>r.ok?r.json():{}).then(files=>{assets=files;}).catch(()=>{});
export const catalog=Promise.all([index,Promise.race([connectCache(),new Promise(resolve=>setTimeout(resolve,1800))])]);
$('retry').onclick=()=>location.reload();
