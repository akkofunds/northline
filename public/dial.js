import {trace} from './load-screen.js';

// Four compass sectors and a separate central launch button.
export function driveDial(){
 const dial=document.getElementById('dial'),start=document.getElementById('start');
 const sectors=[...dial.querySelectorAll('[data-tab]')],panel=document.querySelector('.menu-panel');
 const back=document.getElementById('dial-back'),go=document.getElementById('dial-go');
 const links=panel.querySelectorAll('[data-panel]');
 for(const link of links){
  const sector=sectors.find(b=>b.dataset.tab===link.dataset.panel);
  link.onclick=()=>sector.click();
  const sync=()=>link.disabled=sector.disabled;
  new MutationObserver(sync).observe(sector,{attributes:true,attributeFilter:['disabled']});
  sync();
 }
 let angle=0,last=0;
 function select(i,focus){
  angle+=((i-angle%4+10)%4)-2;
  dial.style.setProperty('--bearing',angle*90+'deg');
  sectors.forEach((b,k)=>b.classList.toggle('aim',i===k));
  if(focus)sectors[i].focus({preventScroll:true});
 }
 function rotate(step){
  let i=sectors.findIndex(b=>b.classList.contains('aim'));
  do{i=(i+step+4)%4;}while(sectors[i].disabled);
  select(i,true);
 }
 function close(){
  panel.hidden=true;dial.hidden=false;
  start.focus({preventScroll:true});
 }
 sectors.forEach((b,i)=>{
  b.addEventListener('pointerenter',()=>select(i,false));
  b.addEventListener('focus',()=>select(i,false));
  b.onclick=()=>{
   select(i,false);
   for(const item of sectors)document.getElementById('tab-'+item.dataset.tab).hidden=item!==b;
   for(const link of links)link.setAttribute('aria-current',String(link.dataset.panel===b.dataset.tab));
   if(b.dataset.tab==='drive')for(const svg of panel.querySelectorAll('.route-badge')){
    if(!svg.hasAttribute('viewBox'))trace(svg.parentNode.dataset.mode==='racing'?'gp':'hesi',svg).catch(()=>svg.remove());
   }
   panel.hidden=false;dial.hidden=true;panel.scrollTop=0;
   go.textContent=start.textContent;go.disabled=start.disabled;
   back.focus({preventScroll:true});
  };
 });
 new MutationObserver(()=>{go.disabled=start.disabled;go.textContent=start.textContent;})
  .observe(start,{childList:true,attributes:true,attributeFilter:['disabled']});
 back.onclick=close;
 go.onclick=()=>start.click();
 const enabled=()=>!document.body.classList.contains('playing')&&!document.getElementById('menu').inert;
 document.addEventListener('keydown',e=>{
  if(!enabled())return;
  if(!panel.hidden){
   if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}
   return;
  }
  if(e.key==='Escape'){start.focus();return;}
  if(!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft'].includes(e.key))return;
  e.preventDefault();e.stopImmediatePropagation();
  rotate(e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1);
 },true);
 document.getElementById('menu').addEventListener('wheel',e=>{
  if(!enabled()||!panel.hidden||Math.abs(e.deltaY)<2||e.ctrlKey)return;
  e.preventDefault();
  if(performance.now()-last<155)return;last=performance.now();rotate(Math.sign(e.deltaY));
 },{passive:false});
 new MutationObserver(()=>{if(document.body.classList.contains('playing')&&!panel.hidden){panel.hidden=true;dial.hidden=false;}})
  .observe(document.body,{attributes:true,attributeFilter:['class']});
 select(0,false);
}
