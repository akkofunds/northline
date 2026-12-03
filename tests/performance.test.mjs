import assert from 'node:assert/strict';
import {QUALITY,adaptiveRatio} from '../public/performance.js';
assert(QUALITY.low.traffic<QUALITY.high.traffic);assert(QUALITY.low.chunks<QUALITY.high.chunks);assert.equal(QUALITY.low.shadows,false);assert.equal(QUALITY.low.mirror,false);
let scale=.7;for(let i=0;i<100;i++)scale=adaptiveRatio(scale,30,QUALITY.low);assert.equal(scale,.45);for(let i=0;i<100;i++)scale=adaptiveRatio(scale,80,QUALITY.low);assert.equal(scale,.7);assert.equal(adaptiveRatio(.6,60,QUALITY.low),.6);
console.log('PASS: low preset reduces work; adaptive resolution respects its bounds and stays stable at target frame rate.');
