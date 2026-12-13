import assert from 'node:assert/strict';
import {createRooms} from '../rooms.mjs';
import {unpackFleet} from '../public/traffic-snapshot.js';
import {ROAD} from '../public/track.js';
import {citySpawn} from '../public/streets.js';
import {TOP_SPEED} from '../public/cars.js';
let now=100;const rooms=createRooms(()=>now),users=[];
for(let i=0;i<20;i++){const u=rooms.join('northline-1','Driver '+i);assert(u.token);users.push(u);}
assert.equal(rooms.join('northline-1','Overflow').status,409);
const quick=rooms.join('','Quick');assert.equal(quick.room,'northline-2');assert.equal(rooms.list()[0].players,20);
// Players start at the meet, each in their own parking slot.
assert.equal(users[3].slot,3);assert.equal(users[3].distance,citySpawn(3).distance);assert.equal(users[3].x,citySpawn(3).x);
const local={x:2,distance:5000,speed:30,heading:0,steer:0,score:0};rooms.step(.05);
const a=rooms.state(users[0].token,local),b=rooms.state(users[1].token,local);
assert.equal(a.players.length,19);assert.deepEqual(a.fleet,b.fleet);
const fleet=unpackFleet(a.fleet);assert.equal(fleet.length,a.fleet.length,'every packed vehicle unpacks');assert(fleet.length>40&&fleet.length<=200,'the vehicles around the player');
// Race packets: a valid one reaches the other players, a forged one does not.
rooms.state(users[2].token,{...local,race:{id:'abc123',s0:5000,length:6437,clock:-2,done:0}});
assert.deepEqual(rooms.state(users[0].token,local).players.find(p=>p.name==='Driver 2').race,{id:'abc123',s0:5000,length:6437,clock:-2,done:0});
rooms.state(users[2].token,{...local,race:{id:'<script>',s0:5000,length:6437,clock:-2}});
assert.equal(rooms.state(users[0].token,local).players.find(p=>p.name==='Driver 2').race,null);
// Garage paint: other drivers see it cleaned; anything but '#rrggbb' is dropped.
rooms.state(users[3].token,{...local,paint:'#A8121A'});assert.equal(rooms.state(users[0].token,local).players.find(p=>p.name==='Driver 3').paint,'#a8121a');
rooms.state(users[3].token,{...local,paint:'url(evil)'});assert.equal(rooms.state(users[0].token,local).players.find(p=>p.name==='Driver 3').paint,null);
assert.equal(rooms.state(users[0].token,local).players.find(p=>p.name==='Driver 4').paint,null,'no paint until one is sent');
// The car: other drivers see which one (the SVJ at its top speed); anything else is the M4.
rooms.state(users[5].token,{...local,car:'aventador',speed:97});let five=rooms.state(users[0].token,local).players.find(p=>p.name==='Driver 5');assert.equal(five.car,'aventador');assert.equal(five.speed,97);
rooms.state(users[5].token,{...local,car:'<img src=x>',speed:900});five=rooms.state(users[0].token,local).players.find(p=>p.name==='Driver 5');assert.equal(five.car,'bmw');assert.equal(five.speed,TOP_SPEED);
rooms.state(users[5].token,{...local,car:'toString'});assert.equal(rooms.state(users[0].token,local).players.find(p=>p.name==='Driver 5').car,'bmw','only the garage\'s own cars');
assert.equal(rooms.state(users[0].token,local).players.find(p=>p.name==='Driver 6').car,'bmw','the M4 until a car is sent');
rooms.state(users[5].token,{...local,car:'p1',speed:97.2});assert.equal(rooms.state(users[0].token,local).players.find(p=>p.name==='Driver 5').car,'p1','the P1');
// The plate: other drivers see the text and style chosen in the garage,
// cleaned; a blank or junk plate is none (they get a made-up one).
const seven=()=>rooms.state(users[0].token,local).players.find(p=>p.name==='Driver 7');
assert.equal(seven().plate,null,'no plate until one is sent');assert.equal(seven().plateStyle,'white');
rooms.state(users[7].token,{...local,plate:'akko <1>',plateStyle:'black'});assert.equal(seven().plate,'AKKO 1');assert.equal(seven().plateStyle,'black');
rooms.state(users[7].token,{...local,plate:'   ',plateStyle:'__proto__'});assert.equal(seven().plate,null);assert.equal(seven().plateStyle,'white');
rooms.state(users[7].token,{...local,plate:{toString:()=>'HACK'},plateStyle:['black']});assert.equal(seven().plate,null);assert.equal(seven().plateStyle,'white');
rooms.state(users[7].token,{...local,plate:'TOOLONGPLATE99',plateStyle:'white'});assert(seven().plate.length<=8,'as long as a plate holds');
assert.equal(rooms.state('invalid',local).status,401);assert.equal(rooms.state(users[0].token,{...local,x:NaN}).status,400);
// Use the same session from Westport to the on-ramp and back.
for(const pose of [citySpawn(3),{x:2,distance:ROAD.westport.start+40,heading:.01},citySpawn(3)]){
 rooms.state(users[7].token,{...local,...pose});
 const peer=seven();assert.equal(peer.x,pose.x);assert.equal(peer.distance,pose.distance);assert.equal(peer.heading,pose.heading);
}
rooms.leave(users[3].token);assert.equal(rooms.join('northline-1','Rejoin').slot,3);
rooms.leave(users[0].token);assert.equal(rooms.list()[0].players,19);now+=11000;assert(rooms.list().every(r=>r.players===0));assert.equal(rooms.state(users[1].token,local).status,401);
console.log('PASS 20-player rooms, capacity, Quick Join, meet slots, packed shared traffic, race packets, paint, the car and its speed, the plate, validation, leave and expiry');
