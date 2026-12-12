import assert from 'node:assert/strict';
import {EngineDSP,ENGINES} from '../public/engine-dsp.js';
import {engineState} from '../public/car-audio.js';
import {SPECS,createCar,stepCar} from '../public/car-physics.js';

const SR=24000;
// Render seconds of the synth at fixed controls, after a warm-up for the
// controls to settle.
function render(id,params,seconds,{seed=3,warm=.5}={}){
 const dsp=new EngineDSP(SR,ENGINES[id],seed);dsp.set({engine:id,volume:1,...params});
 const w=Math.round(warm*SR),n=Math.round(seconds*SR)+w,L=new Float32Array(n),R=new Float32Array(n);
 for(let i=0;i<n;i+=128){const m=Math.min(128,n-i);dsp.process(L.subarray(i,i+m),R.subarray(i,i+m),m);}
 return {L:L.subarray(w),R:R.subarray(w),dsp};
}
const mono=({L,R})=>L.map((v,i)=>(v+R[i])/2);
const rms=x=>Math.sqrt(x.reduce((s,v)=>s+v*v,0)/x.length);
// The level of one frequency (a Hann-windowed Goertzel).
function level(x,f){const c=2*Math.cos(2*Math.PI*f/SR),N=x.length;let s1=0,s2=0;
 for(let i=0;i<N;i++){const s=x[i]*(.5-.5*Math.cos(2*Math.PI*i/(N-1)))+c*s1-s2;s2=s1;s1=s;}
 return Math.sqrt(Math.max(0,s1*s1+s2*s2-c*s1*s2))/N;}
// How much top end: the level of the change from sample to sample.
const brightness=x=>{let d=0,e=0;for(let i=1;i<x.length;i++){d+=(x[i]-x[i-1])**2;e+=x[i]*x[i];}return Math.sqrt(d/e);};
// The slow envelope with its mean taken out.
const envelope=x=>{const out=new Float32Array(x.length);let z=0;for(let i=0;i<x.length;i++){z+=(Math.abs(x[i])-z)*.004;out[i]=z;}const mean=out.reduce((s,v)=>s+v,0)/out.length;return out.map(v=>v-mean);};

// Each engine as it is built: every cylinder fires once in its firing order,
// half the cylinders exhaust into each bank, and the banks take turns, so
// each bank's pipe hears a pulse every other firing.
const REAL_ORDER={bmw:[1,5,3,6,2,4],aventador:[1,7,4,10,2,8,6,12,3,9,5,11],p1:[1,5,3,7,4,8,2,6]};
for(const [id,e] of Object.entries(ENGINES)){
 const n=e.cylinders;
 assert.deepEqual(e.order.map(c=>c+1),REAL_ORDER[id],id+': the real firing order');
 assert.deepEqual([...e.order].sort((a,b)=>a-b),[...Array(n).keys()],id+': each cylinder once');
 assert.equal(e.banks.length,n);assert.equal(e.banks.filter(b=>b===0).length,n/2,id+': half the cylinders on each bank');
 for(let k=0;k<n;k++)assert.notEqual(e.banks[e.order[k]],e.banks[e.order[(k+1)%n]],id+': the banks take turns');
 assert(e.idle<e.redline&&e.redline<e.limiter,id+': idle, redline, limiter');
 assert.equal(e.idle,SPECS[id].idle,id+': idles where the car does');assert.equal(e.limiter,SPECS[id].limiter,id+': the car\'s limiter');assert.equal(n,SPECS[id].cylinders,id+': the car\'s cylinders');
}
assert(ENGINES.bmw.turbo&&!ENGINES.aventador.turbo&&ENGINES.p1.turbo&&ENGINES.p1.electric&&!ENGINES.bmw.electric,'two turbos on the M4 and the P1, none on the V12; the P1\'s motor');

