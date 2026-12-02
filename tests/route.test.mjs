import assert from 'node:assert/strict';
import {roadX,roadSlope,roadHeading} from '../public/route.js';
for(let s=-1000;s<30000;s+=3){assert(Number.isFinite(roadX(s)));const numerical=(roadX(s+.01)-roadX(s-.01))/.02;assert(Math.abs(numerical-roadSlope(s))<.000001);assert(Math.abs(roadHeading(s))<.55);assert(Math.abs(roadHeading(s+3)-roadHeading(s))<.03);}
assert(Math.abs(roadSlope(0))<.001);assert(Math.abs(roadX(500)-roadX(0))>30);
console.log('PASS: continuous route positions and tangents across chunk boundaries and 30 km; straight spawn and substantial bends.');
