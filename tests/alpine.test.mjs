import assert from 'node:assert/strict';
import {alpineGeometry,alpineHeight} from '../public/alpine-terrain.js';
import {LOOP_RADIUS,LOOP_LENGTH,roadX} from '../public/route.js';
const g=alpineGeometry();assert(g.index.count/3<=40000);for(const a of Object.values(g.attributes))assert([...a.array].every(Number.isFinite));
for(let s=0;s<LOOP_LENGTH;s+=10)for(const x of [-30,0,9])assert(alpineHeight(LOOP_RADIUS-roadX(s)-x,s/LOOP_RADIUS)<-.5,'Mountains never intersect road or meet');
assert(alpineHeight(LOOP_RADIUS-62,0)<-.5);for(let a=0;a<6.28;a+=.1){assert(alpineHeight(1000,a)<-6);assert(Math.abs(alpineHeight(3000,a)-alpineHeight(3000,a+Math.PI*2))<1e-8);}
assert(g.attributes.normal.getY(0)>0);console.log('PASS alpine terrain finite geometry, under 40k triangles, periodic seam, submerged lake bed and full-loop road clearance');
