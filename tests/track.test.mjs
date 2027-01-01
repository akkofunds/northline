import assert from 'node:assert/strict';
import {TRACK_LENGTH,ROADS,ROAD,CIRCUITS,JUNCTIONS,SAMPLES as S,PARTS,PARKING,BAYSHORE,frame,deltaS,wrapS,sOnA,sOnB,bounds,meetSpawn,section,parkingOpen,transfer,roadAt,EDGE,RAMP_EDGE,RAMP_OFFSET,deckPoint,basis} from '../public/track.js';
// The network: the Bayshore Line (one endless loop: out along carriageway
// A, round the east turnaround onto B, back the other way, round the west
// turnaround onto A again), the Inner Ring round downtown, and the ramps
// between them and to the parking area.
assert.deepEqual(ROADS.map(r=>r.key),['bayshore','ring','westIn','westOut','eastIn','eastOut','pa','skyline','citySouth','skyEast','westport','midtown','downtown','riverside','harbor','port','eastBay','airport','uptown','ridge','grand']);
assert.deepEqual(CIRCUITS.map(r=>r.key),['bayshore','ring','skyline']);
assert(TRACK_LENGTH>50000,'a big map: '+(TRACK_LENGTH/1000).toFixed(1)+' km of road');
assert(ROAD.bayshore.length>30000&&ROAD.ring.length>8000,'two long circuits');
assert.deepEqual(Object.keys(PARTS),['A','eastLoop','B','westLoop']);
// Every road is continuous (a circuit across its seam too), without kinks,
// at expressway grades, with curves a car can take at speed.
let maxGrade=0,minY=Infinity,maxY=-Infinity;const radius={};
for(const r of ROADS){const n=r.count,a=r.i0;let maxStep=0,maxTurn=0,minR=Infinity;
 for(let i=0;i<(r.closed?n:n-1);i++){const p=a+i,q=a+(i+1)%n;
  maxStep=Math.max(maxStep,Math.hypot(S.x[q]-S.x[p],S.y[q]-S.y[p],S.z[q]-S.z[p]));
  maxTurn=Math.max(maxTurn,Math.abs(Math.atan2(Math.sin(S.h[q]-S.h[p]),Math.cos(S.h[q]-S.h[p]))));}
 for(let p=a;p<a+n;p++){maxGrade=Math.max(maxGrade,Math.abs(S.g[p]));minY=Math.min(minY,S.y[p]);maxY=Math.max(maxY,S.y[p]);minR=Math.min(minR,1/Math.max(1e-6,Math.abs(S.k[p])));}
 assert(maxStep<=r.step*1.01+.02,`${r.key}: no gaps${r.closed?', the seam included':''} (${maxStep.toFixed(3)} m)`);
 assert(maxTurn<.03,`${r.key}: no kinks`);radius[r.key]=minR;}
