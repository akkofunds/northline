// The engine's sound, built the way an engine makes it (shared by the audio
// worklet and, where there is none, a script processor; no DOM, so tests can
// render it).
//
// Each cylinder fires in the engine's own firing order, at its own crank
// angle: the exhaust valve opens and a pressure pulse leaves the port, sharp
// and strong under load, weak with the throttle shut or the fuel cut. Every
// cylinder is a little different and no two cycles are quite the same. The
// pulses carry the rush of gas through the valve (noise riding on each
// pulse), then travel each bank's exhaust: the headers (a pipe closed at the
// valve, open at the collector, ringing at its odd quarter-wave modes), the
// long pipe to the silencers, the silencers themselves (their chambers'
// resonances, the highs they swallow) and out of the tailpipes, where the
// sound is the rate of change of the flow. Then the intake (the roar of air
// through the throttle and the airbox's honk), the valvetrain, the turbos
// (whistle, spool hiss, the blow-off valve when the throttle snaps shut, the
// P1's flutter), the P1's electric motor, crackle on the overrun (fuel that
// lights in the hot exhaust), the ignition cut of a full-throttle upshift and
// the rev limiter bouncing the revs. From the driver's seat the exhaust is
// muffled by the cabin and the intake and the engine behind the seats come
// forward.
//
// Each engine (ENGINES) is described by its real layout: cylinder count,
// firing order, which bank each cylinder exhausts into, and its exhaust
// (header and pipe lengths, silencer tuning).

const TAU=Math.PI*2,SOUND=520;   // speed of sound in hot exhaust gas, m/s
const deg=(n,order)=>order.map((_,k)=>k*720/n);   // even firing: 720 / n degrees apart

export const ENGINES=Object.freeze({
 // BMW S58: 3.0-litre straight-six, two turbos. Firing order 1-5-3-6-2-4;
 // cylinders 1-3 and 4-6 each have their own manifold and turbo, so each
 // bank gets a pulse every 240 degrees, the two banks interleaved.
 bmw:Object.freeze({
  name:'BMW S58 3.0 I6 twin-turbo',cylinders:6,order:[0,4,2,5,1,3],banks:[0,0,0,1,1,1],idle:850,redline:7200,limiter:7350,
  attack:.00026,decay:.0021,spread:.06,jitter:.07,rasp:.16,
  header:[.62,.66],pipe:[2.5,2.62],headerFeedback:-.38,pipeFeedback:.22,
  muffler:{lowpass:[1700,4200],peaks:[[95,1.1,5],[410,1.8,3.5],[1250,1.6,-2]]},
  intake:{tone:620,res:150,gain:.16},mech:.05,
  turbo:{whistle:[2400,4400],gain:.02,hiss:.02,bov:.22,flutter:0,muffle:.35},
  pops:.45,popRpm:2600,cabin:{exhaust:950,intake:1.6,boom:5},gain:1
 }),
 // Lamborghini L539: 6.5-litre V12, no turbos. Firing order
 // 1-7-4-10-2-8-6-12-3-9-5-11 (cylinders 1-6 on one bank, 7-12 on the
 // other): a pulse every 60 degrees, the banks taking turns, so each bank
 // is a straight-six of its own.
 aventador:Object.freeze({
  name:'Lamborghini L539 6.5 V12',cylinders:12,order:[0,6,3,9,1,7,5,11,2,8,4,10],banks:[0,0,0,0,0,0,1,1,1,1,1,1],idle:950,redline:8700,limiter:8750,
  attack:.0002,decay:.00115,spread:.05,jitter:.06,rasp:.24,
  header:[.46,.49],pipe:[1.35,1.42],headerFeedback:-.4,pipeFeedback:.2,
  muffler:{lowpass:[2400,6500],peaks:[[170,1.2,4],[640,1.6,4],[2300,1.3,3.5]]},
  intake:{tone:1050,res:235,gain:.3},mech:.08,
  turbo:null,
  pops:.6,popRpm:2900,cabin:{exhaust:1300,intake:2.1,boom:4},gain:.92
 }),
 // McLaren M838TQ: 3.8-litre flat-plane V8, two turbos, and an electric
 // motor. Flat-plane: firing order 1-5-3-7-4-8-2-6 (cylinders 1-4 on one
 // bank, 5-8 on the other), the banks taking turns every 90 degrees, so each
 // bank is an even-firing four: the high, hard rasp.
 p1:Object.freeze({
  name:'McLaren M838TQ 3.8 V8 twin-turbo hybrid',cylinders:8,order:[0,4,2,6,3,7,1,5],banks:[0,0,0,0,1,1,1,1],idle:1000,redline:8500,limiter:8550,
  attack:.00022,decay:.0017,spread:.07,jitter:.08,rasp:.26,
  header:[.5,.53],pipe:[1.1,1.16],headerFeedback:-.4,pipeFeedback:.2,
  muffler:{lowpass:[2000,5200],peaks:[[135,1.1,4],[520,1.7,3.5],[1850,1.4,2.5]]},
  intake:{tone:860,res:190,gain:.26},mech:.07,
  turbo:{whistle:[2800,5200],gain:.03,hiss:.03,bov:.5,flutter:.6,muffle:.3},
  electric:{order:9,gain:.05},
  pops:.3,popRpm:2800,cabin:{exhaust:1100,intake:2.4,boom:4},gain:.95
 })
});

