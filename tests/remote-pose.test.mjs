import assert from 'node:assert/strict';
import {smoothRemote} from '../public/remote-pose.js';
const pose={x:2,distance:100,heading:Math.PI-.01,steer:0};smoothRemote(pose,{x:2,distance:101,heading:-Math.PI+.01,steer:.2},1/60);assert(pose.heading>Math.PI-.01);assert(pose.heading<Math.PI+.01);assert.equal(pose.x,2);assert(pose.steer>0);
smoothRemote(pose,{x:-2,distance:500,heading:0,steer:0},1/60);assert.equal(pose.distance,500);assert.equal(pose.x,-2);assert.equal(pose.heading,0);
smoothRemote(pose,{x:-4190,distance:500,heading:1.57,steer:0},1/60);assert.equal(pose.x,-4190);
console.log('PASS: remote heading follows shortest arc, straight travel has no sideways drift, recovery teleports cleanly.');
