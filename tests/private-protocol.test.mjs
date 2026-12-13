import {citySpawn} from '../public/streets.js';
import {TOTAL_TRAFFIC} from '../public/circuit-traffic.js';
import {TRAFFIC_CONFIG} from '../public/traffic-config.js';
import assert from 'node:assert/strict';
import {TOP_SPEED} from '../public/cars.js';
import {createCircuitTraffic} from '../public/circuit-traffic.js';
globalThis.addEventListener=()=>{};
const {Convoy}=await import('../public/multiplayer.js');
const host=new Convoy(()=>{},()=>{}),client=new Convoy(()=>{},()=>{}),packets=[];
host.peer={id:'host'};host.isHost=true;host.code='test-room';host.links.set('client',{open:true,send:packet=>packets.push(JSON.parse(JSON.stringify(packet)))});
host.tick(1000,{seed:42,x:2,distance:100,speed:0,heading:0,steer:0,score:0},createCircuitTraffic(42));
assert.equal(packets.filter(p=>p.type==='fleet').length,Math.ceil(TOTAL_TRAFFIC/TRAFFIC_CONFIG.packetSize));for(const packet of packets)assert(Buffer.byteLength(JSON.stringify(packet))<16000,'Each JSON packet fits the private transport');
const handlers={};client.peer={id:'client'};client.attach({on:(name,fn)=>handlers[name]=fn},'test-room');
for(const p of packets)handlers.data(p);
assert.equal(client.snapshot.fleet.length,TOTAL_TRAFFIC);assert.equal(client.players.get('host').distance,100);
host.tick(1101,{seed:42,x:2,distance:110,speed:0,heading:0,steer:0,score:0},createCircuitTraffic(42));handlers.data(packets.at(-1));assert.equal(client.snapshot.fleet.length,TOTAL_TRAFFIC);assert.equal(client.players.get('host').distance,110);
// Garage paint travels with the driving state, checked on arrival.
host.tick(1202,{seed:42,x:2,distance:120,speed:0,heading:0,steer:0,score:0,paint:'#1747B8'},createCircuitTraffic(42));handlers.data(packets.at(-1));assert.equal(client.players.get('host').paint,'#1747b8');
host.tick(1303,{seed:42,x:2,distance:130,speed:0,heading:0,steer:0,score:0,paint:'red;}'},createCircuitTraffic(42));handlers.data(packets.at(-1));assert.equal(client.players.get('host').paint,null);
// So does the car: the SVJ at its top speed; anything unknown is the M4.
host.tick(1404,{seed:42,x:2,distance:140,speed:97,heading:0,steer:0,score:0,car:'aventador'},createCircuitTraffic(42));handlers.data(packets.at(-1));assert.equal(client.players.get('host').car,'aventador');assert.equal(client.players.get('host').speed,97);
host.tick(1505,{seed:42,x:2,distance:150,speed:900,heading:0,steer:0,score:0,car:'__proto__'},createCircuitTraffic(42));handlers.data(packets.at(-1));assert.equal(client.players.get('host').car,'bmw');assert.equal(client.players.get('host').speed,TOP_SPEED);
host.tick(1606,{seed:42,x:2,distance:160,speed:97.2,heading:0,steer:0,score:0,car:'p1'},createCircuitTraffic(42));handlers.data(packets.at(-1));assert.equal(client.players.get('host').car,'p1');
// And the plate, the text and style from the garage, cleaned on arrival.
host.tick(1707,{seed:42,x:2,distance:170,speed:0,heading:0,steer:0,score:0,plate:'svj 01!',plateStyle:'black'},createCircuitTraffic(42));handlers.data(packets.at(-1));assert.equal(client.players.get('host').plate,'SVJ 01');assert.equal(client.players.get('host').plateStyle,'black');
host.tick(1808,{seed:42,x:2,distance:180,speed:0,heading:0,steer:0,score:0,plate:42,plateStyle:'constructor'},createCircuitTraffic(42));handlers.data(packets.at(-1));assert.equal(client.players.get('host').plate,null);assert.equal(client.players.get('host').plateStyle,'white');
const spawn=citySpawn(2);
host.tick(1909,{seed:42,...spawn,speed:0,steer:0,score:0},createCircuitTraffic(42));
handlers.data(packets.at(-1));
for(const [field,value] of Object.entries(spawn))assert.equal(client.players.get('host')[field],value);
console.log('PASS actual Convoy protocol: bounded packet size, all shared cars reassembled, player updates retain the shared fleet, paint, car and plate checked');
