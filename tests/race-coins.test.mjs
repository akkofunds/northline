import assert from 'node:assert/strict';
import test from 'node:test';
import {gp,gridStart} from '../public/course.js';
import {Heat} from '../public/heat.js';
import {CITY} from '../public/track.js';
import {loadCar,saveCar} from '../public/cars.js';
import {Wallet,mayDrive,readWallet} from '../public/wallet.js';

function memory(){
 const db=new Map();
 return {getItem:k=>db.get(k)??null,setItem:(k,v)=>db.set(k,v),removeItem:k=>db.delete(k)};
}
function race({rival='bbbbbbbb',solo=false,parked=false,retire=false}={}){
 const clock=new Heat({solo});
 const players=[{id:'a',entrant:'aaaaaaaa',...gridStart('gp'),ready:1}];
 if(rival)players.push({id:'b',entrant:rival,...gridStart('gp',1),ready:1});
 clock.update(0,players);
 let first,last;
 for(let s=0;s<gp.length*2+330;s+=100){
  for(const [i,p] of players.entries()){
   if(i===1&&parked)continue;
   if(i===1&&retire&&s>gp.length){p.retire=1;continue;}
   const point=gp.sample(s-i*125);
   p.x=point.x;p.distance=CITY-point.z;
  }
  last=clock.update(6+s/40,players);
  if(!first&&last.rows[0].split)first=last;
 }
 return {first,last};
}

test('only two-lap finishers against active opponents earn and each race pays once',()=>{
 const storage=memory(),w=new Wallet(storage);
 for(const options of [{solo:true},{rival:null},{parked:true},{retire:true},{rival:'aaaaaaaa'}]){
  const {last}=race(options);
  assert.ok(last.rows[0].finish);
  assert.equal(w.collect('gp',last,'a'),0);
 }
 const {first,last}=race();
 assert.equal(w.collect('gp',first,'a'),0);
 assert.equal(w.collect('hesi',last,'a'),0);
 assert.equal(w.collect('gp',last,'spectator'),0);
 assert.equal(w.collect('gp',last,'a'),1250);
 assert.equal(w.collect('gp',last,'a'),0);
 assert.equal(new Wallet(storage).collect('gp',last,'a'),0);
 assert.equal(new Wallet(memory()).collect('gp',last,'b'),1100);
 assert.equal(readWallet(storage).coins,1250);
});

test('race earnings buy permanent cars without a password, overdraft or duplicate purchase',()=>{
 const storage=memory(),w=new Wallet(storage);
 assert.equal(new Wallet(storage).profile,w.profile);
 assert.ok(mayDrive('bmw',w.balance));
 assert.equal(w.buy('toString'),false);
 assert.equal(w.buy('p1'),false);
 for(let i=0;i<4;i++)w.collect('gp',race().last,'a');
 assert.equal(w.buy('aventador'),true);
 assert.equal(w.buy('aventador'),false);
 assert.equal(w.balance.coins,500);
 saveCar('aventador',storage);
 assert.equal(loadCar(storage),'aventador');
 const reload=new Wallet(storage);
 assert.equal(reload.buy('p1'),false);
 for(let i=0;i<6;i++)reload.collect('gp',race().last,'b');
 assert.equal(reload.buy('p1'),true);
 assert.equal(reload.balance.coins,600);
 saveCar('p1',storage);assert.equal(loadCar(storage),'p1');
 for(const id of ['bmw','aventador','p1'])assert.ok(mayDrive(id,readWallet(storage)));
 assert.equal(loadCar(memory()),'bmw');
});
test('blocked storage falls back to the session and never grants free purchases',()=>{
 const w=new Wallet(null);
 assert.equal(w.temporary,true);
 assert.equal(w.collect('gp',race().last,'b'),1100);
 assert.equal(w.collect('gp',race().last,'b'),1100);
 assert.equal(w.balance.coins,2200);assert.equal(w.buy('aventador'),false);
});

test('a delayed crossing settles the order before either driver gets paid',()=>{
 const race=new Heat();
 const grid=['aaaaaaaa','bbbbbbbb'].map((entrant,i)=>({id:String(i),entrant,ready:1,...gridStart('gp',i)}));
 const remaining=2*gp.length;
 function sample(p,s,t){
  const point=gp.sample(s);
  Object.assign(p,{x:point.x,distance:CITY-point.z,sentAt:t});
 }
 race.update(0,grid);
 let t=6;
 for(let s=0;s<remaining-25;s+=100,t+=2){
  for(const p of grid)sample(p,s,t);
  race.update(t,grid);
 }
 sample(grid[0],remaining-40,t);
 sample(grid[1],remaining-15,t);
 race.update(t,grid);
 sample(grid[0],remaining+10,t+1);
 const pending=race.update(t+1,grid);
 assert.ok(pending.rows[0].finish);
 assert.equal(pending.rows[0].prize,undefined);
 sample(grid[1],remaining+45,t+1.2);
 const final=race.update(t+1.2,grid);
 assert.deepEqual(final.rows.map(r=>[r.id,r.prize]),[['1',1250],['0',1100]]);
});
