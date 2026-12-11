// The car's sound, synthesised: the engine (firing order harmonics, a
// half-order growl and combustion texture through a load-dependent filter:
// the M4's straight-six, the SVJ's higher, smoother V12, from the car's
// cylinder count), turbo whistle and blow-off (the M4), overrun crackle, tyre
// squeal, wind, road roar and the whoosh of traffic going past.
export class CarAudio {
 constructor(){this.ctx=null;this.muted=false;this.cockpit=false;this.lastThrottle=0;this.popClock=0;this.ready=false;}
 start(){
  if(this.ctx){this.ctx.resume();return;}
  let ctx;try{ctx=new (window.AudioContext||window.webkitAudioContext)();}catch{return;}
  this.ctx=ctx;const now=ctx.currentTime;
  const master=ctx.createGain();master.gain.value=0;const comp=ctx.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=4;master.connect(comp).connect(ctx.destination);this.master=master;
  // White noise shared by every noisy source.
  const buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),data=buffer.getChannelData(0);let b=0;for(let i=0;i<data.length;i++){const w=Math.random()*2-1;b=.97*b+.03*w;data[i]=w*.6+b*2.2;}
  const noise=()=>{const s=ctx.createBufferSource();s.buffer=buffer;s.loop=true;s.loopStart=Math.random();s.start(now,Math.random()*1.5);return s;};
  // Engine.
  const engine=ctx.createGain();engine.gain.value=0;
  const shaper=ctx.createWaveShaper();const curve=new Float32Array(1024);for(let i=0;i<1024;i++){const x=i/511.5-1;curve[i]=Math.tanh(x*2.2)/Math.tanh(2.2);}shaper.curve=curve;shaper.oversample='2x';
  const pre=ctx.createGain();pre.gain.value=.5;
  const body=ctx.createBiquadFilter();body.type='lowpass';body.Q.value=1.4;body.frequency.value=600;
  const low=ctx.createBiquadFilter();low.type='peaking';low.frequency.value=120;low.gain.value=6;low.Q.value=.8;
  pre.connect(shaper).connect(body).connect(low).connect(engine).connect(master);
  const osc=(type,gain)=>{const o=ctx.createOscillator();o.type=type;const g=ctx.createGain();g.gain.value=gain;o.connect(g).connect(pre);o.start(now);return o;};
  this.fire=osc('sawtooth',.55);this.half=osc('square',.22);this.second=osc('sawtooth',.18);this.third=osc('triangle',.25);
  const grit=noise(),gritFilter=ctx.createBiquadFilter();gritFilter.type='bandpass';gritFilter.Q.value=2;const gritGain=ctx.createGain();gritGain.gain.value=.12;grit.connect(gritFilter).connect(gritGain).connect(pre);this.gritFilter=gritFilter;this.gritGain=gritGain;
  this.engine=engine;this.body=body;
  // Turbo: whistle and the hiss of the intake, then a blow-off valve.
  const whistle=ctx.createOscillator();whistle.type='sine';const whistleGain=ctx.createGain();whistleGain.gain.value=0;whistle.connect(whistleGain).connect(master);whistle.start(now);this.whistle=whistle;this.whistleGain=whistleGain;
  const hiss=noise(),hissFilter=ctx.createBiquadFilter();hissFilter.type='bandpass';hissFilter.frequency.value=4200;hissFilter.Q.value=1.2;const hissGain=ctx.createGain();hissGain.gain.value=0;hiss.connect(hissFilter).connect(hissGain).connect(master);this.hissGain=hissGain;
  const blow=noise(),blowFilter=ctx.createBiquadFilter();blowFilter.type='bandpass';blowFilter.Q.value=1.5;blowFilter.frequency.value=1800;const blowGain=ctx.createGain();blowGain.gain.value=0;blow.connect(blowFilter).connect(blowGain).connect(master);this.blowFilter=blowFilter;this.blowGain=blowGain;
  // Overrun crackle out of the exhaust.
  const pop=noise(),popFilter=ctx.createBiquadFilter();popFilter.type='lowpass';popFilter.frequency.value=900;const popGain=ctx.createGain();popGain.gain.value=0;pop.connect(popFilter).connect(popGain).connect(master);this.popGain=popGain;
  // Tyres: two squeal bands; wind; road roar.
  const tyre=noise(),squealA=ctx.createBiquadFilter(),squealB=ctx.createBiquadFilter();squealA.type=squealB.type='bandpass';squealA.frequency.value=1150;squealA.Q.value=9;squealB.frequency.value=1720;squealB.Q.value=7;const tyreGain=ctx.createGain();tyreGain.gain.value=0;tyre.connect(squealA).connect(tyreGain);tyre.connect(squealB).connect(tyreGain);tyreGain.connect(master);this.tyreGain=tyreGain;this.squealA=squealA;
  const wind=noise(),windFilter=ctx.createBiquadFilter();windFilter.type='lowpass';windFilter.frequency.value=800;const windGain=ctx.createGain();windGain.gain.value=0;wind.connect(windFilter).connect(windGain).connect(master);this.windGain=windGain;this.windFilter=windFilter;
  const road=noise(),roadFilter=ctx.createBiquadFilter();roadFilter.type='lowpass';roadFilter.frequency.value=160;roadFilter.Q.value=.7;const roadGain=ctx.createGain();roadGain.gain.value=0;road.connect(roadFilter).connect(roadGain).connect(master);this.roadGain=roadGain;
  // Traffic going past, panned to its side.
  const pass=noise(),passFilter=ctx.createBiquadFilter();passFilter.type='bandpass';passFilter.frequency.value=700;passFilter.Q.value=.8;const passGain=ctx.createGain();passGain.gain.value=0;const pan=ctx.createStereoPanner();pass.connect(passFilter).connect(passGain).connect(pan).connect(master);this.passGain=passGain;this.passFilter=passFilter;this.pan=pan;
  // Impacts.
  const hit=noise(),hitFilter=ctx.createBiquadFilter();hitFilter.type='lowpass';hitFilter.frequency.value=420;const hitGain=ctx.createGain();hitGain.gain.value=0;hit.connect(hitFilter).connect(hitGain).connect(master);this.hitGain=hitGain;
  this.ready=true;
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
  set(this.master.gain,active&&!this.muted?.9:0,.08);if(!active)return;
  // Firing frequency: a four-stroke fires half its cylinders every turn.
  const rpm=car.rpm,f=rpm/60*(car.spec?.cylinders||6)/2,load=car.throttle,speed=Math.abs(car.u),inside=this.cockpit;
  set(this.fire.frequency,f,.02);set(this.half.frequency,f/2,.02);set(this.second.frequency,f*2.01,.02);set(this.third.frequency,f*1.5,.02);
  set(this.gritFilter.frequency,f*3.2,.03);set(this.gritGain.gain,.06+load*.16,.05);
  const shifting=car.shift>0;
  set(this.engine.gain,(shifting?.18:.32+load*.45)*(inside?.75:1),shifting?.015:.04);
  set(this.body.frequency,(inside?260:340)+rpm*(.16+load*.3)+load*900,.04);
  // Turbo whistle rises with boost; the blow-off fires when the throttle snaps shut on boost.
  set(this.whistle.frequency,2600+car.boost*5200+rpm*.25,.08);set(this.whistleGain.gain,car.boost*car.boost*.022*(inside?.6:1),.08);set(this.hissGain.gain,car.boost*.05*load,.1);
  if(this.lastThrottle>.6&&load<.25&&car.boost>.45){const g=this.blowGain.gain;g.cancelScheduledValues(t);g.setValueAtTime(.32*car.boost,t);g.exponentialRampToValueAtTime(.001,t+.5);this.blowFilter.frequency.cancelScheduledValues(t);this.blowFilter.frequency.setValueAtTime(2600,t);this.blowFilter.frequency.exponentialRampToValueAtTime(700,t+.45);}
  this.lastThrottle=load;
  // Crackle on the overrun above 3500 rpm.
  this.popClock-=dt;if(load<.08&&rpm>3500&&speed>10&&this.popClock<=0){this.popClock=.05+Math.random()*.22;if(Math.random()<.55){const g=this.popGain.gain;g.cancelScheduledValues(t);g.setValueAtTime(.25+Math.random()*.35,t);g.exponentialRampToValueAtTime(.001,t+.04+Math.random()*.05);}}
  set(this.tyreGain.gain,Math.min(1,car.tyreSlide)**1.5*.5,.05);set(this.squealA.frequency,1050+Math.min(1,car.tyreSlide)*250,.1);
  const v=Math.min(1,speed/85);set(this.windGain.gain,v*v*(inside?.22:.4),.1);set(this.windFilter.frequency,500+v*1400,.1);
  set(this.roadGain.gain,Math.min(1,speed/40)*(inside?.3:.2),.1);
 }
}
