import test from 'node:test';
import assert from 'node:assert/strict';
import { QUALITY, DENSITY } from '../public/performance.js';

test('Chromebook presets: no shadows, 1x pixels, shorter fog, same traffic', () => {
  for (const q of ['low', 'balanced']) {
    assert.equal(QUALITY[q].shadows, false);
    assert.equal(QUALITY[q].pixelRatio, 1);
    assert.equal(QUALITY[q].carKind, 'lambert');
  }
  assert(QUALITY.low.fogFar < QUALITY.balanced.fogFar && QUALITY.balanced.fogFar < QUALITY.high.fogFar);
  assert(QUALITY.low.detail < QUALITY.high.detail);
  assert(QUALITY.low.trafficRange <= QUALITY.low.fogFar);
  assert.equal(QUALITY.low.density, QUALITY.high.density, 'graphics never thin out the traffic');
  assert(DENSITY.light < DENSITY.busy && DENSITY.busy < DENSITY.heavy);
});
