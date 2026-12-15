const $=id=>document.getElementById(id);
const screen=$('loader'),body=document.body;
const scenes={
 garage:['night','Northline   /   Tokyo','Midnight Run','Your garage is opening.','東京   /   JAPAN'],
 hesi:['expressway','No Hesi   /   01','Tokyo Expressway','Merge left from the covered ramp. Follow the green signs toward the bay.','東京   /   NIGHT RUN'],
 gp:['gp','Racing   /   02','Kaze GP','Brake at the boards before the uphill left. Save some grip for the final esses.','6.50 KM   /   1 LAP'],
 racing:['racing','Racing   /   02','Seiran','Follow the cones through the banked turn and take the diagonal into the infield.','1.95 KM   /   1 LAP']
};
const params=new URLSearchParams(location.search);
export const automatic=params.get('drive')==='1';
let active='',fading,assets={},openingCar=automatic;
export function courseStage(){openingCar=false;}
export const paint=()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())));
export function progress(value,label,detail=''){
 // A direct switch has one continuous meter covering the car and the course.
 if(automatic&&scenes[active]&&active!=='garage')value=openingCar?value*.3:22+.78*value;
 $('loader-status').textContent=label;
 $('load-detail').textContent=detail;
 $('load-progress').value=value;
 $('load-value').textContent=Math.round(value)+'%';
}
export function begin(key,name){
 const [photo,tag,title,tip,meta]=scenes[key]||scenes.garage;
 clearTimeout(fading);active=key;screen.hidden=false;screen.dataset.stage=key;
 $('menu').inert=true;
 body.classList.remove('ready');screen.classList.remove('failed');
 screen.style.setProperty('--photo','url(assets/ui/'+photo+'.jpg)');
 $('load-title').textContent=name||title;$('load-kicker').textContent=name?'Garage   /   Vehicle':tag;
 $('loader-tip').textContent=name?'Preparing the cockpit, paint and lights.':tip;
 $('load-tag').textContent=meta;$('retry').hidden=true;
 progress(2,'Opening session','Checking local files');
}
export function finish(){
 const opening=active==='garage';active='';
 progress(100,'Ready',opening?'Garage prepared':'Session ready');
 $('menu').inert=false;
 body.classList.add('ready');
 if(opening&&!params.has('room'))$('start').focus({preventScroll:true});
 fading=setTimeout(()=>{if(!active)screen.hidden=true;},410);
}
export function fail(label,retry=()=>location.reload()){
 clearTimeout(fading);screen.hidden=false;body.classList.remove('ready');
 screen.classList.add('failed');$('retry').hidden=false;$('retry').onclick=retry;
 $('loader-status').textContent=label;$('load-detail').textContent='Check the connection and try again.';
}
export function assetURL(url){
 if(!url.startsWith('./assets/')&&!url.startsWith('assets/'))return url;
 const file=assets[url.replace(/^\.\//,'')];
 return file?url+'?v='+file.rev:url;
}
export function transfer(e){
 const bytes=e.loaded/1048576;
 const total=e.lengthComputable&&e.total>0?e.total/1048576:0;
 const label=bytes.toFixed(1)+(total?' / '+total.toFixed(1):'')+' MB';
 progress(total?8+45*bytes/total:8,'Loading vehicle',label);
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
