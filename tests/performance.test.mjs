import assert from 'node:assert/strict';
import {QUALITY,QUALITY_NAMES,renderScale} from '../public/performance.js';
// Five presets, each one at least as rich as the one below it.
assert.deepEqual(QUALITY_NAMES,['low','balanced','high','ultra','max']);
for(let i=1;i<QUALITY_NAMES.length;i++){const a=QUALITY[QUALITY_NAMES[i-1]],b=QUALITY[QUALITY_NAMES[i]];
 for(const k of ['shadows','traffic','trafficRange','worldRange','cityRange','lampLights','bloom','wet','towerGlass','towerFrames','reflections'])assert(b[k]>=a[k],`${QUALITY_NAMES[i]}.${k} >= ${QUALITY_NAMES[i-1]}.${k}`);
 assert(renderScale(b,2)>=renderScale(a,2));}
// Low: no HDR effects, no shadows, native resolution, the full car and the near city only.
assert.equal(QUALITY.low.post,false);assert.equal(QUALITY.low.shadows,0);assert.equal(renderScale(QUALITY.low,2),2);assert.equal(QUALITY.low.lean,true);assert.equal(QUALITY.low.outerCity,false);
// MAX: ambient occlusion, the sharpest shadows, wet roads, the whole city.
for(const q of Object.values(QUALITY))for(const dpr of [1,1.25,1.5,2,3])assert.equal(renderScale(q,dpr),dpr);assert.equal(QUALITY.max.ao,true);assert.equal(QUALITY.max.shadows,4096);assert(QUALITY.max.wet>QUALITY.ultra.wet);

// Dynamic resolution remains a separately tested opt-in controller.
import {DynamicResolution,MotionExposure} from '../public/performance.js';
for(const q of [QUALITY.low,QUALITY.balanced]){assert.equal(q.shadows,0);assert.equal(q.physical,false);assert.equal(renderScale(q,3),3);assert(!q.dynamic);}
for(const q of [QUALITY.high,QUALITY.ultra,QUALITY.max]){assert(q.physical&&q.shadows&&q.wet&&q.bloom);}
const device=full=>scale=>Math.max(1/60,scale*scale/full),drive=(d,frame,seconds)=>{let changes=0;for(let t=0;t<seconds;){const dt=frame(d.scale);t+=dt;if(d.update(dt))changes++;}return changes;};
{const d=new DynamicResolution({min:.6}),chromebook=device(30);drive(d,chromebook,20);
 const fps=1/chromebook(d.scale);assert(d.scale<1&&d.scale>=.6&&fps>50,`settles at ${d.scale} (${fps.toFixed(0)} fps)`);
 const hunting=drive(d,chromebook,120);assert(hunting<=4,`${hunting} changes in two minutes`);
 const slow=new DynamicResolution({min:.6});drive(slow,device(10),20);assert.equal(slow.scale,.6,'never below the floor');
 drive(d,device(90),30);assert.equal(d.scale,1,'climbs back once the frames come at 60 fps');
 const steady=new DynamicResolution();assert.equal(drive(steady,device(90),60),0);assert.equal(steady.scale,1);
 assert.equal(steady.update(2),0,'a two-second stall is ignored');assert.equal(steady.scale,1);
 steady.scale=.7;steady.reset(.6);assert.equal(steady.scale,1);assert.equal(steady.min,.6);}
console.log('PASS five graphics presets from Low to MAX, each at least as rich as the last; Low/Balanced hold DPR 1');

{
 const motion=new MotionExposure();
 function settle(fps){
  for(let i=0;i<2*fps;i++)assert.ok(motion.update(48,.4,1/fps,.65));
  return motion.forward;
 }
 const fast=settle(60),mid=settle(30),slow=settle(20);
 assert.ok(fast>0&&fast<mid&&mid<slow);
 const right=motion.turn;
 motion.update(48,-.4,1/20,.65);
 assert.ok(Math.abs(motion.turn+right)<.001);
 assert.equal(motion.update(0,.5,1/20,1),false);
 assert.equal(motion.update(60,.5,1/20,0),false);
 assert.equal(motion.forward,0);assert.equal(motion.turn,0);
 assert.equal(motion.update(60,1,.5,1),true);
 assert.ok(motion.forward<=1.55);
}
