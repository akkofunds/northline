import assert from 'node:assert/strict';
import {LOOP_LENGTH,LOOP_RADIUS,roadX,roadPoint,wrapDistance} from '../public/route.js';
import * as L from '../public/freeway-layout.js';
import {buildSection,buildFarRing,buildLandmarks,lightPoints} from '../public/freeway-geometry.js';
import {alpineGeometry} from '../public/alpine-terrain.js';
import {ATLAS_WIDTH,ATLAS_HEIGHT,SIGNS,slotRect} from '../public/atlas-layout.js';

// Convert a world point of the ring back into road coordinates.
function roadCoords(X,Z){
 const a=Math.atan2(-Z,LOOP_RADIUS-X),s=wrapDistance(a*LOOP_RADIUS);
 return {s,x:LOOP_RADIUS-roadX(s)-Math.hypot(LOOP_RADIUS-X,Z)};
}
function checkGeometry(g,name){
 for(const [key,a] of Object.entries(g.attributes))for(let i=0;i<a.array.length;i++)assert(Number.isFinite(a.array[i]),`${name}: ${key} must be finite`);
 const n=g.attributes.position.count;for(const i of g.index.array)assert(i<n,`${name}: index out of range`);
}

function clearCorridor(g,name,group={start:0,count:g.index.count}){
 const p=g.attributes.position;
 for(let k=group.start;k<group.start+group.count;k+=3){
  const v=[0,1,2].map(j=>g.index.getX(k+j));const y=Math.max(...v.map(j=>p.getY(j))),low=Math.min(...v.map(j=>p.getY(j)));
  if(y<.08||low>5)continue; // road paint, or overhead structure
  const c=roadCoords(v.reduce((a,j)=>a+p.getX(j),0)/3,v.reduce((a,j)=>a+p.getZ(j),0)/3);
  assert(!(c.x>-8.7&&c.x<8.7),`${name}: solid geometry at s=${c.s.toFixed(1)} x=${c.x.toFixed(2)} y=${low.toFixed(2)}..${y.toFixed(2)}`);
 }
}

// Every section builds clean geometry inside a fixed budget, and nothing
// solid stands inside the corridor the car physics drives in (±8.7 m).
let total=0;
for(let i=0;i<L.SECTIONS;i++){
 const {geometry:g,triangles}=buildSection(i);checkGeometry(g,'section '+i);
 assert.equal(g.groups.length,2,'atlas and ground draw groups');assert(triangles<16000,`section ${i}: ${triangles} triangles`);total+=triangles;
 clearCorridor(g,'section '+i,g.groups[0]);
}
assert(total<500000);

// The far ring covers the full loop with one light mesh tagged by section.
const ring=buildFarRing();checkGeometry(ring,'far ring');assert(ring.index.count/3<40000);
const section=ring.attributes.section;let lo=Infinity,hi=-Infinity;for(let i=0;i<section.count;i++){lo=Math.min(lo,section.getX(i));hi=Math.max(hi,section.getX(i));}
assert.equal(lo,0);assert.equal(hi,L.SECTIONS-1);

// Portals and bridges.
const marks=buildLandmarks();assert.equal(marks.length,L.TUNNELS.length*2+L.BRIDGES.length);for(const m of marks){checkGeometry(m.geometry,m.name);clearCorridor(m.geometry,m.name);}

// Road sections meet the terrain on exact shared chords (no cracks).
const terrain=alpineGeometry(),tp=terrain.attributes.position;
for(let k=0;k<L.COLUMNS;k+=7){const s=k*L.COLUMN;for(const side of ['left','right']){const e=L.bandEdge(side,s),p=roadPoint(s,e.x);
 assert(Math.abs(e.X-p.x)<1e-6&&Math.abs(e.Z-p.z)<1e-6&&Math.abs(e.y-L.groundHeight(s,e.x))<1e-6);
 let found=false;for(let i=0;i<tp.count&&!found;i++)found=Math.abs(tp.getX(i)-e.X)<1e-3&&Math.abs(tp.getZ(i)-e.Z)<1e-3&&Math.abs(tp.getY(i)-e.y)<1e-3;assert(found,`terrain vertex on the ${side} band edge at s=${s}`);}}

// Lamps, signs and trees stay off the carriageway.
for(const s of L.lampStations())assert(!L.tunnelAt(s)&&L.tunnelDepth(s)<-14,'no median lamp in a tunnel');
for(const h of lightPoints())for(const v of [h.X,h.Y,h.Z])assert(Number.isFinite(v));
for(const g of L.GANTRIES)for(const sign of g.signs)assert(sign.slot>=0&&sign.slot<SIGNS.length);
for(let i=0;i<SIGNS.length;i++){const r=slotRect(i);assert(r.x>=0&&r.y>=0&&r.x+r.w<=ATLAS_WIDTH&&r.y+r.h<=ATLAS_HEIGHT);}
const trees=L.treePlacements();assert(trees.length>1000&&trees.length<6000);
for(const t of trees){assert([t.s,t.x,t.y,t.height].every(Number.isFinite));if(!L.tunnelAt(t.s))assert(t.x<L.ROAD_LEFT-4||t.x>L.pavedRight(t.s)+4,`tree on the road at s=${t.s.toFixed(0)} x=${t.x.toFixed(1)}`);}
console.log(`PASS freeway scenery: ${L.SECTIONS} finite sections (${total} triangles), clear ±8.7 m driving corridor, far ring with section tags, portals and bridges, crack-free terrain chords, lamps, signs and trees off the road`);
