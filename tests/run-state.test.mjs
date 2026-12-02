import assert from 'node:assert/strict';import {RunState} from '../public/run-state.js';import {createVehicle,stepVehicle} from '../public/driving.js';
const run=new RunState();assert(run.step(.016,[{id:'wall',impact:8}]));for(let i=0;i<600;i++)assert.equal(run.step(1/60,[{id:'wall',impact:8}]),false);assert.equal(run.crashes,1);assert.equal(run.lost,false);
for(let count=2;count<=5;count++){run.step(1,[]);assert(run.step(.016,[{id:'wall',impact:8},{id:'car',impact:15}]));assert.equal(run.crashes,count);assert.equal(run.lost,count===5);}
run.step(2,[]);assert.equal(run.step(.016,[{id:'new',impact:20}]),false);assert.equal(run.crashes,5);
run.reset();assert.equal(run.crashes,0);assert.equal(run.lost,false);assert.equal(run.contacts.size,0);assert.equal(run.step(.016,[{id:'wall',impact:0}]),false);
const v=createVehicle();v.speed=70;for(let i=0;i<180;i++)stepVehicle(v,{throttle:1,brake:0,steer:1,assisted:true},1/60);assert(v.lateral<7.6);for(let i=0;i<120;i++)stepVehicle(v,{throttle:0,brake:0,steer:0,assisted:true},1/60);assert(Math.abs(v.lateral)<.1);
console.log('PASS: loss exactly on crash five; one scrape counts once; simultaneous impacts count once; stopped contact ignored; loss cannot increment; reset restores run; high-speed steering capped; steering returns to center.');
