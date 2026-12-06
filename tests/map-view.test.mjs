import assert from 'node:assert/strict';
import {MapCamera,fitChase,clipPath,clipPolygon} from '../public/map-view.js';
import {routeStatus,formatMiles,TUNNEL_NAMES} from '../public/route-map.js';
import {roadPoint,roadHeading,LOOP_LENGTH,LOOP_RADIUS} from '../public/route.js';
import {TUNNELS} from '../public/freeway-layout.js';

// The dashboard's chase camera: the car sits on its reference row, the road
// ahead rises toward the horizon row, +x lateral is screen right and points
// behind the camera are clipped, all the way round the loop.
for(let distance=0;distance<LOOP_LENGTH;distance+=611){
 const car=roadPoint(distance,2),yaw=distance/LOOP_RADIUS+roadHeading(distance),fx=Math.sin(yaw),fz=-Math.cos(yaw);
 const cam=new MapCamera().set([car.x-fx*56,58,car.z-fz*56],[car.x+fx*130,0,car.z+fz*130],1,150,0,4);
 fitChase(cam,[car.x,0,car.z],40,160);
 const p=cam.project(car.x,0,car.z);assert(Math.abs(p[0]-150)<1e-6&&Math.abs(p[1]-160)<1e-6,'car on its reference row');
 assert(Math.abs(cam.horizon()-40)<1e-6,'horizon on its row');
 const ahead=roadPoint(distance+60,2),q=cam.project(ahead.x,0,ahead.z);
 assert(q[1]<160&&q[1]>40&&Math.abs(q[0]-150)<20,`road ahead rises toward the horizon at ${distance}`);
 const far=roadPoint(distance+2000,2),r=cam.project(far.x,0,far.z);if(r)assert(r[1]>40,'ground stays below the horizon');
 assert.equal(cam.project(car.x-fx*80,0,car.z-fz*80),null,'points behind the camera are clipped');
 const right=roadPoint(distance,9),s=cam.project(right.x,0,right.z);assert(s[0]>150,'+x lateral is screen right');
}

// Near-plane clipping splits paths and trims polygons.
const runs=clipPath([[0,0,10],[0,0,-10],[0,0,-5],[0,0,8]],2);
assert.equal(runs.length,2);assert.deepEqual(runs[0].at(-1),[0,0,2]);assert.deepEqual(runs[1][0],[0,0,2]);
const poly=clipPolygon([[-1,0,10],[1,0,10],[1,0,-10],[-1,0,-10]],2);
assert.equal(poly.length,4);assert(poly.every(v=>v[2]>=2));

// Route status: the area you are in and what comes next, in miles, every lap.
const [summit,glacier]=TUNNELS;
assert.equal(routeStatus(summit.start+10,0).area,TUNNEL_NAMES[0]);
assert.equal(routeStatus(glacier.start+10,0).area,TUNNEL_NAMES[1]);
assert.equal(routeStatus(summit.start+10,0).next,'EXIT '+formatMiles(summit.end-summit.start-10));
assert.equal(routeStatus(summit.start-800,0).next,'SUMMIT TUNNEL 0.5 MI');
assert.equal(routeStatus(summit.start-800+LOOP_LENGTH*3,0).next,'SUMMIT TUNNEL 0.5 MI');
assert.equal(routeStatus(9300,38).area,'NORTHLINE MEET');assert.equal(routeStatus(300,20).area,'ENTRY RAMP');assert.equal(routeStatus(1200,2).area,'NORTHLINE FWY');
assert.equal(formatMiles(1609.344),'1.0 MI');assert.equal(formatMiles(30),'100 FT');assert.equal(formatMiles(5),'50 FT');
console.log('PASS 3D dashboard map: chase camera framing and handedness around the loop, near-plane clipping, tunnel/meet status and mile formatting');
