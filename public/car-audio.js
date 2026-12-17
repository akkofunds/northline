import {indicatedRpm} from './car-physics.js';
import {EngineDSP,ENGINES} from './engine-dsp.js';

// The car's sound. The engine is simulated from the real engine
// (engine-dsp.js: each cylinder's cycle from its bore, stroke, compression
// and valves, burnt and blown down in the car's own firing order, the
// pulses travelling its own exhaust and intake as pressure waves; the
// turbos and the P1's electric motor, crackle on the overrun, the
// upshift's ignition cut, the rev limiter), on the audio thread
// (engine-worklet.js) or, where a page gets no audio worklet (not served
// over HTTPS or from localhost), in a script processor running the same
// model. Around it: tyre squeal, wind,
// road roar, the whoosh of traffic going past, impacts, the indicator
// relay, and the echo of the tunnels.
export class CarAudio {
 constructor(){this.ctx=null;this.muted=false;this.cockpit=false;this.ready=false;this.engine=null;this.engineId='bmw';}
 start(){
  if(this.ctx){this.ctx.resume();return;}
  let ctx;try{ctx=new (window.AudioContext||window.webkitAudioContext)();}catch{return;}
  this.ctx=ctx;const now=ctx.currentTime;
  const master=ctx.createGain();master.gain.value=0;this.master=master;
  const comp=ctx.createDynamicsCompressor();
  comp.threshold.value=-14;comp.ratio.value=4;comp.attack.value=.002;comp.release.value=.14;
  // Give the shaper room for peaks above unity. Pass ordinary levels
  // unchanged and round off the loudest exhaust and tunnel transients.
  const trim=ctx.createGain(),limit=ctx.createWaveShaper();
  trim.gain.value=.5;
  limit.curve=Float32Array.from({length:2049},(_,i)=>{
   const x=(i-1024)/512,a=Math.abs(x);
   return a<.7?x:Math.sign(x)*(.7+.27*Math.tanh((a-.7)/.27));
  });
  master.connect(comp).connect(trim).connect(limit).connect(ctx.destination);
  // The engine, into its own level.
  const engine=ctx.createGain();engine.gain.value=ENGINE_LEVEL;engine.connect(master);this.engineOut=engine;this.startEngine(ctx);
  // White noise shared by every noisy source.
  const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=buffer.getChannelData(0);let b=0;for(let i=0;i<data.length;i++){const w=Math.random()*2-1;b=.97*b+.03*w;data[i]=w*.6+b*2.2;}
  const noise=()=>{const s=ctx.createBufferSource();s.buffer=buffer;s.loop=true;s.loopStart=Math.random();s.start(now,Math.random()*1.5);return s;};
  // Tyres: two squeal bands; wind; road roar.
  const tyre=noise(),squealA=ctx.createBiquadFilter(),squealB=ctx.createBiquadFilter();squealA.type=squealB.type='bandpass';squealA.frequency.value=1150;squealA.Q.value=9;squealB.frequency.value=1720;squealB.Q.value=7;const tyreGain=ctx.createGain();tyreGain.gain.value=0;tyre.connect(squealA).connect(tyreGain);tyre.connect(squealB).connect(tyreGain);tyreGain.connect(master);this.tyreGain=tyreGain;this.squealA=squealA;
  const wind=noise(),windFilter=ctx.createBiquadFilter();windFilter.type='lowpass';windFilter.frequency.value=800;const windGain=ctx.createGain();windGain.gain.value=0;wind.connect(windFilter).connect(windGain).connect(master);this.windGain=windGain;this.windFilter=windFilter;
  const road=noise(),roadFilter=ctx.createBiquadFilter();roadFilter.type='lowpass';roadFilter.frequency.value=160;roadFilter.Q.value=.7;const roadGain=ctx.createGain();roadGain.gain.value=0;road.connect(roadFilter).connect(roadGain).connect(master);this.roadGain=roadGain;
  // Separate the brief high-pressure valve sound from the deeper rush
  // of the intake. Reuse the same two sources across all gear changes.
  const jet=()=>{
   const filter=ctx.createBiquadFilter(),level=ctx.createGain();
   filter.type='bandpass';filter.Q.value=.86;level.gain.value=0;
   noise().connect(filter).connect(level).connect(master);
   return {frequency:filter.frequency,gain:level.gain};
  };
  this.nitro=jet();this.induction=jet();
  // Traffic going past, panned to its side.
  const pass=noise(),passFilter=ctx.createBiquadFilter();passFilter.type='bandpass';passFilter.frequency.value=700;passFilter.Q.value=.8;const passGain=ctx.createGain();passGain.gain.value=0;const pan=ctx.createStereoPanner();pass.connect(passFilter).connect(passGain).connect(pan).connect(master);this.passGain=passGain;this.passFilter=passFilter;this.pan=pan;
  // Impacts.
  const hit=noise(),hitFilter=ctx.createBiquadFilter();hitFilter.type='lowpass';hitFilter.frequency.value=420;const hitGain=ctx.createGain();hitGain.gain.value=0;hit.connect(hitFilter).connect(hitGain).connect(master);this.hitGain=hitGain;
  // The surroundings: the engine rings off a tunnel's walls and roof (a
  // convolution with a tunnel's response), less under the upper deck or
  // between a cutting's walls, hardly at all on the open road.
  const verb=ctx.createConvolver();verb.buffer=tunnelResponse(ctx);const wet=ctx.createGain();wet.gain.value=0;engine.connect(wet).connect(verb).connect(master);this.wet=wet;
  this.ready=true;
 }
 // The engine synth: an audio worklet, or a script processor without one.
 startEngine(ctx){
  const fallback=()=>{
   if(this.engine)return;const dsp=new EngineDSP(ctx.sampleRate,ENGINES[this.engineId]||ENGINES.bmw),node=ctx.createScriptProcessor(1024,0,2);
   node.onaudioprocess=e=>{const out=e.outputBuffer;dsp.process(out.getChannelData(0),out.getChannelData(1),out.length);};
   node.connect(this.engineOut);this.engine={post:p=>dsp.set(p),node,worklet:false};
  };
  if(!ctx.audioWorklet||typeof AudioWorkletNode!=='function'){fallback();return;}
  ctx.audioWorklet.addModule(new URL('./engine-worklet.js',import.meta.url)).then(()=>{
   const node=new AudioWorkletNode(ctx,'northline-engine',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{engine:this.engineId}});
   node.connect(this.engineOut);this.engine={post:p=>node.port.postMessage(p),node,worklet:true};
  }).catch(e=>{console.warn('No audio worklet for the engine; using a script processor.',e);fallback();});
 }
 // Something went past close by: side -1 left, 1 right; strength 0..1.
 whoosh(side,strength){if(!this.ready)return;const t=this.ctx.currentTime,g=this.passGain.gain;this.pan.pan.setValueAtTime(Math.max(-1,Math.min(1,side*.8)),t);this.passFilter.frequency.setValueAtTime(500+strength*700,t);g.cancelScheduledValues(t);g.setValueAtTime(g.value,t);g.linearRampToValueAtTime(.32*strength,t+.06);g.exponentialRampToValueAtTime(.0008,t+.55);}
 // The indicator relay: a tick as the lamp comes on, a softer tock as it goes off.
 tick(on){if(!this.ready||this.muted)return;const ctx=this.ctx,t=ctx.currentTime,o=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();
  o.type='square';o.frequency.value=on?1900:1500;f.type='bandpass';f.frequency.value=on?3100:2300;f.Q.value=3;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(on?.22:.14,t+.002);g.gain.exponentialRampToValueAtTime(.0005,t+.028);
  o.connect(f).connect(g).connect(this.master);o.start(t);o.stop(t+.04);o.onended=()=>{o.disconnect();f.disconnect();g.disconnect();};}
 impact(strength){if(!this.ready)return;const t=this.ctx.currentTime,g=this.hitGain.gain;g.cancelScheduledValues(t);g.setValueAtTime(Math.min(1.2,.25+strength*.08),t);g.exponentialRampToValueAtTime(.0008,t+.35);}
 update(car,{active=true,dt=1/60}={}){
  if(!this.ready)return;const t=this.ctx.currentTime,set=(p,v,k=.05)=>p.setTargetAtTime(v,t,k);
  set(this.master.gain,active&&!this.muted?.9:0,.08);
  const speed=Math.abs(car.u),inside=this.cockpit;
  const jet=nitroSound(car,inside,active&&!this.muted);
  set(this.nitro.gain,jet.hiss,jet.hiss?.013:.026);
  set(this.induction.gain,jet.rush,jet.rush?.048:.035);
  if(!active)return;
  set(this.nitro.frequency,jet.high,.025);set(this.induction.frequency,jet.low,.04);
  this.engine?.post(engineState(car,inside));
  set(this.tyreGain.gain,Math.min(1,car.tyreSlide)**1.5*.5,.05);set(this.squealA.frequency,1050+Math.min(1,car.tyreSlide)*250,.1);
  const v=Math.min(1,speed/85);set(this.windGain.gain,v*v*(inside?.28:.48),.1);set(this.windFilter.frequency,500+v*1400,.1);
  set(this.roadGain.gain,Math.min(1,speed/40)*(inside?.33:.28),.1);
  set(this.wet.gain,(this.room??ROOMS.open)*REVERB*(inside?.45:1),.25);
 }
}
// How much the surroundings ring: a tunnel most, the road under the upper
// deck, a cutting between its walls, the open expressway hardly at all;
// and the echo's level at its most.
export const ROOMS=Object.freeze({tunnel:1,covered:.6,cutting:.3,open:.23}),REVERB=.55;
// Where the car is (track.js: the section, whether the road is roofed over).
export const acoustics=(section,covered)=>section==='tunnel'?ROOMS.tunnel:covered?ROOMS.covered:section==='cutting'?ROOMS.cutting:ROOMS.open;
// A concrete tunnel's response: the first reflections off the walls either
// side and the roof, then a tail that dies away over about 1.8 seconds,
// the highs first.
export function tunnelResponse(ctx,random=Math.random){
 const sr=ctx.sampleRate,n=Math.round(sr*1.8),buf=ctx.createBuffer(2,n,sr);
 const early=[[.011,.5,2],[.019,.45,0],[.024,.42,1],[.036,.3,2],[.043,.27,0],[.051,.25,1],[.07,.18,2],[.083,.15,0],[.097,.13,1]];
 for(let ch=0;ch<2;ch++){const d=buf.getChannelData(ch);let z=0;
  for(const [t,g,side] of early)d[Math.round(t*sr)]+=g*(side===2||side===ch?1:.35);
  for(let i=0;i<n;i++){const t=i/sr,k=.5*Math.exp(-t/.09)+.03;z+=(random()*2-1-z)*k;d[i]+=t<.011?0:z*Math.exp(-t/.26)*.35*Math.min(1,(t-.011)/.02);}}
 return buf;
}
// Pressure builds with actual flow. The initial valve burst dies away as
// the intake fills, and each upshift briefly interrupts both layers.
export function nitroSound(car,inside=false,active=true){
 const flow=active&&car.nitroActive?1:0;
 const power=Math.min(1,Math.max(0,car.nitroPower||0));
 const rev=Math.min(1,(car.rpm||0)/(car.spec?.redline||8000));
 return {
  high:(inside?1420:2370)+rev*930+1250*(1-power),low:330+rev*520,
  hiss:flow*(inside?.48:1)*(.29+.34*(1-power)),
  rush:flow*(inside?.74:1)*power*(.3+.24*rev)
 };
}
// The engine's level in the mix.
export const ENGINE_LEVEL=1.6;
// What the synth needs from the car: its engine, revs, throttle, boost, the
// P1's motor, the fuel cut (an upshift, the limiter) and where the
// listener is.
export function engineState(car,cockpit=false){
 const spec=car.spec||{},rpm=indicatedRpm(car);
 // A brief rev match on a downshift. Leave the driver's pedal alone.
 const down=car.shift>0&&car.shiftTo<car.gear&&!car.reverse&&spec.shiftTime?.[1]>0;
 const blip=down ? .52*Math.sin(Math.PI*car.shift/spec.shiftTime[1]) : 0;
 return {engine:Object.hasOwn(ENGINES,spec.id??'')?spec.id:'bmw',rpm,throttle:Math.max(car.throttle||0,blip),boost:car.boost||0,nitro:car.nitroActive?car.nitroPower:0,electric:car.electric||0,
  cut:(car.shift>0&&!down)||rpm>=(spec.limiter??Infinity)-20?1:0,cockpit:cockpit?1:0,volume:1};
}
