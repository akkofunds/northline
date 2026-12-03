import assert from 'node:assert/strict';
import {QUALITY} from '../public/performance.js';
assert(QUALITY.low.chunks<QUALITY.high.chunks);assert.equal(QUALITY.low.shadows,false);assert.equal(QUALITY.low.mirror,false);assert.equal(QUALITY.low.pixelRatio,1);assert.equal(QUALITY.low.minRatio,1);assert.equal(QUALITY.low.traffic,QUALITY.high.traffic);
console.log('PASS: low graphics stays full-size and does not reduce traffic density.');
