import assert from 'node:assert/strict';
import {QUALITY,QUALITY_NAMES,renderScale} from '../public/performance.js';
// Five presets, each one at least as rich as the one below it.
assert.deepEqual(QUALITY_NAMES,['low','balanced','high','ultra','max']);
for(let i=1;i<QUALITY_NAMES.length;i++){const a=QUALITY[QUALITY_NAMES[i-1]],b=QUALITY[QUALITY_NAMES[i]];
 for(const k of ['shadows','traffic','trafficRange','worldRange','cityRange','lampLights','bloom','wet','towerGlass','towerFrames','reflections'])assert(b[k]>=a[k],`${QUALITY_NAMES[i]}.${k} >= ${QUALITY_NAMES[i-1]}.${k}`);
 assert(renderScale(b,2)>=renderScale(a,2));}
// Low: no post-processing, no shadows, native resolution, the light car and the near city only.
assert.equal(QUALITY.low.post,false);assert.equal(QUALITY.low.shadows,0);assert.equal(renderScale(QUALITY.low,2),1);assert.equal(QUALITY.low.lowCar,true);assert.equal(QUALITY.low.outerCity,false);
// MAX: supersampled, ambient occlusion, the sharpest shadows, wet roads, the whole city.
assert(renderScale(QUALITY.max,1)>1);assert.equal(QUALITY.max.ao,true);assert.equal(QUALITY.max.shadows,4096);assert(QUALITY.max.wet>QUALITY.ultra.wet);
console.log('PASS five graphics presets from Low to MAX, each at least as rich as the last');
