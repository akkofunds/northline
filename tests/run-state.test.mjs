import assert from 'node:assert/strict';
import {RunState} from '../public/run-state.js';
const run=new RunState();assert(run.step(.016,[{id:'wall',impact:8}]));for(let i=0;i<600;i++)assert.equal(run.step(1/60,[{id:'wall',impact:8}]),false);
for(let i=0;i<100;i++){run.step(1,[]);assert(run.step(.016,[{id:'wall',impact:8},{id:'car',impact:15}]),'Collisions must keep working without ending the drive');}
assert.equal('crashes' in run,false);assert.equal('lost' in run,false);run.reset();assert.equal(run.contacts.size,0);assert.equal(run.step(.016,[{id:'wall',impact:0}]),false);
console.log('PASS unlimited impacts, contact deduplication, reset and stationary contacts');
