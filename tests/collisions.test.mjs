import assert from 'node:assert/strict';
import {createVehicle,stepVehicle} from '../public/driving.js';
import {overlapCars,resolveImpact,resolveBarriers} from '../public/collisions.js';
const car=(x,z,heading=0)=>({x,z,heading,width:2,length:4.65});
assert.equal(overlapCars(car(0,0),car(3,0)),null);
assert.equal(overlapCars(car(0,0),car(0,5)),null);
assert(overlapCars(car(0,0),car(0,4)));
assert(overlapCars(car(0,0,Math.PI/2),car(2.5,0)));
const v=createVehicle();v.x=0;v.speed=40;const hit=overlapCars(car(0,0),car(0,4));const impact=resolveImpact(v,hit,{x:0,z:20},1450);assert.equal(impact,20);assert(v.speed<40&&v.speed>20);assert(v.distance<0);
const match=createVehicle();match.speed=20;assert.equal(resolveImpact(match,hit,{x:0,z:20},1450),0);assert.equal(match.speed,20);
const wall=createVehicle();wall.x=8;wall.speed=30;wall.heading=.2;const contacts=resolveBarriers(wall,0);assert(contacts.length);assert(wall.x<7.7);assert(contacts[0].impact>0);assert(wall.speed>25);
const away=createVehicle();away.x=8;away.heading=-.2;away.speed=20;assert.equal(resolveBarriers(away,0)[0].impact,0);
// At the runtime's 120 Hz substep, a 300 km/h approach cannot skip a full car.
const fast=createVehicle();fast.x=0;fast.speed=84;let collided=false;
for(let i=0;i<40;i++){stepVehicle(fast,{throttle:1,brake:0,steer:0},1/120);if(overlapCars(car(fast.x,fast.distance),car(0,12))){collided=true;break;}}
assert(collided);
console.log('PASS: rotated bounds, separated cars, rear-end closing speed, matched-speed contact, barrier glances, separating contact and high-speed substeps.');
