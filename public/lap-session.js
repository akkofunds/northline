import {GP_LAPS} from './gp-path.js';
import {gp} from './course.js';
import {Heat,lapTime} from './heat.js';

const percent=r=>Math.max(0,Math.min(100,Math.floor(100*r.progress/(gp.length*GP_LAPS))));

// Solo, peer rooms and public rooms all use Heat. Only the authority
// measures race order. Clients interpolate the clock between packets.
export class LapSession{
 constructor(convoy,hud,onRestart,wallet,onAward){
  this.wallet=wallet;this.onAward=onAward;
  this.net=convoy;this.hud=hud;
  this.head=document.createElement('div');this.head.className='race-head';
  this.head.innerHTML='<div class="timing" aria-live="off"><span></span><strong></strong><small></small><progress max="1" aria-label="Lap progress"></progress></div><div class="race-status"></div>';
  [this.timing,this.status]=this.head.children;
  [this.lapLabel,this.clock,this.remaining,this.distance]=this.timing.children;
  this.count=document.createElement('div');this.count.className='race-count';
  this.board=document.createElement('ol');
  const result=this.result=document.createElement('section');
  result.id='lap-result';result.hidden=true;
  result.innerHTML='<small></small><h2></h2><strong></strong><div class="splits"><span></span><span></span></div>'+
   '<div class="finish-order" aria-label="Standings"></div><div class="earnings"></div><p></p><button type="button"></button>';
  result.querySelector('button').onclick=onRestart;
  hud.replaceChildren(this.head,this.count,this.board,result);hud.hidden=false;
  this.reset();
 }
 reset(){
  this.claimed=null;this.earned=0;this.parked=0;this.coasting=false;this.coastTime=0;this.local=new Heat({solo:true});this.time=0;this.online=!!this.net.code;
  this.ready=this.online?0:1;this.retire=0;this.elapsed=null;this.lock=true;this.data=this.me=null;this.result.hidden=true;this.summary='';
 }
 action(){
  const h=this.data;
  if(!this.online)return 'restart';
  if(!h)return;
  if(h.closed||h.elapsed===null){
   const next=h.round+Number(h.closed);
   this.ready=this.ready===next?0:next;
   if(this.ready){if(h.closed)this.parked=h.round;return 'grid';}
  }else if(!this.me?.finish)this.retire=h.round;
 }
 showResult(h,row,index,voted){
  const result=this.result;
  if(!row?.finish&&!h.closed){
   if(!result.hidden)result.hidden=true;
   this.summary='';return;
  }
  if(this.online&&row?.prize&&this.claimed!==h.event){
   this.claimed=h.event;
   this.earned=this.wallet.collect(this.net.mode,h,row.id);
   if(this.earned)this.onAward();
  }
  const key=[row?.finish,index,h.closed,voted,h.count,h.rematch,h.rows.length,row?.prize].join();
  if(key===this.summary)return;
  this.summary=key;result.hidden=false;
  const [course,title,time,splits,,earnings,detail,button]=result.children;
  course.textContent='KAZE GP   /   '+(row?.finish?'FINISH':'RESULTS');
  const place=this.online?'P'+(index+1)+' / '+h.rows.length:'Race complete';
  title.textContent=row?.finish?place:row?'DNF':'Race over';
  time.textContent=row?.finish?lapTime(row.finish):'';
  splits.hidden=!row?.finish;
  if(row?.finish){
   splits.firstElementChild.textContent='Lap 1   '+lapTime(row.split);
   splits.lastElementChild.textContent='Lap 2   '+lapTime(row.finish-row.split);
  }
  const paid=this.claimed===h.event&&this.earned;
  earnings.classList.toggle('paid',!!paid);
  earnings.textContent=paid?'+'+paid.toLocaleString('en-US')+' coins    ·    '+this.wallet.balance.coins.toLocaleString('en-US')+' total'+(this.wallet.temporary?' (session only)':''):
   !this.online||h.rows.length<2?'Earn coins with 2+ drivers online':
   !row?.finish?'Finish both laps to earn coins':row.prize?'Race coins already collected':
   h.closed?'No qualifying rival this race':h.rows.some(r=>r!==row&&r.split)?'Checking race results…':'Waiting for a rival to finish lap one';
  const ready=(h.rematch||0)+' / '+h.count+' ready';
  detail.textContent=!h.closed?'Auto drive  ·  Waiting for finishers':!this.online?'Auto drive  ·  2 laps complete':
   (index===0&&row?.finish?'Victory':'Final standings')+'  ·  '+ready;
  button.hidden=!h.closed;
  button.textContent=!this.online?'Restart race   ·   T':voted?'Cancel rematch   ·   T':'Rematch   ·   T';
 }
 standings(h,me){
  // Keep the entire field on the results screen. Update in place as the
  // times arrive so a driver reading a long list keeps their scroll position.
  const list=this.result.querySelector('.finish-order');
  list.hidden=!this.online;
  if(!this.online)return;
  while(list.childElementCount>h.rows.length)list.lastChild.remove();
  for(const [i,r] of h.rows.entries()){
   let item=list.children[i];
   if(!item){
    item=document.createElement('div');
    item.innerHTML='<b></b><span></span><em></em>';
    list.appendChild(item);
   }
   item.classList.toggle('me',r.id===me);
   item.classList.toggle('done',!!r.finish);
   const [place,name,status]=item.children;
   place.textContent='P'+(i+1);
   name.textContent=r.id===me?'You':String(r.name).slice(0,18);
   status.textContent=r.retired?'DNF':r.finish?lapTime(r.finish):'Lap '+(r.split?2:1)+' · '+percent(r)+'%';
  }
 }
 update(dt,car){
  if(this.online&&!this.net.code){this.reset();return 'grid';}
  this.time+=dt;
  const h=this.online?this.net.raceState:this.local.update(this.time,[{id:'you',name:'You',ready:this.ready,x:car.x,distance:car.s}]);
  this.data=h;
  if(!h){this.timing.hidden=this.board.hidden=true;this.status.textContent='Waiting for room';return;}
  const me=this.online?this.net.driverId:'you';
  const index=h.rows.findIndex(r=>r.id===me),row=h.rows[index];
  this.me=row;
  this.coasting=!!row?.finish&&this.parked!==h.round;
  this.coastTime=this.coasting?this.coastTime+dt:0;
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
  let message='';
  if(t===null)message=(voted?'Ready':'T  ·  Ready up')+'   '+h.ready+' / '+h.count;
  else if(h.closed)message=(row?.finish?'P'+(index+1)+'   '+lapTime(row.finish):'Race over')+'   ·   '+(!this.online?'T  Restart':voted?'Ready':'T  Rematch');
  else if(!row)message='Race in progress  ·  Next grid';
  else if(row.retired)message='Retired  ·  Waiting for finish';
  else if(row.finish)message='P'+(index+1)+'   ·   Finish   '+lapTime(row.finish);
  else if(row.split&&t-row.split<4)message='FINAL LAP    ·    Lap 1   '+lapTime(row.split);
  this.timing.hidden=!!message;
  if(this.status.textContent!==message)this.status.textContent=message;
  if(!message){
   const lap=row.split?2:1;
   const left=Math.min(lapLength,Math.max(0,lap*lapLength-row.progress));
   const label='Lap '+lap+' / '+GP_LAPS;
   if(this.lapLabel.textContent!==label)this.lapLabel.textContent=label;
   this.clock.textContent=lapTime(t);
   const remaining=left>1000?(left/1000).toFixed(1)+' km':Math.ceil(left)+' m';
   if(this.remaining.textContent!==remaining)this.remaining.textContent=remaining;
   this.distance.value=1-left/lapLength;
  }
  this.board.hidden=!this.online;
  if(this.time<(this.refresh||0)&&this.time+.2>this.refresh)return;
  this.refresh=this.time+.12;
  if(!this.result.hidden){this.standings(h,me);return;}
  if(!this.online)return;
  const rows=h.rows.length>6?h.rows.filter((r,k)=>k<5||r.id===me):h.rows;
  while(this.board.childElementCount>rows.length)this.board.lastChild.remove();
  for(let i=0;i<rows.length;i++){
   const r=rows[i];
   let li=this.board.children[i];
   if(!li){
    li=document.createElement('li');
    li.innerHTML='<i></i><span></span><em></em>';
    this.board.appendChild(li);
   }
   li.classList.toggle('me',r.id===me);
   const [place,name,value]=li.children;
   place.textContent='P'+(h.rows.indexOf(r)+1);
   name.textContent=r.id===me?'You':String(r.name).slice(0,18);
   value.textContent=r.retired?'DNF':r.finish?lapTime(r.finish):percent(r)+'%';
  }
 }
}
