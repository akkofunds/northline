import {CITY} from './track.js';
import {gp as track} from './course.js';

// The room authority (server, WebRTC host or solo client) owns the
// countdown and measures progress along the Kaze GP centerline.
// A lap starts behind the stripe. Backing up subtracts distance.
export class Heat{
 constructor({solo=false}={}){this.solo=solo;this.round=1;this.start=null;this.rows=[];this.closed=false;}
 update(now,drivers){
  const lapLength=track.length,timeout=this.solo?Infinity:420;
  const ready=drivers.filter(p=>p.ready===this.round);
  if(this.start===null&&drivers.length&&ready.length===drivers.length){
   this.start=now+4;
   this.rows=drivers.map(p=>({id:p.id,name:p.name,progress:Math.min(0,p.x-track.lines[0].points[0][0]),last:this.start,finish:0}));
  }
  if(this.start!==null){
   const elapsed=now-this.start;
   for(const r of this.rows){
    const p=drivers.find(o=>o.id===r.id);
    if(this.closed||r.finish||r.retired)continue;
    if(elapsed>timeout){r.retired=true;continue;}
    if(!p||p.retire===this.round){r.retired=true;continue;}
    if(elapsed<0)continue;
    // A rival polling the room must not consume this driver's time budget.
    if(p.sentAt&&r.sampleTime>=p.sentAt)continue;
    r.sampleTime=p.sentAt;
    const h={},d=track.near(p.x,CITY-p.distance,h);
    if(!h.edge||d>(h.edge.line.runoff||0)+.4)continue;
    const forward=(h.s-r.progress+lapLength*1.5)%lapLength-lapLength*.5;
    const dt=now-r.last;
    // A dropped packet can span more than a second of road. Keep the
    // speed check, but allow up to a sixth of a lap between samples.
    if(Math.abs(forward)>Math.min(lapLength/6,dt*115+2))continue;
    r.last=now;r.progress+=forward;
    // The starting stripe wraps back to s=0. Accept an exact hit even
    // with floating-point roundoff, only after a full forward lap.
    if(r.progress>=lapLength-1e-6&&forward>0){
     r.finish=elapsed-dt*Math.max(0,r.progress-lapLength)/forward;
     r.progress=lapLength;
    }
   }
   this.rows.sort((a,b)=>Number(!!a.retired)-Number(!!b.retired)||b.progress-a.progress||a.finish-b.finish);
   this.closed=this.rows.every(r=>r.finish||r.retired)||elapsed>timeout;
   if(this.closed&&(!drivers.length||drivers.every(p=>p.ready===this.round+1))){
    this.round++;this.start=null;this.closed=false;this.rows=[];
    return this.update(now,drivers);
   }
  }
  return {round:this.round,ready:ready.length,count:drivers.length,closed:this.closed,
   elapsed:this.start===null?null:now-this.start,
   rows:this.rows.map(({id,name,progress,finish,retired})=>({id,name,progress,finish,retired}))};
 }
}
export function cleanVote(n){return Number.isSafeInteger(n)&&n>0&&n<1e9?n:0;}
export function lapTime(t){
 const ms=Math.max(0,Math.round(t*1000));
 return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0');
}
