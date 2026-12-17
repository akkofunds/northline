import {gp} from './course.js';
import {Heat,lapTime} from './heat.js';

// Solo, peer rooms and public rooms all use Heat. Only the authority
// measures race order. Clients interpolate the clock between packets.
export class LapSession{
 constructor(convoy,hud,onRestart){
  this.net=convoy;this.hud=hud;
  this.head=document.createElement('div');this.head.className='race-head';
  this.count=document.createElement('div');this.count.className='race-count';
  this.board=document.createElement('ol');
  const result=this.result=document.createElement('section');
  result.id='lap-result';result.hidden=true;
  result.innerHTML='<small>Kaze GP &nbsp; / &nbsp; 6.50 KM</small><h2></h2><strong></strong><p></p><button type="button"></button>';
  result.querySelector('button').onclick=onRestart;
  hud.replaceChildren(this.head,this.count,this.board,result);hud.hidden=false;
  this.reset();
 }
 reset(){
  this.local=new Heat({solo:true});this.time=0;this.online=!!this.net.code;
  this.ready=this.online?0:1;this.retire=0;this.elapsed=null;this.lock=true;this.data=this.me=null;this.result.hidden=true;this.summary='';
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
 showResult(h,row,index,voted){
  const result=this.result;
  if(!row?.finish&&!h.closed){
   if(!result.hidden)result.hidden=true;
   this.summary='';return;
  }
  const key=[row?.finish,index,h.closed,voted,h.count,h.rows.length].join();
  if(key===this.summary)return;
  this.summary=key;result.hidden=false;
  const [course,title,time,detail,button]=result.children;
  course.textContent='KAZE GP   /   '+(this.online?'P'+(index+1)+' OF '+h.rows.length:'SOLO   /   6.50 KM');
  if(!row)course.textContent='KAZE GP   /   RESULTS';
  title.textContent=!row?.finish?'Race over':!this.online?'Lap complete':index===0&&h.closed?'Victory':'Finished';
  time.textContent=row?.finish?lapTime(row.finish):row?'DNF':'';
  detail.textContent=!h.closed?'Waiting for the other drivers':!this.online?'Lap time  ·  1 of 1':voted?'Ready for the next grid':'Final standings';
  button.hidden=!h.closed;
  button.textContent=!this.online?'Restart lap   ·   T':voted?'Cancel rematch   ·   T':'Rematch   ·   T';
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
  this.lock=!row||t===null||t<0||!!row.retired||!!row.finish||h.closed;
  const action=this.online?(h.closed?'Rematch':t===null?'Ready':!row||row.finish||row.retired?'Waiting':'Retire'):'Restart';
  if(this.actionLabel!==action){
   this.actionLabel=action;
   for(const id of ['race-key','pause-race-key'])document.getElementById(id).lastChild.textContent=action;
   for(const id of ['race-start','touch-race'])document.getElementById(id).textContent=action;
  }
  const lapLength=gp.length;
  const go=t!==null&&t>=0&&t<1;
  const count=t===null||!row||h.closed?'':t<0?String(Math.ceil(-t)):go?'GO':'';
  if(this.count.textContent!==count)this.count.textContent=count;
  const voted=this.ready===h.round+Number(h.closed);
  this.showResult(h,row,index,voted);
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