assert(maxGrade>.04&&maxGrade<.08,'real elevation, at expressway grades: '+(maxGrade*100).toFixed(1)+'%');
assert(maxY-minY>40,'decks climb high over the city and drop into the tunnels: '+minY.toFixed(1)+' to '+maxY.toFixed(1)+' m');
for(const r of CIRCUITS)assert(radius[r.key]>=200,`${r.name}: curves at speed (R ${radius[r.key].toFixed(0)} m)`);
// The turnarounds: a wide loop at the turnaround radius.
let loopR=Infinity;for(let i=0;i<ROAD.bayshore.count;i++)if(S.part[i]>=2)loopR=Math.min(loopR,1/Math.max(1e-6,Math.abs(S.k[i])));
assert(Math.abs(loopR-BAYSHORE.turnaround.radius)<10,'turnaround loops at R '+loopR.toFixed(0));
// Outside its loops the Bayshore only sweeps, onto and off the double deck
// too (no S-bend kinks), so it can be driven flat out; the ring's corners
// are tighter but still fast.
let sweepR=Infinity;for(let i=0;i<ROAD.bayshore.count;i++)if(S.part[i]<2)sweepR=Math.min(sweepR,1/Math.max(1e-6,Math.abs(S.k[i])));
assert(sweepR>=900,'the Bayshore sweeps at R '+sweepR.toFixed(0)+' m or more outside its loops');
assert(radius.ring>=350,'the ring corners at R '+radius.ring.toFixed(0)+' m or more');
for(const r of ROADS.filter(r=>!r.closed))assert(radius[r.key]>=180,`${r.name} ramp: R ${radius[r.key].toFixed(0)} m`);
// Heading and height are continuous where the Bayshore's parts meet.
for(const s of Object.values(PARTS)){const a=frame(s-1),b=frame(s+1);assert(Math.abs(Math.atan2(Math.sin(b.h-a.h),Math.cos(b.h-a.h)))<.01);assert(Math.abs(b.y-a.y)<.2);}
// B runs back the other way beside A (or over it on the double deck).
for(const u of [1000,4000,7000,10000,13000]){const a=frame(sOnA(u)),b=frame(sOnB(u));assert(Math.abs(Math.atan2(Math.sin(a.h-b.h+Math.PI),Math.cos(a.h-b.h+Math.PI)))<.15,'B opposite A at '+u);assert(Math.hypot(a.x-b.x,a.z-b.z)<40,'B beside or over A at '+u);}
// Each ramp leaves one road from a nose on its right and joins another on
// its right: its ends sit RAMP_OFFSET right of that road, on its heading
// and at its height.
assert.equal(JUNCTIONS.length,ROADS.reduce((n,r)=>n+(r.closed?0:r.kind==='entry'||r.kind==='exit'?1:2),0));
for(const r of ROADS.filter(r=>!r.closed)){
 const split=JUNCTIONS.find(j=>j.type==='split'&&j.ramp===r.index),merge=JUNCTIONS.find(j=>j.type==='merge'&&j.ramp===r.index);
 assert.equal(!!split,r.kind!=='entry');assert.equal(!!merge,r.kind!=='exit');
 for(const [j,l] of [[split,0],[merge,r.length]]){if(!j)continue;const on=deckPoint(ROADS[j.road].start+j.s,RAMP_OFFSET),end=deckPoint(r.start+l,0),fa=frame(ROADS[j.road].start+j.s),fb=frame(r.start+l);
  assert(Math.hypot(on.x-end.x,on.y-end.y,on.z-end.z)<.05,`${r.key} ${j.type}: ${Math.hypot(on.x-end.x,on.y-end.y,on.z-end.z).toFixed(3)} m off`);
  assert(Math.abs(Math.atan2(Math.sin(fa.h-fb.h),Math.cos(fa.h-fb.h)))<.01,`${r.key} ${j.type}: heading`);}}
// You can get from the Bayshore to the Inner Ring and back again.
const via=(from,to)=>ROADS.some(r=>!r.closed&&JUNCTIONS.some(j=>j.type==='split'&&j.ramp===r.index&&j.road===from)&&JUNCTIONS.some(j=>j.type==='merge'&&j.ramp===r.index&&j.road===to));
assert(via(0,1)&&via(1,0),'the Bayshore and the ring are linked both ways');
// Across a nose: in the extra lane you carry on onto the ramp (the same
// spot on the deck), in the main lanes you stay on the road; off a ramp's
// end you are on the road it joins.
for(const j of JUNCTIONS.filter(j=>j.type==='split')){const road=ROADS[j.road],at=road.start+j.s;
 const exit={s:at+3,x:EDGE.right+2},before=deckPoint(exit.s,exit.x);assert(transfer(exit,at-1),'onto the '+ROADS[j.ramp].key+' ramp');assert.equal(roadAt(exit.s).index,j.ramp);
 const after=deckPoint(exit.s,exit.x);assert(Math.hypot(before.x-after.x,before.y-after.y,before.z-after.z)<.08,'no jump across the nose');
 const stay={s:at+3,x:0};assert.equal(transfer(stay,at-1),null);assert.equal(roadAt(stay.s).index,j.road);}
for(const j of JUNCTIONS.filter(j=>j.type==='merge')){const r=ROADS[j.ramp],car={s:r.start+r.length+2,x:0},before=deckPoint(r.start+r.length,0);
 assert(transfer(car,r.start+r.length-1));assert.equal(roadAt(car.s).index,j.road);const after=deckPoint(car.s-2,car.x);assert(Math.hypot(before.x-after.x,before.y-after.y,before.z-after.z)<.08,'no jump at the merge');}
