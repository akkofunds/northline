import assert from 'node:assert/strict';
import {selectWorld} from '../public/drive-world.js';
import {stepCircuitTraffic} from '../public/circuit-traffic.js';
import {setRouteSeed,roadX,meetSpawn} from '../public/route.js';
const world=selectWorld(null,38127);setRouteSeed(world.seed);stepCircuitTraffic(world.fleet,[],5);
const before=structuredClone(world.fleet),road=Array.from({length:94},(_,i)=>roadX(i*100)),parking=meetSpawn();
for(let i=0;i<10;i++){assert.equal(selectWorld(world),world);assert.equal(selectWorld(world,38127),world);assert.deepEqual(world.fleet,before);assert.deepEqual(Array.from({length:94},(_,j)=>roadX(j*100)),road);assert.deepEqual(meetSpawn(),parking);}
const joined=selectWorld(world,84);assert.notEqual(joined,world);assert.equal(joined.seed,84);assert.equal(selectWorld(joined),joined);
console.log('PASS reset preserves live traffic, clock, map and parking; different shared world replaces it');