// --------------------------------------------------------------- the parts
function rng(seed){let s=seed>>>0||1;return ()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
// A biquad (RBJ cookbook), direct form 1.
class Biquad{
 constructor(){this.b0=1;this.b1=0;this.b2=0;this.a1=0;this.a2=0;this.x1=this.x2=this.y1=this.y2=0;}
 set(type,f,q,db,sr){
  const w=TAU*Math.min(f,sr*.45)/sr,c=Math.cos(w),s=Math.sin(w),alpha=s/(2*q),A=Math.pow(10,(db||0)/40);let b0,b1,b2,a0,a1,a2;
  if(type==='lowpass'){b0=(1-c)/2;b1=1-c;b2=b0;a0=1+alpha;a1=-2*c;a2=1-alpha;}
  else if(type==='highpass'){b0=(1+c)/2;b1=-(1+c);b2=b0;a0=1+alpha;a1=-2*c;a2=1-alpha;}
  else if(type==='bandpass'){b0=alpha;b1=0;b2=-alpha;a0=1+alpha;a1=-2*c;a2=1-alpha;}
  else if(type==='peaking'){b0=1+alpha*A;b1=-2*c;b2=1-alpha*A;a0=1+alpha/A;a1=-2*c;a2=1-alpha/A;}
  else if(type==='lowshelf'){const r=2*Math.sqrt(A)*alpha;b0=A*((A+1)-(A-1)*c+r);b1=2*A*((A-1)-(A+1)*c);b2=A*((A+1)-(A-1)*c-r);a0=(A+1)+(A-1)*c+r;a1=-2*((A-1)+(A+1)*c);a2=(A+1)+(A-1)*c-r;}
  else throw Error('filter '+type);
  this.b0=b0/a0;this.b1=b1/a0;this.b2=b2/a0;this.a1=a1/a0;this.a2=a2/a0;return this;
 }
 run(x){const y=this.b0*x+this.b1*this.x1+this.b2*this.x2-this.a1*this.y1-this.a2*this.y2;this.x2=this.x1;this.x1=x;this.y2=this.y1;this.y1=y;return y;}
 clear(){this.x1=this.x2=this.y1=this.y2=0;}
}
// A pipe: a feedback delay line (the wave out and back), its reflection
// coefficient (negative at an open end) and the loss on the way (a gentle
// lowpass in the loop).
class Pipe{
 constructor(sr,length,feedback,damp=.35){this.n=Math.max(2,Math.round(2*length/SOUND*sr));this.buf=new Float32Array(this.n);this.i=0;this.g=feedback;this.damp=damp;this.z=0;}
 run(x){const back=this.buf[this.i];this.z+=(back-this.z)*(1-this.damp);const y=x+this.g*this.z;this.buf[this.i]=y;this.i=(this.i+1)%this.n;return y;}
 clear(){this.buf.fill(0);this.z=0;}
}
// One bank's exhaust: pulse shaping (a sharp rise as the valve opens, the
// decay as the cylinder empties), the gas rush, the headers, the pipe and
// the silencer.
class Bank{
 constructor(sr,e,b,random){
  this.sr=sr;this.rise=0;this.fall=0;this.kick=0;this.pulse=0;this.burst=0;this.burstLife=0;this.prev=0;this.dc=0;this.random=random;
  this.header=new Pipe(sr,e.header[b],e.headerFeedback,.3);this.pipe=new Pipe(sr,e.pipe[b],e.pipeFeedback,.5);
  this.gas=new Biquad().set('bandpass',850+b*90,.7,0,sr);this.pop=new Biquad().set('lowpass',1400,.8,0,sr);
  this.lowpass=new Biquad();this.peaks=e.muffler.peaks.map(([f,q,db])=>new Biquad().set('peaking',f*(1+b*.03),q,db,sr));this.lpFor=-1;
 }
 // A pulse of strength a from a cylinder that fired (or only breathed).
 fire(a){this.kick+=a;}
 // A pop: unburnt fuel lighting in the exhaust (a bang and a short rattle).
 crack(a){this.kick+=a*1.6;this.burst=Math.max(this.burst,a);this.burstLife=.006+this.random()*.018;}
 run(e,ka,kf,norm,lp,rasp,noise,dt){
  // Two one-pole stages in a row, fast then slow: the pulse rises in about
  // the attack time and decays over the decay time; norm scales its peak to
  // the cylinder's strength.
  this.rise+=(this.kick-this.rise)*ka;this.kick=0;this.fall+=(this.rise-this.fall)*kf;
  const pulse=this.fall*norm,gas=this.gas.run(noise)*pulse*rasp;
  let pop=0;if(this.burst>0){pop=this.pop.run(noise)*this.burst*3;this.burstLife-=dt;if(this.burstLife<=0)this.burst*=.6;if(this.burst<.01)this.burst=0;}
  let x=this.pipe.run(this.header.run(pulse+gas+pop));
  if(lp!==this.lpFor){this.lowpass.set('lowpass',lp,.75,0,this.sr);this.lpFor=lp;}
  x=this.lowpass.run(x);for(const p of this.peaks)x=p.run(x);
  // Out of the tailpipe: the rate of change of the flow (with the lowest
  // frequencies kept, as a real exhaust's thump), less its DC.
  const out=x-.82*this.prev;this.prev=x;this.dc+=(out-this.dc)*.0015;return out-this.dc;
 }
}

// --------------------------------------------------------------- the engine
export class EngineDSP{
 constructor(sampleRate,engine=ENGINES.bmw,seed=1){
  this.sr=sampleRate;this.random=rng(seed);
  this.target={rpm:900,throttle:0,boost:0,electric:0,cut:0,cockpit:0,volume:1};
  this.setEngine(engine);
 }
 setEngine(engine){
  const e=this.e=engine,sr=this.sr,r=this.random;
  this.cyl=e.order.length;this.angles=deg(this.cyl,e.order).map(a=>a/720);this.slot=0;this.cycle=0;this.time=0;
  this.cylGain=e.order.map(()=>1+(r()-.5)*2*e.spread);this.cylDelay=e.order.map(()=>(r()-.5)*.004);
  this.banks=[0,1].map(b=>new Bank(sr,e,b,r));
  this.rpm=e.idle;this.throttle=0;this.boost=0;this.electric=0;this.cockpit=this.target.cockpit;this.volume=0;this.cutWas=0;this.lastThrottle=0;this.throttleDrop=0;
  this.limiter=0;this.bov=0;this.bovT=0;this.bovA=0;this.popHold=0;this.overrunT=0;
  this.intakeRise=0;this.intakeEnv=0;this.intakeKick=0;this.intakeTone=new Biquad();this.intakeRes=new Biquad().set('bandpass',e.intake.res,3,0,sr);this.toneFor=-1;
  this.mech=new Biquad().set('bandpass',2300,1.3,0,sr);this.hiss=new Biquad().set('bandpass',3600,1.2,0,sr);this.blow=new Biquad();
  this.whistle=[0,0];this.motor=[0,0];this.inverter=0;
  this.cabin=[0,1].map(()=>({lp:new Biquad().set('lowpass',e.cabin.exhaust,.7,0,sr),boom:new Biquad().set('lowshelf',140,.7,e.cabin.boom,sr),tone:new Biquad().set('lowpass',2600,.6,0,sr)}));
  this.wobble=0;this.wobbleV=0;
 }
 // Parameters from the game, eased in over a few milliseconds: rpm,
 // throttle (0-1), boost (0-1), electric (0-1, the P1's motor), cut (fuel
 // cut: upshift or limiter), cockpit (0 outside, 1 in the driver's seat),
 // volume.
 // engine: which engine (an ENGINES key, or one of its entries).
 set(p){for(const k of Object.keys(this.target))if(Number.isFinite(p[k]))this.target[k]=p[k];
  const e=typeof p.engine==='string'?(Object.hasOwn(ENGINES,p.engine)?ENGINES[p.engine]:null):p.engine;if(e&&Array.isArray(e.order)&&e!==this.e)this.setEngine(e);}
 process(left,right,n){
  const e=this.e,sr=this.sr,dt=1/sr,T=this.target,r=this.random,turbo=e.turbo;
  // Ease the controls once a block (rpm fastest).
  const ease=(v,t,k)=>v+(t-v)*(1-Math.exp(-n/sr/k));
  const throttleBefore=this.throttle;this.wobble+=((r()*2-1)*.5-this.wobble)*Math.min(1,n/sr*3);
  this.rpm=ease(this.rpm,Math.max(300,T.rpm),.012);this.throttle=ease(this.throttle,T.throttle,.025);this.boost=ease(this.boost,T.boost,.05);
  this.electric=ease(this.electric,T.electric,.05);this.cockpit=ease(this.cockpit,T.cockpit,.08);this.volume=ease(this.volume,T.volume,.05);
  // The blow-off valve: the throttle snapping shut on boost.
  this.throttleDrop=Math.max(0,this.throttleDrop*Math.exp(-n/sr/.12)+(throttleBefore-this.throttle));
  if(turbo&&this.throttleDrop>.45&&this.boost>.35&&this.bov<.05){this.bov=1;this.bovT=0;this.bovA=this.boost;this.throttleDrop=0;}
  // The shift cut: at full throttle the upshift cracks as the ignition cuts.
  const cut=T.cut>.5;if(cut&&!this.cutWas&&this.throttle>.6&&this.rpm>e.redline*.5){for(const b of this.banks)b.crack(.9+r()*.3);}this.cutWas=cut;
  // The limiter: the fuel cut bounces the revs about 150 rpm, 14 times a second.
  const limiting=this.rpm>=e.limiter-45&&this.throttle>.3;
  const load=Math.min(1,this.throttle*(turbo?.72+.28*this.boost:1)),overrun=this.throttle<.06&&this.rpm>e.popRpm;
  // Overrun crackle comes in a burst as the throttle shuts (the exhaust is at
  // its hottest), then fades to the odd pop: a rate per second, the same
  // whatever the cylinder count, as a chance per cylinder that passes.
  this.overrunT=overrun?this.overrunT+n/sr:0;
  const popChance=overrun?e.pops*28*Math.min(1,(this.rpm-e.popRpm)/2500+.25)*(.12+.88*Math.exp(-this.overrunT))/(this.rpm/120*this.cyl):0;
  // The blowdown takes a set crank angle, so the pulses get shorter and
  // sharper as the revs rise (gently: the pipes stretch them out again), and
  // louder at the tailpipe.
  const pace=Math.sqrt(Math.min(2.4,Math.max(.45,3500/this.rpm)));
  const decay=e.decay*(1.25-.45*load)*pace,ka=1-Math.exp(-dt/(e.attack*(1.6-.95*load)*pace)),kf=1-Math.exp(-dt/decay),norm=decay*sr*1.1;
  const kia=1-Math.exp(-dt/.0008),kif=1-Math.exp(-dt/.003),inorm=.003*sr*Math.min(1,3/this.cyl);   // the same intake level whatever the cylinder count
  const lp=Math.round(e.muffler.lowpass[0]+(e.muffler.lowpass[1]-e.muffler.lowpass[0])*load*(turbo?1-turbo.muffle*this.boost:1));
  const rasp=e.rasp*(.35+.65*load);
  if(this.toneFor!==Math.round(this.rpm/50)){this.toneFor=Math.round(this.rpm/50);this.intakeTone.set('bandpass',e.intake.tone+this.rpm*.12,.8,0,sr);}
  if(turbo&&this.bov>0)this.blow.set('bandpass',600+2400*Math.exp(-this.bovT/.18),1.4,0,sr);
  const cockpit=this.cockpit,outside=1-cockpit,rev=this.rpm/e.redline,gain=e.gain*this.volume*1.8;
  const whistleF=turbo?turbo.whistle[0]+(turbo.whistle[1]-turbo.whistle[0])*this.boost*(.4+.6*rev):0,whistleA=turbo?turbo.gain*this.boost*this.boost*(.35+.65*this.throttle):0;
  const hissA=turbo?turbo.hiss*this.boost*this.throttle:0;
  const motorF=e.electric?this.rpm/60*e.electric.order:0,motorA=e.electric?e.electric.gain*this.electric*(.3+.7*Math.min(1,rev*2)):0;
  const mechA=e.mech*rev*rev,intakeA=e.intake.gain*(.15+.85*this.throttle)*Math.min(1.2,rev*1.4);
  for(let i=0;i<n;i++){
   this.time+=dt;
   // Idle hunts a little; the limiter bounces: the ignition cuts (no firing,
   // the revs fall, a bang in the exhaust as it starts), then fires again
   // and the revs climb back.
   let rpm=this.rpm*(1+(this.rpm<e.idle*1.3?.006*Math.sin(TAU*.8*this.time)+this.wobble*.012:0));
   let firing=!cut&&!overrun;
   if(limiting){const was=this.limiter;this.limiter=(this.limiter+14*dt)%1;const ph=this.limiter;
    if(ph<was&&r()<.8)this.banks[r()<.5?0:1].crack(.35+r()*.4);
    rpm-=150*(ph<.45?ph/.45:(1-ph)/.55);if(ph<.45)firing=false;}
   // The crank: each cylinder fires as the cycle passes its angle.
   const before=this.cycle;this.cycle+=rpm/120*dt;
   for(let guard=0;guard<this.cyl;guard++){
    let at=this.angles[this.slot]+this.cylDelay[this.slot];at-=Math.floor(at);
    const crossed=this.cycle>=1?(at>before||at<=this.cycle-1):(at>before&&at<=this.cycle);if(!crossed)break;
    const c=e.order[this.slot],bank=this.banks[e.banks[c]];
    // More gas through the pipes at higher revs: a firing pulse grows with them.
    let a;if(firing){a=(.2+.8*load)*(.55+.45*rev)*this.cylGain[this.slot]*(1+(r()-.5)*2*e.jitter);}
    // No fuel: the cylinders only pump air (more with the throttle open, as
    // in the shift cut).
    else{a=(.12+.1*this.throttle)*(.55+.45*rev)*(1+(r()-.5)*.6);
     // Overrun crackle: now and then the unburnt charge lights in the pipe.
     if(overrun&&this.popHold<=0&&r()<popChance){bank.crack(.35+r()*.75);this.popHold=.012+r()*.05;}}
    bank.fire(a);this.intakeKick+=firing?a:a*.3;
    this.slot=(this.slot+1)%this.cyl;
   }
   if(this.cycle>=1)this.cycle-=1;
   this.popHold-=dt;
   const noise=r()*2-1;
   let L=0,R=0;
   for(let b=0;b<2;b++){const y=this.banks[b].run(e,ka,kf,norm,lp,rasp,b?r()*2-1:noise,dt);
    const s=this.cabin[b];const inside=s.boom.run(s.lp.run(y));const out=y*outside+inside*cockpit*1.3;
    if(b===0){L+=out*.82;R+=out*.48;}else{R+=out*.82;L+=out*.48;}}
   // The intake: air through the throttle (noise on each intake stroke) and
   // the airbox's honk.
   this.intakeRise+=(this.intakeKick-this.intakeRise)*kia;this.intakeKick=0;this.intakeEnv+=(this.intakeRise-this.intakeEnv)*kif;
   const env=this.intakeEnv*inorm,air=this.intakeTone.run(noise)*env*intakeA+this.intakeRes.run(env)*intakeA*.8*this.throttle;
   // The valvetrain: a fine tick, faster with the revs.
   const mech=this.mech.run(r()*2-1)*mechA*(.6+.4*Math.sin(TAU*this.cycle*this.cyl));
   let extra=(air+mech)*(outside+cockpit*e.cabin.intake);
   // Tones that carry into the cabin as they are: the turbos' whistle, the motor.
   let tones=0;
   if(turbo){
    this.whistle[0]=(this.whistle[0]+whistleF*dt)%1;this.whistle[1]=(this.whistle[1]+whistleF*1.013*dt)%1;
    tones+=(Math.sin(TAU*this.whistle[0])+Math.sin(TAU*this.whistle[1]))*whistleA;extra+=this.hiss.run(r()*2-1)*hissA;
    if(this.bov>0){
     this.bovT+=dt;const env=Math.exp(-this.bovT/.22)*this.bovA;
     // The P1's flutter: the compressor surging, about 20 times a second.
     const flutter=turbo.flutter?1-turbo.flutter+turbo.flutter*Math.pow(Math.max(0,Math.sin(TAU*(16+8*Math.exp(-this.bovT/.2))*this.bovT)),2):1;
     extra+=this.blow.run(r()*2-1)*env*turbo.bov*2.5*flutter;if(env<.002)this.bov=0;}
   }
   if(motorA>0){this.motor[0]=(this.motor[0]+motorF*dt)%1;this.motor[1]=(this.motor[1]+6200*dt)%1;
    tones+=(Math.sin(TAU*this.motor[0])+.35*Math.sin(TAU*2*this.motor[0]))*motorA+Math.sin(TAU*this.motor[1])*motorA*.12;}
   L+=extra;R+=extra;
   // In the cabin the rest loses its top end (the cabin and the glass).
   const cl=this.cabin[0].tone.run(L),cr=this.cabin[1].tone.run(R),k=cockpit*.75;tones*=1-cockpit*.35;L+=(cl-L)*k+tones;R+=(cr-R)*k+tones;
   // A loud exhaust distorts a little; then the level.
   left[i]=Math.tanh(L*gain)*.85;right[i]=Math.tanh(R*gain)*.85;
  }
 }
}