// Where roads pass over each other there is headroom.
const cell=new Map(),key=(x,z)=>Math.floor(x/20)+','+Math.floor(z/20);
for(let i=0;i<S.count;i++){const k=key(S.x[i],S.z[i]);if(!cell.has(k))cell.set(k,[]);cell.get(k).push(i);}
const sOf=i=>ROADS[S.road[i]].start+S.local[i];
let headroom=Infinity,crossings=0;
for(let i=0;i<S.count;i++){const cx=Math.floor(S.x[i]/20),cz=Math.floor(S.z[i]/20);
 for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const j of cell.get((cx+dx)+','+(cz+dz))||[]){if(j<=i)continue;
  if(S.road[i]===S.road[j]&&Math.abs(deltaS(sOf(i),sOf(j)))<60)continue;
  if(Math.hypot(S.x[i]-S.x[j],S.z[i]-S.z[j])<9){crossings++;headroom=Math.min(headroom,Math.abs(S.y[i]-S.y[j]));}}}
assert(crossings>0&&headroom>7,'decks clear each other: '+headroom.toFixed(2)+' m');
// Viaducts, a bridge and tunnels along the way.
const kinds=new Set();for(let u=0;u<BAYSHORE.U;u+=100)kinds.add(section(sOnA(u)));for(const k of ['viaduct','bridge','tunnel'])assert(kinds.has(k),k);
const ring=new Set();for(let l=0;l<ROAD.ring.length;l+=100)ring.add(section(ROAD.ring.start+l));for(const k of ['viaduct','tunnel'])assert(ring.has(k),'ring '+k);
// The meet: the parking area's lot opens beside its ramp; every player gets
// a free slot in an aisle.
const spots=new Set();for(let slot=0;slot<20;slot++){const m=meetSpawn(slot);
 assert.equal(roadAt(m.distance).index,PARKING.road);assert.equal(parkingOpen(m.distance),1,'slot '+slot+' in the open lot');
 assert(m.x>RAMP_EDGE.right+2&&m.x<bounds(m.distance).right-1,'slot '+slot+' in the car park');spots.add(m.distance.toFixed(1)+':'+m.x);}
assert.equal(spots.size,20);
assert.equal(bounds(ROAD.pa.start+PARKING.to+100).right,RAMP_EDGE.right,'the ramp has its barrier back after the car park');
assert.equal(bounds(sOnA(5000)).right,EDGE.right,'no extra lane away from the junctions');
// The road frame is orthonormal and the deck point sits on the road.
const b=basis(sOnA(3000)),dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];assert(Math.abs(dot(b.f,b.r))<1e-6&&Math.abs(dot(b.f,b.u))<1e-6&&Math.abs(dot(b.r,b.u))<1e-6);
const p=deckPoint(sOnA(3000),0),f=frame(sOnA(3000));assert(Math.hypot(p.x-f.x,p.y-f.y,p.z-f.z)<1e-6);
// Circuits wrap; ramps stop at their ends.
const L=ROAD.bayshore.length;assert.equal(wrapS(-1),L-1);assert.equal(deltaS(1,L-1),2);
assert(Math.abs(wrapS(ROAD.ring.start-1)-(ROAD.ring.start+ROAD.ring.length-1))<1e-6);
assert.equal(wrapS(ROAD.westIn.start-5),ROAD.westIn.start);assert.equal(wrapS(ROAD.westIn.start+ROAD.westIn.length+5),ROAD.westIn.start+ROAD.westIn.length);
console.log(`PASS ${(TRACK_LENGTH/1609.344).toFixed(1)} mi network (Bayshore ${(L/1609.344).toFixed(1)} mi, Inner Ring ${(ROAD.ring.length/1609.344).toFixed(1)} mi, ${ROADS.length-CIRCUITS.length} ramps): continuous, ${(maxGrade*100).toFixed(1)}% grades over ${(maxY-minY).toFixed(0)} m, turnarounds R${loopR.toFixed(0)}, sweeps R${sweepR.toFixed(0)}+ elsewhere, ${crossings} crossing samples with ${headroom.toFixed(1)} m headroom, viaducts, bridge, tunnels and a 20-slot meet`);
