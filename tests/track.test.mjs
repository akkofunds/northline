import assert from 'node:assert/strict';
import {TRACK_LENGTH,SAMPLES as S,PARTS,frame,deltaS,wrapS,sOnA,sOnB,bounds,meetSpawn,section,EDGE,deckPoint,basis} from '../public/track.js';
// One endless loop: out along carriageway A, round the east turnaround onto
// B, back the other way, round the west turnaround onto A again.
assert(TRACK_LENGTH>18000,'a big map: '+TRACK_LENGTH.toFixed(0)+' m');
assert.deepEqual(Object.keys(PARTS),['A','eastLoop','B','westLoop']);
let maxStep=0,maxTurn=0,maxGrade=0,minY=Infinity,maxY=-Infinity,minRadius=Infinity;
for(let i=0;i<S.count;i++){const j=(i+1)%S.count;
 maxStep=Math.max(maxStep,Math.hypot(S.x[j]-S.x[i],S.y[j]-S.y[i],S.z[j]-S.z[i]));
 maxTurn=Math.max(maxTurn,Math.abs(Math.atan2(Math.sin(S.h[j]-S.h[i]),Math.cos(S.h[j]-S.h[i]))));
 maxGrade=Math.max(maxGrade,Math.abs(S.g[i]));minY=Math.min(minY,S.y[i]);maxY=Math.max(maxY,S.y[i]);minRadius=Math.min(minRadius,1/Math.max(1e-6,Math.abs(S.k[i])));}
assert(maxStep<=2.01,'no gaps anywhere, the seam included');assert(maxTurn<.03,'no kinks');
assert(maxGrade>.04&&maxGrade<.08,'real elevation, at expressway grades: '+(maxGrade*100).toFixed(1)+'%');
assert(maxY-minY>40,'decks climb high over the city and drop into the tunnel: '+minY.toFixed(1)+' to '+maxY.toFixed(1)+' m');
assert(minRadius>60,'turnarounds a car can take: '+minRadius.toFixed(0)+' m');
// Heading and height are continuous where the parts meet.
for(const s of Object.values(PARTS)){const a=frame(s-1),b=frame(s+1);assert(Math.abs(Math.atan2(Math.sin(b.h-a.h),Math.cos(b.h-a.h)))<.01);assert(Math.abs(b.y-a.y)<.2);}
// B runs back the other way beside A.
for(const u of [1000,4000,7000]){const a=frame(sOnA(u)),b=frame(sOnB(u));assert(Math.abs(Math.atan2(Math.sin(a.h-b.h+Math.PI),Math.cos(a.h-b.h+Math.PI)))<.15,'B opposite A at '+u);assert(Math.hypot(a.x-b.x,a.z-b.z)<40,'B beside or over A at '+u);}
// Where the carriageways pass over each other there is headroom.
const cell=new Map();for(let i=0;i<S.count;i++){const k=Math.floor(S.x[i]/20)+','+Math.floor(S.z[i]/20);if(!cell.has(k))cell.set(k,[]);cell.get(k).push(i);}
let headroom=Infinity;for(let i=0;i<S.count;i++){const cx=Math.floor(S.x[i]/20),cz=Math.floor(S.z[i]/20);for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)for(const j of cell.get((cx+dx)+','+(cz+dz))||[]){if(Math.abs(deltaS(i*S.step,j*S.step))<60)continue;if(Math.hypot(S.x[i]-S.x[j],S.z[i]-S.z[j])<14.5)headroom=Math.min(headroom,Math.abs(S.y[i]-S.y[j]));}}
assert(headroom>7,'decks clear each other: '+headroom.toFixed(2)+' m');
// Viaducts, a bridge and a tunnel along the way.
const kinds=new Set();for(let u=0;u<9200;u+=100)kinds.add(section(sOnA(u)));for(const k of ['viaduct','bridge','tunnel'])assert(kinds.has(k),k);
// The meet: the car park opens beside A; every player gets a free slot.
const spots=new Set();for(let slot=0;slot<20;slot++){const m=meetSpawn(slot);assert(m.x>EDGE.right&&m.x<bounds(m.distance).right-1,'slot '+slot+' in the car park');spots.add(m.distance.toFixed(1)+':'+m.x);}assert.equal(spots.size,20);
assert.equal(bounds(sOnA(5000)).right,EDGE.right,'the expressway has its barrier back after the car park');
// The road frame is orthonormal and the deck point sits on the road.
const b=basis(sOnA(3000)),dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];assert(Math.abs(dot(b.f,b.r))<1e-6&&Math.abs(dot(b.f,b.u))<1e-6&&Math.abs(dot(b.r,b.u))<1e-6);
const p=deckPoint(sOnA(3000),0),f=frame(sOnA(3000));assert(Math.hypot(p.x-f.x,p.y-f.y,p.z-f.z)<1e-6);
assert.equal(wrapS(-1),TRACK_LENGTH-1);assert.equal(deltaS(1,TRACK_LENGTH-1),2);
console.log(`PASS ${(TRACK_LENGTH/1609.344).toFixed(1)} mi endless loop: continuous, ${(maxGrade*100).toFixed(1)}% grades over ${(maxY-minY).toFixed(0)} m of height, turnarounds, ${headroom.toFixed(1)} m headroom, viaducts, bridge, tunnel and a 20-slot meet`);