for(const id of Object.keys(ENGINES)){
 const e=ENGINES[id];
 // At 3,000 rpm and full throttle the sound is the firing: its frequency
 // (rpm / 60 x cylinders / 2) and its harmonics stand far above the gaps
 // between the harmonics of the engine's cycle; each bank's side carries
 // half that frequency too. Bounded, never NaN.
 {const rpm=3000,f=rpm/60*e.cylinders/2,gap=rpm/120/2,s=render(id,{rpm,throttle:1,boost:1,electric:id==='p1'?1:0},1),m=mono(s);
  let peak=0;for(const v of [...s.L,...s.R]){assert(Number.isFinite(v),id+': finite');peak=Math.max(peak,Math.abs(v));}
  assert(peak<.86&&rms(m)>.03,`${id}: peak ${peak.toFixed(3)}, rms ${rms(m).toFixed(3)}`);
  for(const h of [f,2*f]){const ratio=level(m,h)/level(m,h+gap);assert(ratio>25,`${id}: ${h} Hz is ${ratio.toFixed(1)}x the gap beside it`);}
  const bank=level(s.L,f/2)/level(s.L,f/2+gap);assert(bank>15,`${id}: each bank fires at ${f/2} Hz (${bank.toFixed(1)}x)`);}
 // Off the throttle (the fuel cut, the odd crackle) it is quieter than on it.
 {const on=rms(mono(render(id,{rpm:5000,throttle:1,boost:1},1))),off=rms(mono(render(id,{rpm:5000,throttle:0},1)));
  assert(off<on*.75,`${id}: overrun ${(off/on).toFixed(2)} of full throttle`);}
 // The shift's ignition cut drops the level.
 {const on=rms(mono(render(id,{rpm:4000,throttle:.3},.4))),cut=rms(mono(render(id,{rpm:4000,throttle:.3,cut:1},.4)));
  assert(cut<on*.6,`${id}: the cut is ${(cut/on).toFixed(2)} of the level`);}
 // From the driver's seat the exhaust loses its top end.
 {const out=brightness(mono(render(id,{rpm:4000,throttle:1,boost:1},1))),cab=brightness(mono(render(id,{rpm:4000,throttle:1,boost:1,cockpit:1},1,{warm:1})));
  assert(cab<out*.7,`${id}: the cabin is ${(cab/out).toFixed(2)} as bright`);}
 // On the limiter the revs bounce 14 times a second: the level pulses at
 // 14 Hz, which it does not do just below the limiter.
 {const at=envelope(mono(render(id,{rpm:e.limiter,throttle:1,boost:1},2))),below=envelope(mono(render(id,{rpm:e.limiter-300,throttle:1,boost:1},2)));
  const off=[6,8,9.5,11,17,19.5,22,25].reduce((s,f)=>s+level(at,f),0)/8;
  assert(level(at,14)>2.5*off,`${id}: the limiter pulses at 14 Hz (${(level(at,14)/off).toFixed(1)}x the rates about it)`);assert(level(below,14)<level(at,14)/5,id+': not below it');}
 // The same seed, the same sound; another seed, another.
 {const a=render(id,{rpm:3000,throttle:.5},.2,{seed:9}).L,b=render(id,{rpm:3000,throttle:.5},.2,{seed:9}).L,c=render(id,{rpm:3000,throttle:.5},.2,{seed:10}).L;
  assert(a.every((v,i)=>v===b[i])&&c.some((v,i)=>v!==a[i]),id+': deterministic per seed');}
 // The blow-off valve: on the turbo engines, when the throttle snaps shut on boost.
 {const d=new EngineDSP(SR,e,4),L=new Float32Array(128),R=new Float32Array(128);d.set({rpm:5000,throttle:1,boost:1,volume:1});for(let i=0;i<200;i++)d.process(L,R,128);
  d.set({throttle:0});let bov=0;for(let i=0;i<20;i++){d.process(L,R,128);bov=Math.max(bov,d.bov);}assert.equal(bov>0,!!e.turbo,id+': blow-off valve');}
 // Overrun crackle comes in a burst at the lift and fades: more pops in the
 // first second than in the third (averaged over a few engines' worth of luck).
 {let first=0,third=0;for(let seed=1;seed<=12;seed++){const d=new EngineDSP(SR,e,seed),L=new Float32Array(64),R=new Float32Array(64);d.set({rpm:5500,throttle:1,boost:1,volume:1});for(let i=0;i<SR/64;i++)d.process(L,R,64);
   let count=0;for(const b of d.banks){const crack=b.crack.bind(b);b.crack=a=>{count++;crack(a);};}
   d.set({throttle:0,boost:0});for(let s=0;s<3;s++){count=0;for(let i=0;i<SR/64;i++)d.process(L,R,64);if(s===0)first+=count;if(s===2)third+=count;}}
  assert(first>third*1.6&&first/12>2&&first/12<14,`${id}: ${(first/12).toFixed(1)} pops in the first second, ${(third/12).toFixed(1)} in the third`);}
}

// At full throttle the sound grows with the revs (more gas, sharper
// pulses), with no hole in it where a harmonic crosses a pipe's resonance.
for(const [id,e] of Object.entries(ENGINES)){
 const levels=[];for(let rpm=1500;rpm<=e.redline-700;rpm+=1000)levels.push(rms(mono(render(id,{rpm,throttle:1,boost:e.turbo?1:0},.6))));
 for(let i=1;i<levels.length;i++)assert(levels[i]>levels[i-1]*.85,`${id}: ${1500+i*1000} rpm is ${(levels[i]/levels[i-1]).toFixed(2)} of ${500+i*1000} rpm`);
 assert(levels.at(-1)>levels[0]*1.4,`${id}: ${(levels.at(-1)/levels[0]).toFixed(2)}x louder near the redline than at 1,500 rpm`);
}

