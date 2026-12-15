import test from 'node:test';
import assert from 'node:assert/strict';
import {gp,oval} from '../public/course.js';
import {CITY,setSurface,basis,deckPoint,surfaceSlope} from '../public/track.js';

const deg=180/Math.PI;
for(const track of [gp,oval]){
 const name=track.lines[0].name;
 test(name+' keeps the chassis on the bank over a full lap and across the start seam',t=>{
  setSurface(track.height,track.slope);
  t.after(()=>setSurface());
  for(const offset of [-3.5,0,3.5]){
   let previous,change;
   // A half metre per frame at 60 Hz corresponds to 108 km/h.
   for(let s=-4;s<track.length+4;s+=.5){
    const p=track.section(s),x=p.x-p.uz*offset,z=p.z+p.ux*offset;
    const height=deckPoint(CITY-z,x).y;
    const up=basis(CITY-z,undefined,x).u;
    assert.ok(Math.abs(height-(p.y+p.bank*offset))<1e-5,'deck at '+s);
    if(previous){
     const delta=up.map((n,i)=>n-previous[i]);
     assert.ok(Math.hypot(...delta)*deg<(track===gp ? .19:.52),'tilt at '+s);
     if(change){
      const jerk=Math.hypot(...delta.map((v,i)=>v-change[i]))*deg;
      assert.ok(jerk<(track===gp ? .026:.15),'tilt reversal at '+s);
     }
     change=delta;
    }
    previous=up;
   }
  }
 });

 test(name+' grade and bank agree with the driven surface in both world axes',t=>{
  setSurface(track.height,track.slope);
  t.after(()=>setSurface());
  const h=.001;
  for(let s=0;s<track.length;s+=3.25){
   const p=track.section(s),x=p.x+2.7*p.uz,z=p.z-2.7*p.ux;
   const {b,g}=surfaceSlope(x,z,{});
   const dz=(track.height(x,z+h)-track.height(x,z-h))/(2*h);
   const dx=(track.height(x+h,z)-track.height(x-h,z))/(2*h);
   assert.ok(Math.abs(g+dz)<.0001,'grade at '+s);
   assert.ok(Math.abs(Math.tan(b)+dx)<.0001,'bank at '+s);
   const raw=track.sample(s);
   assert.ok(Math.abs(track.height(raw.x,raw.z)-raw.y)<.033,'crest at '+s);
  }
 });
}
