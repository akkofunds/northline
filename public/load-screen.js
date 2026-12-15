import {loadCar} from './cars.js';

const $=id=>document.getElementById(id);
const screen=$('loader'),body=document.body,drive=$('start');
const savedCar=loadCar();
const scenes={
 hesi:['expressway','No Hesi   /   01','Tokyo Expressway','Merge left from the covered ramp. Follow the green signs toward the bay.','東京   /   NIGHT RUN'],
 gp:['gp','Racing   /   02','Kaze GP','Brake at the boards before the uphill left. Save some grip for the final esses.','6.50 KM   /   1 LAP'],
 racing:['racing','Racing   /   02','Seiran','Follow the cones through the banked turn and take the diagonal into the infield.','1.95 KM   /   1 LAP']
};
const params=new URLSearchParams(location.search);
export const automatic=params.get('drive')==='1';
let active='',fading,assets={},openingCar=automatic;
export function courseStage(){openingCar=false;}
export const paint=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
function busy(on){
 body.classList.toggle('preparing-car',on);
 drive.disabled=on;
 // The mode, layout and graphics controls can be used while loading.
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
  return;
 }
 $('loader-status').textContent=label;
 $('load-detail').textContent=detail;
 $('load-progress').value=value;
 $('load-value').textContent=percent;
}
export function begin(key,name){
 clearTimeout(fading);active=key;body.classList.remove('ready');
 if(!scenes[key]){
  screen.hidden=true;
  if(key==='garage')$('world').style.setProperty('--poster','url(assets/ui/poster-'+savedCar+'.jpg)');
  busy(true);
  progress(2,'Loading '+(name||'BMW M4'));
  return;
 }
 const [photo,tag,title,tip,meta]=scenes[key];
 screen.hidden=false;screen.dataset.stage=key;
 $('menu').inert=true;
 screen.classList.remove('failed');
 screen.style.setProperty('--photo','url(assets/ui/'+photo+'.jpg)');
 $('load-title').textContent=title;$('load-kicker').textContent=tag;
 $('loader-tip').textContent=tip;$('load-tag').textContent=meta;$('retry').hidden=true;
 progress(2,'Opening session','Checking local files');
}
export function finish(){
 const opening=active==='garage';
 const inline=opening||active==='car';
 body.classList.remove('opening');
 body.classList.add('ready');
 if(inline){
  busy(false);
  $('load-status').textContent='Ready to drive';
  if(opening)setTimeout(()=>$('world').style.removeProperty('--poster'),420);
  if(opening&&!params.has('room')&&document.activeElement===body)drive.focus({preventScroll:true});
 }else{
  delete drive.dataset.progress;
  progress(100,'Ready','Session ready');
  $('menu').inert=false;
  fading=setTimeout(()=>{if(!active)screen.hidden=true;},410);
 }
 active='';
}
export function fail(label,retry=()=>location.reload()){
 if(active==='garage'){
  delete drive.dataset.progress;
  $('load-status').textContent=label;
  drive.disabled=false;drive.dataset.retry='true';drive.textContent='Retry';drive.onclick=retry;
  return;
 }
 clearTimeout(fading);screen.hidden=false;body.classList.remove('ready');
 screen.classList.add('failed');$('retry').hidden=false;$('retry').onclick=retry;
 $('loader-status').textContent=label;$('load-detail').textContent='Check the connection and try again.';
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
begin(automatic?params.get('mode')==='racing'?params.get('layout')==='racing'?'racing':'gp':'hesi':'garage');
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