// The turbos whistle with boost, the P1's motor whines at nine times the
// crank speed (and its inverter at 6.2 kHz) while it pushes.
{const rpm=6000,t=ENGINES.bmw.turbo,f=t.whistle[0]+(t.whistle[1]-t.whistle[0])*(.4+.6*rpm/ENGINES.bmw.redline);
 const boost=level(mono(render('bmw',{rpm,throttle:1,boost:1},1)),f)/level(mono(render('bmw',{rpm,throttle:1,boost:0},1)),f);assert(boost>10,`whistle ${boost.toFixed(1)}x`);}
{const rpm=3000,on=mono(render('p1',{rpm,throttle:1,electric:1},1)),off=mono(render('p1',{rpm,throttle:1,electric:0},1));
 assert(level(on,rpm/60*9)>10*level(off,rpm/60*9),'the motor');assert(level(on,6200)>10*level(off,6200),'the inverter');}

// Changing engines on the fly; unknown names and prototype keys change nothing.
{const d=new EngineDSP(SR),L=new Float32Array(256),R=new Float32Array(256);assert.equal(d.e,ENGINES.bmw);
 for(const bad of ['toString','__proto__','constructor','nope',7,null,{}])d.set({engine:bad});assert.equal(d.e,ENGINES.bmw,'still the M4');
 d.set({engine:'p1',rpm:4000,throttle:1});assert.equal(d.e,ENGINES.p1);d.process(L,R,256);assert(L.every(Number.isFinite));
 d.set({rpm:NaN,throttle:Infinity});assert.equal(d.target.rpm,4000,'ignores non-numbers');}

// What the game sends: the car's own engine, its revs and pedals, the cut
// during a shift or on the limiter, and where the listener is.
for(const id of Object.keys(SPECS)){const car=createCar(0,0,SPECS[id]);assert.equal(engineState(car).engine,id);}
{const car=createCar(0,0,SPECS.p1);Object.assign(car,{rpm:5000,throttle:.7,boost:.4,electric:.9,shift:0});
 assert.deepEqual(engineState(car,true),{engine:'p1',rpm:5000,throttle:.7,boost:.4,electric:.9,cut:0,cockpit:1,volume:1});
 car.shift=.05;assert.equal(engineState(car).cut,1,'mid-shift');car.shift=0;car.rpm=SPECS.p1.limiter;assert.equal(engineState(car).cut,1,'on the limiter');
 assert.equal(engineState({rpm:900,spec:{id:'toString'}}).engine,'bmw');assert.equal(engineState({rpm:900}).engine,'bmw');}

// Driven by the real physics, a launch through the gears and a lift: the
// cut flag comes with each upshift and the sound stays bounded.
for(const id of Object.keys(SPECS)){
 const car=createCar(0,0,SPECS[id]),flat=(s,o)=>{o.k=0;o.g=0;o.b=0;o.vc=0;},d=new EngineDSP(SR,ENGINES[id],2),L=new Float32Array(128),R=new Float32Array(128);
 let cuts=0,wasCut=0,peak=0,t=0;
 for(let block=0;block<SR*7/128;block++){const tb=block*128/SR;while(t<tb){stepCar(car,{throttle:tb<5?1:0},1/240,flat);t+=1/240;}
  const p=engineState(car);if(p.cut&&!wasCut)cuts++;wasCut=p.cut;d.set(p);d.process(L,R,128);
  for(let i=0;i<128;i++){assert(Number.isFinite(L[i])&&Number.isFinite(R[i]),id+': finite');peak=Math.max(peak,Math.abs(L[i]),Math.abs(R[i]));}}
 assert(cuts>=3&&car.gear>=4,`${id}: ${cuts} cuts, gear ${car.gear}`);assert(peak<.86,id+': peak '+peak.toFixed(3));
}

// The audio worklet: registers the processor, starts on the engine it is
// given, follows the game's messages and fills both channels.
{let registered=null;
 globalThis.sampleRate=SR;globalThis.AudioWorkletProcessor=class{constructor(){this.port={onmessage:null,postMessage(){}};}};
 globalThis.registerProcessor=(name,processor)=>{registered={name,processor};};
 await import('../public/engine-worklet.js');
 assert.equal(registered?.name,'northline-engine');
 const node=new registered.processor({processorOptions:{engine:'aventador'}});assert.equal(node.dsp.e,ENGINES.aventador);
 node.port.onmessage({data:{engine:'p1',rpm:6000,throttle:1,boost:1,volume:1}});node.port.onmessage({data:null});node.port.onmessage({data:'junk'});assert.equal(node.dsp.e,ENGINES.p1);
 const L=new Float32Array(128),R=new Float32Array(128);let energy=0;
 for(let i=0;i<200;i++){assert.equal(node.process([],[[L,R]]),true,'keeps running');for(let k=0;k<128;k++)energy+=L[k]*L[k]+R[k]*R[k];}
 assert(energy>1&&L.every(Number.isFinite)&&R.some((v,k)=>v!==L[k]),'stereo sound');
 assert.equal(node.process([],[[]]),true,'an output with no channels');
 delete globalThis.registerProcessor;delete globalThis.AudioWorkletProcessor;delete globalThis.sampleRate;}

console.log('PASS engine sound: real firing orders and banks, firing harmonics, louder with the revs, overrun, shift cut, cabin, limiter, seeds, blow-off valve, crackle burst, turbo whistle, the P1\'s motor, safe engine names, the game\'s parameters, physics-driven launch, the audio worklet');
