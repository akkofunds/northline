import test from 'node:test';
import assert from 'node:assert/strict';
import {createRooms} from '../rooms.mjs';
import {RoomClock,roomSky} from '../public/room-sky.js';
import {forecast} from '../public/weather.js';
import {startWoodland,updateWoodLight,groundLight} from '../public/forest-light.js';
import {treeSites} from '../public/woodland-layout.js';

test('a public room keeps its first sky through host departure and resets when empty',()=>{
 let now=1e6;
 const rooms=createRooms(()=>now);
 const first=rooms.join('gp-1','First','gp',{time:'sunset',weather:'rain',since:-1});
 now+=4500;
 const second=rooms.join('gp-1','Next','gp',{time:'night',weather:'snow'});
 assert.deepEqual(first.sky,{since:1e6,time:'sunset',weather:'rain'});
 assert.deepEqual(second.sky,first.sky);
 assert.equal(second.now-first.now,4500);
 rooms.leave(first.token);
 const third=rooms.join('gp-1','Third','gp');
 assert.deepEqual(third.sky,first.sky);
 rooms.leave(third.token);rooms.leave(second.token);
 const fresh=rooms.join('gp-1','New','gp',{weather:'__proto__',time:'constructor'});
 assert.deepEqual(fresh.sky,{since:now,time:'day',weather:'changing'});
});

test('two different local clocks seek to one forecast with the same drying history',()=>{
 const sky=roomSky({time:'live',weather:'changing'},100000);
 const a=new RoomClock(),b=new RoomClock();
 a.observe(sky,100030,3000,3060);
 b.observe(sky,428010,0,20);
 const t=a.elapsed(332000);
 assert.equal(t,329);
 assert.equal(t,b.elapsed(1000));
 assert.equal(a.now(332000),b.now(1000));
 const fa=forecast(),fb=forecast();
 for(let i=0;i<300;i++)fa.update(.03,false,i);
 fb.set('snow',true);
 fb.set('changing');
 fa.update(.016,false,t);fb.update(.07,false,t);
 assert.deepEqual(fa.state,fb.state);
 assert(fa.state.wet>fa.state.rain);
 const earlier=b.elapsed(1100);
 b.observe(sky,429500,500,1100);
 assert.equal(b.elapsed(1100),earlier);
 assert.equal(b.sky.time,'live');
 b.clear();assert.equal(b.sky,null);
});

test('the same trees shade the same world coordinates across map tiles and detail levels',()=>{
 const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <lights_fragment_end>'};
 groundLight(shader);
 const map=shader.uniforms.woodShade.value;
 const direction={x:.5,y:.5,z:.5};
 const plant=treeSites(startWoodland());
 assert(plant(-19,4,18));
 assert(!plant(-18,4,14));
 const at=(x,z)=>({x,z});
 updateWoodLight(at(0,0),direction,false);
 const bytes=map.image.data.slice(),version=map.version;
 assert(bytes.some((v,i)=>v>0&&i%2===0));
 assert(bytes.some((v,i)=>v>0&&i%2===1));
 updateWoodLight(at(2,1),direction,true);
 assert.equal(map.version,version);
 assert.equal(shader.uniforms.fullShade.value,1);
 updateWoodLight(at(-25,0),direction,true);
 assert.equal(map.version,version+1);
 const stride=map.image.width*2;
 for(let row=0;row<256;row++){
  const i=row*stride;
  assert.deepEqual(map.image.data.subarray(i+64,i+stride),bytes.subarray(i,i+stride-64));
 }
 startWoodland();
 updateWoodLight(at(0,0),direction,false);
 assert(!map.image.data.some(Boolean));
});
