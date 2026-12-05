import assert from 'node:assert/strict';
import {mapProjection} from '../public/map-transform.js';
import {LOOP_LENGTH,roadHeading} from '../public/route.js';
for(let distance=0;distance<LOOP_LENGTH;distance+=173){
 const p=mapProjection(distance,2,roadHeading(distance));
 assert.deepEqual(p(distance,2),[320,320]);
 const ahead=p(distance+1,2);assert(ahead[1]<320);assert(Math.abs(ahead[0]-320)<.01,'Forward road remains upward across the loop');
}
const rotated=mapProjection(0,0,Math.PI/2);assert(rotated(0,1)[1]<320,'Right-facing driver rotates world so right becomes up');
console.log('PASS heading-up map: centered player, forward-up projection, entire loop and right turn');
