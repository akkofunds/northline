import assert from 'node:assert/strict';
import test from 'node:test';
import {sunPosition,moonPosition,centralClock,windowShare,lightLevels,skyAt,skyDirection,TIME_MODES} from '../public/daylight.js';

// Minute (UTC) at which the sun's upper limb crosses the horizon, scanning a window.
function crossings(from,to){
 const out=[];let prev=null;
 for(let t=from;t<to;t+=60000){const e=sunPosition(new Date(t)).elevation;if(prev!==null&&(prev<-.27)!==(e<-.27))out.push(t);prev=e;}
 return out;
}
const near=(t,iso,minutes)=>assert.ok(Math.abs(t-Date.parse(iso))<=minutes*60000,`${new Date(t).toISOString()} is not within ${minutes} min of ${iso}`);

test('sunrise and sunset over Chicago match the almanac', ()=>{
 // 10 December 2026: sunrise 7:06 CST, sunset 4:21 CST.
 const [rise,set]=crossings(Date.UTC(2026,11,10,10),Date.UTC(2026,11,11,2));
 near(rise,'2026-12-10T13:06:00Z',5);near(set,'2026-12-10T22:21:00Z',5);
 // 21 June 2026: sunrise 5:15 CDT, sunset 8:29 CDT.
 const [rise2,set2]=crossings(Date.UTC(2026,5,21,8),Date.UTC(2026,5,22,4));
 near(rise2,'2026-06-21T10:15:00Z',5);near(set2,'2026-06-22T01:29:00Z',5);
});

test('the sun at noon stands where the season puts it', ()=>{
 let winter=-90,summer=-90;
 for(let m=0;m<24*60;m+=2){winter=Math.max(winter,sunPosition(new Date(Date.UTC(2026,11,21)+m*60000)).elevation);summer=Math.max(summer,sunPosition(new Date(Date.UTC(2026,5,21)+m*60000)).elevation);}
 assert.ok(Math.abs(winter-24.7)<.5,`winter solstice noon ${winter}`);
 assert.ok(Math.abs(summer-71.6)<.5,`summer solstice noon ${summer}`);
 // Morning sun in the east, evening sun in the west.
 assert.ok(Math.abs(sunPosition(new Date('2026-03-20T13:30:00Z')).azimuth-95)<15);
 assert.ok(Math.abs(sunPosition(new Date('2026-03-20T23:30:00Z')).azimuth-265)<15);
});

test('the clock reads Central Time, CST in winter and CDT in summer', ()=>{
 const winter=centralClock(new Date('2026-12-10T18:00:00Z'));
 assert.equal(winter.hour,12);assert.equal(winter.minute,0);assert.equal(winter.zone,'CST');assert.equal(winter.weekday,'Thu');
 const summer=centralClock(new Date('2026-07-01T18:00:00Z'));
 assert.equal(summer.hour,13);assert.equal(summer.zone,'CDT');
 // The switch: 2 a.m. on the second Sunday in March, 2 a.m. on the first Sunday in November.
 assert.equal(centralClock(new Date('2026-03-08T07:59:00Z')).zone,'CST');
 assert.equal(centralClock(new Date('2026-03-08T08:01:00Z')).zone,'CDT');
 assert.equal(centralClock(new Date('2026-11-01T06:59:00Z')).zone,'CDT');
 assert.equal(centralClock(new Date('2026-11-01T07:01:00Z')).zone,'CST');
});

test('the moon shows its real phase', ()=>{
 assert.ok(moonPosition(new Date('2025-01-13T22:27:00Z')).illumination>.98,'full moon');
 assert.ok(moonPosition(new Date('2025-01-29T12:36:00Z')).illumination<.02,'new moon');
 const quarter=moonPosition(new Date('2025-01-21T20:31:00Z')).illumination;
 assert.ok(quarter>.35&&quarter<.65,`last quarter ${quarter}`);
});

test('lamps, stars and lit windows follow the light and the hour', ()=>{
 const night=lightLevels(-30),day=lightLevels(30),dusk=lightLevels(-2);
 assert.equal(night.lamps,1);assert.equal(night.stars,1);assert.equal(night.day,0);
 assert.equal(day.lamps,0);assert.equal(day.stars,0);assert.equal(day.day,1);
 assert.ok(dusk.lamps>.5&&dusk.lamps<1&&dusk.twilight>.5);
 const work=windowShare(10,'Wed'),late=windowShare(2,'Wed'),evening=windowShare(20,'Wed'),sunday=windowShare(10,'Sun');
 assert.ok(work.office>late.office*4,'offices fill up in the morning');
 assert.ok(sunday.office<work.office/2,'and stay empty at the weekend');
 assert.ok(evening.home>work.home*2,'homes light up in the evening');
});

test('fixed skies for the time-of-day setting', ()=>{
 assert.deepEqual([...TIME_MODES],['live','day','sunset','night']);
 assert.ok(skyAt('day').sun.elevation>30);
 const sunset=skyAt('sunset').sun.elevation;assert.ok(sunset>0&&sunset<5);
 assert.ok(skyAt('night').sun.elevation<-18);
 const live=skyAt('live',new Date('2026-12-10T18:00:00Z'));
 assert.equal(live.mode,'live');assert.equal(live.clock.hour,12);assert.ok(live.sun.elevation>20);
 const up=skyDirection(90,0),east=skyDirection(0,90);
 assert.ok(Math.abs(up[1]-1)<1e-9);assert.ok(Math.abs(east[0]-1)<1e-9&&Math.abs(east[2])<1e-9);
});
