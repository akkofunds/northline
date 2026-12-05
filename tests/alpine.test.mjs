import assert from 'node:assert/strict';
import {alpineGeometry,alpineHeight} from '../public/alpine-terrain.js';
import {LOOP_RADIUS,LOOP_LENGTH,roadX} from '../public/route.js';
import {tunnelAt,tunnelDepth,BORE} from '../public/freeway-layout.js';
const g=alpineGeometry();assert(g.index.count/3<=40000);for(const a of Object.values(g.attributes))assert([...a.array].every(Number.isFinite));
// Open road: the ground stays below the carriageway. Tunnels: the hill covers the bore.
// The last 15 m before a portal is the cutting; the terrain leaves the road band open there.
for(let s=0;s<LOOP_LENGTH;s+=10)for(const x of [-30,0,9]){const h=alpineHeight(LOOP_RADIUS-roadX(s)-x,s/LOOP_RADIUS);if(tunnelAt(s))assert(h>BORE.ceiling+2,'Tunnel cover stays above the bore');else if(tunnelDepth(s)<-15)assert(h<-.5,'Mountains never intersect road or meet');}
const g2=alpineGeometry(),p=g2.attributes.position;let open=0;for(let i=0;i<g2.index.count;i+=3){const v=[0,1,2].map(k=>g2.index.getX(i+k));const cx=v.reduce((a,j)=>a+p.getX(j),0)/3,cz=v.reduce((a,j)=>a+p.getZ(j),0)/3,cy=v.reduce((a,j)=>a+p.getY(j),0)/3;const a=Math.atan2(-cz,LOOP_RADIUS-cx),sd=((a*LOOP_RADIUS)%LOOP_LENGTH+LOOP_LENGTH)%LOOP_LENGTH,lat=LOOP_RADIUS-roadX(sd)-Math.hypot(LOOP_RADIUS-cx,cz);if(lat>-29&&lat<8.5&&!tunnelAt(sd)&&cy>-.5)open++;}
assert.equal(open,0,'No terrain triangle covers the open carriageway');
assert(alpineHeight(LOOP_RADIUS-62,0)<-.5);for(let a=0;a<6.28;a+=.1){assert(alpineHeight(1000,a)<-6);assert(Math.abs(alpineHeight(3000,a)-alpineHeight(3000,a+Math.PI*2))<1e-8);}
assert(g.attributes.normal.getY(0)>0);console.log('PASS alpine terrain finite geometry, under 40k triangles, periodic seam, submerged lake bed, full-loop road clearance and tunnel cover');
