// The engine's sound, from a model of the engine itself (shared by the
// audio worklet and, where there is none, a script processor; no DOM, so
// tests can render it).
//
// Every cylinder is simulated from the real engine's dimensions. The crank
// turns the piston through the con rod (bore, stroke, rod length, the
// compression ratio's clearance volume). Each cycle the cylinder breathes
// through its valves (diameter, lift and timing): the gas flows through
// each valve as through an orifice, with the cylinder's pressure on one
// side and the port's on the other, and chokes at the speed of sound. At
// the intake valve's closing the trapped charge is compressed, burnt
// (a Wiebe heat release from the spark, the fuel the trapped air takes at
// its mixture) and expanded, so the pressure at the exhaust valve's opening
// is the engine's own at those revs and that load. The blowdown that
// follows is the sound's source: the pulse of gas out of the valve, sharp
// and strong at full load, weak on a closed throttle, nothing but pumped
// air in the fuel cut. No two cycles burn quite alike.
//
// The pulses travel the exhaust as pressure waves (digital waveguides at
// the speed of sound in the hot gas, which rises with the load): each
// cylinder's primary, the collector where the primaries meet and their
// waves scatter into each other, the turbine (which takes the edge off the
// pulses and reflects some back), the catalyst, the pipes, the silencer (a
// chamber whose changes of section filter the sound) and the tailpipes,
// open ends that radiate the high frequencies and reflect the low ones
// back. The port pressure the waves bring back pushes on the next
// cylinder's flow. The intake is the same in reverse: each intake valve
// draws on its runner, the plenum, the throttle (a restriction that closes
// the system off as it shuts), the compressor on the turbo engines, the
// airbox and its snorkel. Around them: the combustion knock through the
// block, the valvetrain, the turbos (whistle, hiss, the blow-off valve),
// the P1's electric motor, pops in the exhaust when unburnt fuel lights in
// it (the overrun, the upshift's ignition cut, the limiter), and the cabin,
// which keeps the boom and loses the top end.
//
// Each engine (ENGINES) is described by its real layout: cylinder count,
// firing order, which bank each cylinder exhausts into, bore, stroke,
// compression, valves and timing, boost, and its exhaust and intake.

const TAU=Math.PI*2,DEG=Math.PI/180;
const R=287,GAMMA=1.33,CV=R/(GAMMA-1),P_ATM=101325,T_INTAKE=320,LHV=43.5e6;
const PSI_MAX=Math.sqrt(GAMMA)*Math.pow(2/(GAMMA+1),(GAMMA+1)/(2*(GAMMA-1)));// choked flow
const SIZE=2048,MASK=SIZE-1;// waveguide delay lines (power of two)
// The output's squeeze: the level it is set by, how hard, the most it lifts a quiet engine.
const COMP={ref:.5,slope:1-1/2.4,most:60};

// Exhaust parts: the turbine (reflects much, passes a smoothed pulse), the
// catalyst (a little of both), the compressor on the intake side.
const TURBINE={reflect:.36,pass:.44,back:.3,cut:1000},CAT={reflect:.08,pass:.86,back:.86,cut:4600},COMPRESSOR={reflect:.55,pass:.22,back:.22,cut:1600};

export const ENGINES=Object.freeze({
 // BMW S58: 2,993 cc straight-six, 84.0 x 90.0 mm, 9.3:1, two mono-scroll
 // turbos (about 1.7 bar). Firing order 1-5-3-6-2-4; cylinders 1-3 and 4-6
 // each have their own manifold and turbo, so each bank gets a pulse every
 // 240 degrees, the two banks interleaved. 375 kW at 6,250 rpm.
 bmw:Object.freeze({
  name:'BMW S58 3.0 I6 twin-turbo',cylinders:6,order:[0,4,2,5,1,3],banks:[0,0,0,1,1,1],idle:850,redline:7200,limiter:7350,
  bore:.084,stroke:.090,rod:.144,compression:9.3,power:{kw:375,rpm:6250},
  exhaustValve:{d:.0275,count:2,lift:.0093,open:134,close:368},intakeValve:{d:.0315,count:2,lift:.0099,open:352,close:592},
  exhaust:{runnerD:.036,runners:[.36,.29,.33,.33,.29,.36],
   bank:[{len:.1,d:.05},{part:'turbine'},{len:.62,d:.064},{part:'cat'},{len:2.45,d:.062}],
   common:[{len:.32,d:.076},{len:.46,d:.21,absorb:.4},{len:.26,d:.076}],
   tips:[{len:.24,d:.09,pan:-.75},{len:.28,d:.09,pan:-.4},{len:.28,d:.09,pan:.4},{len:.24,d:.09,pan:.75}]},
  intake:{groups:[0,0,0,0,0,0],runner:{len:.25,d:.043},plenum:{len:.34,d:.13},throttle:{d:.074},
   path:[{len:.85,d:.065},{part:'compressor'},{len:.45,d:.075}],box:{len:.32,d:.2},snorkel:{len:.22,d:.08}},
  turbo:{boost:1.7,whistle:[2400,4400],gain:.010,hiss:.024,bov:.135,flutter:0},
  pops:.38,popRpm:2600,
  voice:{bodyHz:100,body:3.8,edgeHz:1070,edge:.5,cutoff:1550,split:.24,offset:.00054,grain:.29,level:.25},
  // The mix outside and from the driver's seat (an engine ahead of the
  // cabin: its intake and block come through the bulkhead).
  mix:{exhaust:2,intake:1.5,block:.2,mech:.05,rasp:.02,tail:.5,throttle:.6,cabinExhaust:430,cabinIntake:.8,cabinBlock:1.4,boom:6},
  gain:1
 }),
 // Lamborghini L539: 6,498 cc 60-degree V12, 95.0 x 76.4 mm, 11.8:1, no
 // turbos. Firing order 1-7-4-10-2-8-6-12-3-9-5-11 (cylinders 1-6 on one
 // bank, 7-12 on the other): a pulse every 60 degrees, the banks taking
 // turns, so each bank is a straight-six of its own. 566 kW at 8,500 rpm.
 aventador:Object.freeze({
  name:'Lamborghini L539 6.5 V12',cylinders:12,order:[0,6,3,9,1,7,5,11,2,8,4,10],banks:[0,0,0,0,0,0,1,1,1,1,1,1],idle:950,redline:8700,limiter:8750,
  bore:.095,stroke:.0764,rod:.150,compression:11.8,power:{kw:566,rpm:8500},
  exhaustValve:{d:.0305,count:2,lift:.0108,open:124,close:384},intakeValve:{d:.0365,count:2,lift:.0118,open:336,close:604},
  exhaust:{runnerD:.040,runners:[.52,.47,.5,.49,.47,.53,.53,.47,.49,.5,.47,.52],
   bank:[{len:.32,d:.062},{part:'cat'},{len:.58,d:.07}],
   common:[{len:.38,d:.23,absorb:.25},{len:.12,d:.085}],
   tips:[{len:.16,d:.1,pan:-.5},{len:.14,d:.1,pan:0},{len:.16,d:.1,pan:.5}]},
  intake:{groups:[0,0,0,0,0,0,1,1,1,1,1,1],runner:{len:.31,d:.049},plenum:{len:.3,d:.15},throttle:{d:.088},
   path:[{len:.38,d:.1}],box:{len:.36,d:.25},snorkel:{len:.26,d:.1}},
  turbo:null,
  pops:.46,popRpm:2900,
  voice:{bodyHz:172,body:2.5,edgeHz:1480,edge:.73,cutoff:2150,split:.32,offset:.00011,grain:.19,level:.22},
  // Mid-engined: the intake and the engine are right behind the seats.
  mix:{exhaust:1,intake:.9,block:.22,mech:.08,rasp:.02,tail:.45,throttle:.8,cabinExhaust:560,cabinIntake:1.7,cabinBlock:1.6,boom:4},
  gain:.95
 }),
 // McLaren M838TQ: 3,799 cc 90-degree flat-plane V8, 93.0 x 69.9 mm, 8.7:1,
 // two turbos (about 1.4 bar) and an electric motor. Flat-plane: firing
 // order 1-5-3-7-4-8-2-6 (cylinders 1-4 on one bank, 5-8 on the other), the
 // banks taking turns every 90 degrees, so each bank is an even-firing four:
 // the high, hard rasp. 542 kW at 7,500 rpm from the engine alone.
 p1:Object.freeze({
  name:'McLaren M838TQ 3.8 V8 twin-turbo hybrid',cylinders:8,order:[0,4,2,6,3,7,1,5],banks:[0,0,0,0,1,1,1,1],idle:1000,redline:8500,limiter:8550,
  bore:.093,stroke:.0699,rod:.140,compression:8.7,power:{kw:542,rpm:7500},
  exhaustValve:{d:.0295,count:2,lift:.0102,open:128,close:376},intakeValve:{d:.035,count:2,lift:.0108,open:344,close:598},
  exhaust:{runnerD:.038,runners:[.44,.39,.39,.44,.44,.39,.39,.44],
   bank:[{len:.1,d:.052},{part:'turbine'},{len:.48,d:.07},{part:'cat'},{len:.62,d:.075}],
   common:[{len:.3,d:.21,absorb:.2},{len:.14,d:.1}],
   tips:[{len:.12,d:.125,pan:0}]},
  intake:{groups:[0,0,0,0,1,1,1,1],runner:{len:.27,d:.046},plenum:{len:.3,d:.14},throttle:{d:.08},
   path:[{len:.7,d:.07},{part:'compressor'},{len:.4,d:.08}],box:{len:.3,d:.22},snorkel:{len:.24,d:.09}},
  turbo:{boost:1.4,whistle:[2800,5200],gain:.014,hiss:.042,bov:.22,flutter:.6},
  electric:{order:9,gain:.032},
  pops:.3,popRpm:2800,
  voice:{bodyHz:135,body:3.4,edgeHz:1320,edge:.91,cutoff:1850,split:.47,offset:.00014,grain:.18,level:.23},
  mix:{exhaust:2.4,intake:2,block:.2,mech:.07,rasp:.024,tail:.55,throttle:.6,cabinExhaust:520,cabinIntake:1.5,cabinBlock:1.5,boom:4},
  gain:1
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
}
// A one-pole lowpass coefficient for a cutoff.
const pole=(f,sr)=>1-Math.exp(-TAU*Math.min(f,sr*.45)/sr);

// A length of pipe: a delay line each way at the speed of sound in the gas
// inside it (fractional, so it can follow the temperature), with the losses
// along it (wall friction and heat: the highs go first). `inA`/`inB` are the
// waves arriving at each end this sample, `outA`/`outB` the ones leaving.
class Pipe{
 constructor(len,d,heat,absorb=0){
  this.len=len;this.area=Math.PI*d*d/4;this.heat=heat;this.fw=new Float32Array(SIZE);this.bw=new Float32Array(SIZE);
  this.delay=4;this.gain=Math.exp(-(.035+absorb*1.6)*len);this.absorb=absorb;this.k=1;this.za=0;this.zb=0;
  this.inA=0;this.inB=0;this.outA=0;this.outB=0;
 }
 tune(c,sr){this.delay=Math.max(1,Math.min(SIZE-4,this.len/c*sr));this.k=pole(Math.max(900,14000/(1+this.len*1.2)/(1+this.absorb*4)),sr);}
 read(w){const p=w-this.delay,i=Math.floor(p),f=p-i,a=i&MASK,b=(i+1)&MASK;
  this.zb+=((this.fw[a]+(this.fw[b]-this.fw[a])*f)*this.gain-this.zb)*this.k;this.inB=this.zb;
  this.za+=((this.bw[a]+(this.bw[b]-this.bw[a])*f)*this.gain-this.za)*this.k;this.inA=this.za;}
 write(w){const j=w&MASK;this.fw[j]=this.outA;this.bw[j]=this.outB;}
}
// Pipe ends meeting: the waves scatter by the pipes' sections (the pressure
// at the junction is shared, the flows add up).
class Junction{
 constructor(ends){this.ends=ends;const total=ends.reduce((s,[p])=>s+p.area,0);this.w=ends.map(([p])=>2*p.area/total);}
 run(){let pj=0;const e=this.ends;for(let i=0;i<e.length;i++){const [p,side]=e[i];pj+=this.w[i]*(side?p.inB:p.inA);}
  for(let i=0;i<e.length;i++){const [p,side]=e[i];if(side)p.outB=pj-p.inB;else p.outA=pj-p.inA;}}
}
// A part between two pipes (the turbine, the catalyst, the compressor, the
// throttle): how much each way it reflects and passes, the pulses it passes
// downstream smoothed.
class Part{
 constructor(up,down,spec,sr){this.up=up;this.down=down;this.s={...spec};this.k=pole(spec.cut,sr);this.z=0;}
 run(){const a=this.up.inB,b=this.down.inA,s=this.s;this.z+=(a-this.z)*this.k;this.up.outB=s.reflect*a+s.back*b;this.down.outA=s.pass*this.z+s.reflect*.5*b;}
}
// An open end: the low frequencies reflect back inverted, the highs
// radiate; what we hear is the rate of change of the flow out of it.
class Opening{
 constructor(pipe,d,sr,pan=0){this.p=pipe;this.k=pole(Math.min(2400,1.84*343/(TAU*d/2)*.35),sr);this.z=0;this.prev=0;this.out=0;this.pan=pan;}
 run(){const a=this.p.inB;this.z+=(a-this.z)*this.k;const back=-this.z*.97;this.p.outB=back;const u=a-back;this.out=u-this.prev;this.prev=u;}
}

// Lay pipes and parts in a row from a list ({len, d}: a pipe; {part}: a
// part between the pipes either side), joined end to end.
function series(items,heat,sr,nodes){
 const pipes=[];let pending=null;
 for(const it of items){
  if(it.part){pending=it.part;continue;}
  const p=new Pipe(it.len,it.d,heat(pipes.length),it.absorb||0);
  if(pipes.length){const prev=pipes.at(-1);
   if(pending)nodes.push(new Part(prev,p,pending==='turbine'?TURBINE:pending==='cat'?CAT:COMPRESSOR,sr));else nodes.push(new Junction([[prev,1],[p,0]]));}
  pending=null;pipes.push(p);
 }
 return pipes;
}

// A cylinder: its place in the firing order, its runners, the gas in it.
class Cylinder{
 constructor(index,tdc,runnerEx,runnerIn,random){
  this.index=index;this.tdc=tdc;this.ex=runnerEx;this.in=runnerIn;this.psi=0;this.m=0;this.T=T_INTAKE;this.open=false;
  this.P=new Float64Array(1100);this.n=0;this.fired=false;this.unburnt=false;this.flow=1+(random()-.5)*.06;this.burn=1+(random()-.5)*.05;
  this.dcEx=0;this.dcIn=0;this.noise=0;this.pop=0;this.popT=0;this.popTau=.004;this.work=0;this.lastWork=0;this.peak=0;this.trapped=0;
 }
}

// The short, direct sound of each exhaust pulse before the two banks
// have merged in the silencer. Feed the same valve events as the pipe
// model through a body resonance and a much brighter band under load.
// Offset and split describe the difference in arrival time (s) and
// level between banks at the listener. These are voicing choices.
class Exhaust{
 constructor(e,sr,random){
  this.v=e.voice;this.sr=sr;this.random=random;
  this.delay=e.turbo ? .0012 : .0004; // additional time through the turbine
  this.pulses=new Float32Array(SIZE);this.index=0;
  const lengths=e.exhaust.runners,centre=lengths.reduce((s,x)=>s+x,0)/lengths.length;
  const span=Math.max(...lengths)-Math.min(...lengths);
  this.balance=lengths.map(x=>(x-centre)/(span||1));
  this.vibration=new Float32Array(SIZE);
  const v=this.v,filter=(type,f,q)=>new Biquad().set(type,f,q,0,sr);
  this.mount=filter('bandpass',108,.92);this.frame=filter('lowpass',228,.63);
  this.hp=filter('highpass',38,.71);this.lp=filter('lowpass',v.cutoff,.68);
  this.body=filter('bandpass',v.bodyHz,.82);this.edge=filter('bandpass',v.edgeHz,1.35);
  this.rumble=filter('bandpass',v.bodyHz*.62,1.65);
  this.growl=filter('bandpass',v.bodyHz*1.65,1.8);
  this.shout=filter('bandpass',v.edgeHz*1.6,1.27);
  this.bass=filter('lowpass',v.bodyHz*3,.75);
  this.burst=filter('bandpass',v.edgeHz*.6,1.4);
  this.shake=0;this.snap=0;this.tail=Math.exp(-1/(sr*.032));
  this.surge=0;this.decay=Math.exp(-1/(sr*.0025));this.noiseScale=Math.sqrt(sr/48000);
 }
 // Fractional-sample arrival so a change in rpm doesn't quantize the
 // spacing of the pulses. Each burn varies slightly in timing and energy.
 pulse(c,bank,late,strength){
  const v=this.v,r=this.random;
  const jitter=.00015+.00055*(1-Math.min(strength,1));
  const delay=c.ex.delay+this.sr*(this.delay+bank*v.offset+jitter*(r()-.5))-late;
  const k=Math.floor(delay),f=delay-k,j=this.index+k;
  // Scale the impulse height with the sample rate to preserve its area.
  const a=strength*(1+(bank?1:-1)*v.split)*(1+v.grain*(2*r()-1))*this.sr/2000;
  this.pulses[j&MASK]+=a*(1-f);this.pulses[(j+1)&MASK]+=a*f;
  // Unequal runners don't excite the body equally. The repeating pattern
  // across a pair of crank revolutions puts a low note under the firing.
  const force=a*this.balance[c.index];
  this.vibration[j&MASK]+=force*(1-f);this.vibration[(j+1)&MASK]+=force*f;
 }
 run(load,rev){
  const i=this.index,x=this.pulses[i],v=this.v;
  this.pulses[i]=0;this.index=(i+1)&MASK;
  this.shake=this.frame.run(this.mount.run(this.vibration[i]))*v.level;
  this.vibration[i]=0;
  this.surge=this.surge*this.decay+x*2000/this.sr;
  this.snap*=this.tail;
  // The noise follows individual pressure pulses and the longer decay
  // of an exhaust pop. Leave space for the pitch at low revs.
  const p=this.lp.run(this.hp.run(x));
  const noise=(this.random()*2-1)*this.noiseScale;
  const rumble=this.rumble.run(noise*this.surge);
  const jet=noise*(this.snap+this.surge*(.05+.68*rev*rev));
  const burst=this.burst.run(jet)+.34*this.shout.run(jet);
  const growl=this.growl.run(noise*(this.snap*.8+this.surge));
  const bass=this.bass.run(p);
  return v.level*(v.body*this.body.run(.39*bass+.61*p)+rumble*(.6+5*rev*rev)+burst+growl*(.32+3.9*rev*rev*rev)+
   (.03+.11*load+Math.min(1,this.snap)*.25)*p+v.edge*(.015+load*rev*rev)*this.edge.run(p));
 }
}

// The shortest reflections from the road and the bodywork reach each
// ear at different times. Keep the direct signal centred and the longer
// room response in CarAudio.
class Reflections{
 constructor(sr){
  this.data=new Float32Array(2**Math.ceil(Math.log2(sr*.022)));
  this.mask=this.data.length-1;this.index=0;this.k=pole(3800,sr);this.z=0;
  this.left=this.right=0;
  this.taps=[.0023,.0031,.0067,.0082,.0131,.0186].map(s=>Math.round(s*sr));
 }
 run(x){
  const i=this.index,b=this.data,m=this.mask,t=this.taps;
  this.z+=this.k*(x-this.z);b[i]=this.z;this.index=(i+1)&m;
  this.left=.22*b[(i-t[0])&m]-.13*b[(i-t[3])&m]+.10*b[(i-t[4])&m];
  this.right=.22*b[(i-t[1])&m]-.13*b[(i-t[2])&m]+.10*b[(i-t[5])&m];
 }
}

// --------------------------------------------------------------- the engine
export class EngineDSP{
 constructor(sampleRate,engine=ENGINES.bmw,seed=1){
  this.sr=sampleRate;this.random=rng(seed);this.texture=rng(seed^0xb391fe23);
  this.target={rpm:900,throttle:0,boost:0,nitro:0,electric:0,cut:0,cockpit:0,volume:1};
  this.setEngine(engine);
 }
 setEngine(engine){
  const e=this.e=engine,sr=this.sr,r=this.random,n=e.cylinders;
  // The crank, con rod and piston: the cylinder's volume through the cycle
  // (every half degree), and the valves' open areas.
  const area=Math.PI*e.bore*e.bore/4,swept=area*e.stroke,crank=e.stroke/2,clearance=swept/(e.compression-1);
  this.swept=swept;this.V=new Float64Array(1442);this.AE=new Float64Array(1442);this.AI=new Float64Array(1442);
  const valve=(v,psi)=>{if(psi<v.open||psi>v.close)return 0;const x=(psi-v.open)/(v.close-v.open),lift=v.lift*Math.pow(Math.sin(Math.PI*x),1.5);return .7*v.count*Math.min(Math.PI*v.d*lift,.9*Math.PI*v.d*v.d/4);};
  for(let i=0;i<1442;i++){const psi=i/2,t=psi*DEG,s=Math.sin(t);
   this.V[i]=clearance+area*(crank+e.rod-crank*Math.cos(t)-Math.sqrt(e.rod*e.rod-crank*crank*s*s));this.AE[i]=valve(e.exhaustValve,psi);this.AI[i]=valve(e.intakeValve,psi);}
  this.EVO=e.exhaustValve.open;this.IVC=e.intakeValve.close;this.EVC=e.exhaustValve.close;
  // The exhaust: each bank's primaries into its collector, the bank's
  // pipes and parts, the banks joined, the silencer, the tailpipes.
  const nodes=[],pipes=[],X=e.exhaust;this.nodes=nodes;
  const add=list=>{for(const p of list)pipes.push(p);return list;};
  const runners=e.order.map(()=>null);const banks=[];
  for(let b=0;b<2;b++){
   const mine=[...Array(n).keys()].filter(c=>e.banks[c]===b);
   for(const c of mine)runners[c]=add([new Pipe(X.runners[c],X.runnerD,1)])[0];
   const path=add(series(X.bank,k=>.85-k*.08,sr,nodes));nodes.push(new Junction([...mine.map(c=>[runners[c],1]),[path[0],0]]));banks.push(path);
  }
  const common=add(series(X.common,k=>.42-k*.05,sr,nodes));nodes.push(new Junction([[banks[0].at(-1),1],[banks[1].at(-1),1],[common[0],0]]));
  const tips=add(X.tips.map(t=>new Pipe(t.len,t.d,.3)));nodes.push(new Junction([[common.at(-1),1],...tips.map(p=>[p,0])]));
  this.tips=tips.map((p,i)=>new Opening(p,X.tips[i].d,sr,X.tips[i].pan));
  // The intake: each group's runners into its plenum, the throttle, the
  // ducts (and compressor), the airbox and snorkel.
  const I=e.intake,groups=Math.max(...I.groups)+1,intakeRunners=e.order.map(()=>null);this.throttles=[];this.intakes=[];
  for(let g=0;g<groups;g++){
   const mine=[...Array(n).keys()].filter(c=>I.groups[c]===g);
   for(const c of mine)intakeRunners[c]=add([new Pipe(I.runner.len,I.runner.d,0)])[0];
   const plenum=add([new Pipe(I.plenum.len,I.plenum.d,0)])[0];nodes.push(new Junction([...mine.map(c=>[intakeRunners[c],1]),[plenum,0]]));
   const path=add(series([...I.path,I.box,I.snorkel],()=>0,sr,nodes));
   const throttle=new Part(plenum,path[0],{reflect:.9,pass:.1,back:.1,cut:6000},sr);nodes.push(throttle);this.throttles.push(throttle);
   this.intakes.push(new Opening(path.at(-1),I.snorkel.d,sr,groups>1?(g?.45:-.45):0));
  }
  this.pipes=pipes;this.exhaustPipes=pipes.filter(p=>p.heat>0);
  // The cylinders, each with its top dead centre in the firing order.
  this.cyl=e.order.map((c,k)=>new Cylinder(c,k*720/n,runners[c],intakeRunners[c],r));
  this.byIndex=[];for(const c of this.cyl)this.byIndex[c.index]=c;
  this.exhaust=new Exhaust(e,sr,this.texture);this.reflections=new Reflections(sr);
  this.angle=0;this.w=0;
  this.rpm=e.idle;this.throttle=0;this.boost=0;this.nitro=0;this.electric=0;this.cockpit=this.target.cockpit;this.volume=0;this.manifold=.3*P_ATM;this.backPressure=P_ATM;this.burning=1;this.heat=0;
  this.cutWas=0;this.limiter=0;this.bov=0;this.bovT=0;this.bovA=0;this.throttleDrop=0;this.overrunT=0;this.popHold=0;this.pops=0;
  this.whistle=[0,0];this.motor=[0,0];this.wobble=0;this.level=0;this.load=0;
  this.whistleBand=new Biquad();this.hiss=new Biquad().set('bandpass',3600,1.2,0,sr);this.blow=new Biquad();
  this.block=[new Biquad().set('bandpass',950,1.6,0,sr),new Biquad().set('bandpass',1900,2.2,0,sr),new Biquad().set('bandpass',3300,2.8,0,sr)];
  this.valvetrain=[new Biquad().set('bandpass',2300,1.4,0,sr),new Biquad().set('bandpass',5200,2.5,0,sr)];this.throttleHiss=new Biquad().set('bandpass',2200,1.1,0,sr);
  this.tail1=new Biquad().set('bandpass',1100,.9,0,sr);this.tail2=new Biquad().set('bandpass',3200,1.2,0,sr);this.tailEnv=0;this.envK=pole(400,sr);
  this.cabin=[0,1].map(()=>({lp1:new Biquad().set('lowpass',e.mix.cabinExhaust,.75,0,sr),lp2:new Biquad().set('lowpass',e.mix.cabinExhaust*1.6,.6,0,sr),boom:new Biquad().set('lowshelf',110,.7,e.mix.boom,sr),air:new Biquad().set('lowpass',2400,.6,0,sr)}));
  this.mechDecay=Math.pow(.9,48000/sr);this.dcL=0;this.dcR=0;this.mech=0;this.attack=pole(60,sr);this.release=pole(.7,sr);this.dcK=pole(8,sr);
  for(const c of this.cyl)this.closedCycle(c,false,P_ATM*.3);
  this.retune();
 }
 // The speed of sound in each pipe from the gas temperature there (hotter
 // nearer the engine and with the load).
 retune(){const hot=620+560*this.heat;
  for(const p of this.pipes){const T=p.heat>0?300+(hot-300)*p.heat:(p.heat<0?330:300);p.tune(Math.sqrt(GAMMA*R*T),this.sr);}}
 // The cylinder's volume and valve areas at crank angle psi (degrees of its
 // own cycle, firing top dead centre at 0).
 vol(psi){const f=psi*2,i=f|0,t=f-i;return this.V[i]+(this.V[i+1]-this.V[i])*t;}
 // The closed part of the cycle, from the intake valve's closing to the
 // exhaust's opening, a degree at a time: compression, the burn (a Wiebe
 // curve from the spark), expansion. The pressures are kept (the block
 // hears their rise) and the state at the exhaust valve's opening is where
 // the blowdown starts.
 closedCycle(c,fire,manifold){
  const e=this.e,r=this.random,start=this.IVC,end=720+this.EVO,steps=end-start;
  const V0=this.vol(start);
  // What the cylinder trapped (kept to a believable range of the manifold's charge).
  const nominal=manifold*V0/(R*T_INTAKE);let m=c.m>0?c.m:nominal,T=c.T;
  if(!(m>nominal*.45&&m<nominal*1.35)){m=Math.max(nominal*.45,Math.min(nominal*1.35,m||nominal));T=T_INTAKE+20;}
  T=Math.max(290,Math.min(520,T));c.m=m;c.trapped=m;
  const load=Math.min(1.3,manifold/P_ATM),rev=this.rpm/e.redline,residual=Math.max(.03,.05+.14*(1-Math.min(1,load)));
  const afr=14.7-2.2*Math.max(0,Math.min(1,(this.throttle-.6)/.35));
  // Cycle to cycle the burn varies, more so at light load and idle.
  const g=()=>{let s=0;for(let k=0;k<4;k++)s+=r();return (s-2)*1.7;};
  const cov=.018+.07*Math.max(0,1-load)+(this.rpm<e.idle*1.4?.03:0);
  // The extra charge strengthens each cylinder pulse in the existing
  // firing order, including its path through the collectors and mufflers.
  const Q=fire?m*(1-residual)/afr*LHV*.96*.76*c.burn*(1+cov*g())*(1+.22*this.nitro):0;
  const advance=10+22*rev-7*Math.min(1,load)-(e.turbo?5*this.boost:0)+r()*1.5,duration=(40+24*rev)*(1+.25*Math.max(0,1-load))*(1+.06*g());
  const spark=720-advance+4;let P=m*R*T/V0,V=V0,xb=0,work=0,peak=P;c.P[0]=P;
  for(let k=1;k<=steps;k++){const psi=start+k,V1=this.vol(psi>=720?psi-720:psi);
   let x=0;if(Q>0&&psi>spark){const z=(psi-spark)/duration;x=1-Math.exp(-5*z*z*z);}
   const gam=1.36-.08*x;P+=-gam*P*(V1-V)/V+(gam-1)*Q*(x-xb)/V;if(P<500)P=500;work+=P*(V1-V);V=V1;xb=x;c.P[k]=P;if(P>peak)peak=P;}
  c.n=steps;c.work=work;c.peak=peak;c.fired=Q>0;c.T=P*V/(c.m*R);c.Pevo=P;
 }
 // Parameters from the game, eased in over a few milliseconds: rpm,
 // throttle (0-1), boost (0-1), electric (0-1, the P1's motor), cut (fuel
 // cut: upshift or limiter), cockpit (0 outside, 1 in the driver's seat),
 // volume.
 // engine: which engine (an ENGINES key, or one of its entries).
 set(p){for(const k of Object.keys(this.target))if(Number.isFinite(p[k]))this.target[k]=p[k];
  const e=typeof p.engine==='string'?(Object.hasOwn(ENGINES,p.engine)?ENGINES[p.engine]:null):p.engine;if(e&&Array.isArray(e.order)&&e!==this.e)this.setEngine(e);}
 // Gas through a valve of open area A between the cylinder (P, T) and its
 // port, whose pressure is base plus Z times the flow (the wave the flow
 // itself sends down the pipe): solved together, choked at the speed of
 // sound. Positive out of the cylinder; returns volume flow, sets this.mdot.
 valveFlow(A,P,T,base,Z,Tport){
  const D=P-base;
  if(D>=0){const rho=P/(R*T),K=2*A*A/rho,b=K*Z,U=Math.min((-b+Math.sqrt(b*b+4*K*D))/2,A*PSI_MAX*Math.sqrt(R*T));this.mdot=rho*U;return U;}
  const rho=base/(R*Tport),K=2*A*A/rho,b=K*Z,U=Math.min((-b+Math.sqrt(b*b-4*K*D))/2,A*PSI_MAX*Math.sqrt(R*Tport));this.mdot=-rho*U;return -U;
 }
 process(left,right,n){
  const e=this.e,sr=this.sr,dt=1/sr,T=this.target,r=this.random,turbo=e.turbo,mix=e.mix;
  // Ease the controls once a block.
  const ease=(v,t,k)=>v+(t-v)*(1-Math.exp(-n/sr/k));
  const throttleBefore=this.throttle,rpmBefore=this.rpm;
  this.rpm=ease(this.rpm,Math.max(300,T.rpm),.012);this.throttle=ease(this.throttle,Math.max(0,Math.min(1,T.throttle)),.025);this.boost=ease(this.boost,Math.max(0,Math.min(1,T.boost)),.05);
  this.electric=ease(this.electric,T.electric,.05);this.cockpit=ease(this.cockpit,T.cockpit,.08);this.volume=ease(this.volume,T.volume,.05);
  // The manifold fills and empties behind the throttle (and the boost on
  // top); the exhaust's mean pressure follows the flow (and the turbine).
  const opening=1-Math.pow(1-this.throttle,2.2),idleAir=this.rpm<e.idle*1.25?.06:0;
  const manifoldTarget=P_ATM*(.24+.72*Math.min(1,opening+idleAir))+(turbo?this.boost*turbo.boost*1e5*opening:0);
  this.manifold=ease(this.manifold,manifoldTarget,.05);
  // (Cut the fuel and only cool air goes down the pipes, which they and the
  // turbine pass far more easily: the pressure falls within a few cycles.)
  // The game signals both shifts and the limiter with cut. On the
  // limiter, let the 14 Hz cycle below switch the fuel back on.
  const limiting=this.rpm>=e.limiter-45&&this.throttle>.3;
  const cut=T.cut>.5&&!limiting,overrun=this.throttle<.06&&this.rpm>e.popRpm;
  const injection=cut||overrun||limiting?0:Math.max(0,Math.min(1,T.nitro));
  this.nitro=ease(this.nitro,injection,injection>.001?.025:.015);
  const flow=this.manifold/P_ATM*this.rpm/e.redline;
  this.burning=ease(this.burning,cut||overrun?0:1,.025);
  this.backPressure=P_ATM*(1.02+.28*flow*(.35+.65*this.burning))+(turbo?.85*this.boost*turbo.boost*1e5*(.3+.7*this.burning):0);
  this.load=this.manifold/(P_ATM+(turbo?turbo.boost*1e5:0));this.weight=.5+.5*Math.min(1,this.load*1.15);this.heat=ease(this.heat,Math.min(1,flow*.9),1.6);this.retune();
  for(const t of this.throttles){const a=.02+.98*opening;t.s.pass=t.s.back=.08+.9*a;t.s.reflect=.92-.86*a;}
  // The blow-off valve: the throttle snapping shut on boost.
  this.throttleDrop=Math.max(0,this.throttleDrop*Math.exp(-n/sr/.12)+(throttleBefore-this.throttle));
  if(turbo&&this.throttleDrop>.45&&this.boost>.35&&this.bov<.05){this.bov=1;this.bovT=0;this.bovA=this.boost;this.throttleDrop=0;}
  // The shift cut: at full throttle the upshift cracks as the ignition cuts
  // and unburnt fuel reaches the hot exhaust.
  if(cut&&!this.cutWas&&this.throttle>.6&&this.rpm>e.redline*.5){
   this.popIn(0,.9+r()*.3);this.popIn(1,.9+r()*.3);
  }
  this.cutWas=cut;
  // Overrun crackle comes in a burst as the throttle shuts (the exhaust is
  // at its hottest), then fades to the odd pop: a rate per second, the same
  // whatever the cylinder count, as a chance per exhaust stroke.
  this.overrunT=overrun?this.overrunT+n/sr:0;this.popHold=Math.max(0,this.popHold-n/sr);
  const popChance=overrun?e.pops*28*Math.min(1,(this.rpm-e.popRpm)/2500+.25)*(.12+.88*Math.exp(-this.overrunT))/(this.rpm/120*e.cylinders):0;
  if(turbo&&this.bov>0)this.blow.set('bandpass',600+2400*Math.exp(-this.bovT/.18),1.4,0,sr);
  const cockpit=this.cockpit,outside=1-cockpit,rev=this.rpm/e.redline;
  const load=this.throttle*this.burning,gain=e.gain*this.volume*(.87+.34*load);
  const whistleF=turbo?turbo.whistle[0]+(turbo.whistle[1]-turbo.whistle[0])*this.boost*(.4+.6*rev):0,whistleA=turbo?turbo.gain*this.boost*this.boost*(.35+.65*this.throttle):0;
  if(turbo)this.whistleBand.set('bandpass',whistleF*1.004,40,0,sr);
  const hissA=turbo?turbo.hiss*this.boost*this.throttle:0;
  const motorF=e.electric?this.rpm/60*e.electric.order:0,motorA=e.electric?e.electric.gain*this.electric*(.3+.7*Math.min(1,rev*2)):0;
  const pipes=this.pipes,nodes=this.nodes,cyls=this.cyl,EVO=this.EVO,IVC=this.IVC,EVC=this.EVC,back=this.backPressure,manifold=this.manifold;
  const dcK=TAU*12/sr,exGasT=650+450*this.heat,mechA=mix.mech*8*(.012+rev*rev)*(.3+.7*this.burning);
  // Openings report the change in flow per sample. Normalize their levels
  // to a 48 kHz mix before adding the direct sound.
  const SX=6.8e-4*sr/48000,SI=4.2e-4*sr/48000*mix.intake,SB=3e-10*mix.block;// physical units to the mix
  // The rush of gas: turbulence in the jet through each exhaust valve (with
  // the flow), at the tailpipes (with the mean flow out) and through a
  // nearly shut throttle.
  const raspK=mix.rasp*12*(1+.22*this.nitro),tailA=mix.tail*.035*flow*flow*this.burning*(1+.52*this.nitro),throttleA=mix.throttle*60*(1-opening)*rev;
  // Interpolate pitch across the block, including the longer blocks
  // of the script processor. A small speed fluctuation is most audible
  // at idle. Scale its excitation to keep its variance independent of sr.
  const rpmStep=(this.rpm-rpmBefore)/n,idle=this.rpm<e.idle*1.3;
  const drift=pole(12,sr),variation=(idle ? .019 : .0015)*Math.sqrt(6/drift);
  for(let i=0;i<n;i++){
   const w=this.w;
   for(let k=0;k<pipes.length;k++)pipes[k].read(w);
   // Idle hunts a little; the limiter bounces (no firing while it cuts, a
   // bang in the exhaust as it starts again).
   this.wobble+=drift*((this.texture()*2-1)*variation-this.wobble);
   let rpm=(rpmBefore+rpmStep*(i+1))*(1+this.wobble);
   let firing=!cut&&!overrun;
   if(limiting){const was=this.limiter;this.limiter=(this.limiter+14*dt)%1;const ph=this.limiter;
    if(ph<was&&r()<.8)this.popIn(r()<.5?0:1,.35+r()*.4);
    rpm-=150*(ph<.45?ph/.45:(1-ph)/.55);if(ph<.45)firing=false;}
   const step=6*rpm*dt;this.angle=(this.angle+step)%720;
   const noise=r()*2-1;let block=0;
   for(let k=0;k<cyls.length;k++){const c=cyls[k];let psi=this.angle-c.tdc;if(psi<0)psi+=720;const prev=c.psi;c.psi=psi;const was=prev>psi?prev-720:prev;
    // Valve events: the exhaust opens (the blowdown begins), its seat
    // knocks shut, the intake closes (the closed cycle is worked out).
    if(was<EVO&&psi>=EVO){c.open=true;c.m=c.m>0?c.m:1e-4;c.T=Math.max(300,c.Pevo*this.vol(EVO)/(c.m*R));c.work=c.work||0;
     // The cylinder pressure above the exhaust port drives the direct pulse.
     const pressure=Math.max(0,(c.Pevo-back)/(turbo?11e5:5e5));
     const strength=c.fired ? .025+.8*Math.sqrt(pressure)*(.12+.88*this.throttle) : .027+.09*this.throttle;
     this.exhaust.pulse(c,e.banks[c.index],(psi-EVO)/step,strength);
     if(c.unburnt){c.unburnt=false;if(this.popHold<=0&&r()<.12){this.popAt(c,.5+r()*.6);this.popHold=.03+r()*.06;}}
     else if(overrun&&this.popHold<=0&&r()<popChance){this.popAt(c,.35+r()*.75);this.popHold=.012+r()*.05;}}
    if(was<EVC&&psi>=EVC)this.mech+=mechA*(.6+.4*r());
    if(was<IVC&&psi>=IVC){c.open=false;c.lastWork=c.work;this.mech+=mechA*.7*(.6+.4*r());const fire=firing;this.closedCycle(c,fire,manifold);if(!fire&&cut&&this.throttle>.3)c.unburnt=true;}
    const ex=c.ex,inn=c.in;
    if(c.open){
     // Gas exchange: the flows through both valves, the cylinder's mass and
     // energy (the gas that leaves takes its enthalpy, the piston works).
     const V0=this.vol(prev<psi?prev:psi),V1=this.vol(psi),P=c.m*R*c.T/V0;
     const fi=psi*2,ii=fi|0,ft=fi-ii,Ae=(this.AE[ii]+(this.AE[ii+1]-this.AE[ii])*ft)*c.flow,Ai=(this.AI[ii]+(this.AI[ii+1]-this.AI[ii])*ft)*c.flow;
     c.dcEx+=(ex.inA-c.dcEx)*dcK;c.dcIn+=(inn.inA-c.dcIn)*dcK;
     let Ue=0,Ui=0,me=0,mi=0;
     const Ze=(back/(R*exGasT))*Math.sqrt(GAMMA*R*exGasT)/ex.area,Zi=(manifold/(R*T_INTAKE))*Math.sqrt(GAMMA*R*T_INTAKE)/inn.area;
     if(Ae>0){Ue=this.valveFlow(Ae,P,c.T,Math.max(.15e5,back+2*(ex.inA-c.dcEx)),Ze,exGasT);me=this.mdot;}
     if(Ai>0){Ui=this.valveFlow(Ai,P,c.T,Math.max(.1e5,manifold+2*(inn.inA-c.dcIn)),Zi,T_INTAKE);mi=this.mdot;}
     let dm=-(me+mi)*dt;if(dm<-.3*c.m)dm=-.3*c.m;
     let dE=-P*(V1-V0);if(me>0)dE-=me*dt*(CV+R)*c.T;else dE-=me*dt*(CV+R)*exGasT;if(mi>0)dE-=mi*dt*(CV+R)*c.T;else dE-=mi*dt*(CV+R)*T_INTAKE;
     const E=c.m*CV*c.T+dE;c.m=Math.max(1e-6,c.m+dm);c.T=Math.max(250,Math.min(2600,E/(c.m*CV)));c.work+=P*(V1-V0);
     const jn=r()*2-1,jet=jn-c.noise*.35;c.noise=jn;
     ex.outA=ex.inA+Ze*Ue*(1+raspK*Math.min(3,Math.abs(Ue)*4)*jet);inn.outA=inn.inA+Zi*Ui;
    }else{
     ex.outA=ex.inA*.96;inn.outA=inn.inA*.96;
     // The burn's pressure rise rings the block.
     let k2=psi-IVC;if(k2<0)k2+=720;if(k2<c.n){const j=k2|0;block+=(c.P[j+1]-c.P[j])*rpm;}
    }
    if(c.pop>0){c.popT+=dt;const a=c.pop*Math.exp(-c.popT/c.popTau)*(.55+.45*noise+.25*Math.sin(TAU*700*c.popT));ex.outA+=a;if(c.popT>c.popTau*6)c.pop=0;}
   }
   for(let k=0;k<nodes.length;k++)nodes[k].run();
   if(throttleA>0){const h=this.throttleHiss.run(r()*2-1)*throttleA;for(const t of this.throttles){t.down.outA+=h;t.up.outB+=h*.5;}}
   let exL=0,exR=0,ex=0;for(const t of this.tips){t.run();const v=t.out;ex+=v;exL+=v*(.62-.38*t.pan);exR+=v*(.62+.38*t.pan);}
   // The jet out of the tailpipes roars with the flow, louder on each pulse.
   this.tailEnv+=(Math.abs(ex)-this.tailEnv)*this.envK;const roar=(this.tail1.run(r()*2-1)+.6*this.tail2.run(r()*2-1))*tailA*(.35+Math.min(1.6,this.tailEnv*SX*mix.exhaust*6))/SX/mix.exhaust;exL+=roar;exR+=roar;
   let inL=0,inR=0,inM=0;for(const t of this.intakes){t.run();const v=t.out;inM+=v;inL+=v*(.62-.38*t.pan);inR+=v*(.62+.38*t.pan);}
   for(let k=0;k<pipes.length;k++)pipes[k].write(w);this.w=w+1;
   // The block and the valvetrain.
   const knock=(this.block[0].run(block)+.7*this.block[1].run(block)+.45*this.block[2].run(block))*SB;
   const tick=this.mech*(noise+.5),mech=this.valvetrain[0].run(tick)+.5*this.valvetrain[1].run(tick);this.mech*=this.mechDecay;
   // The turbos' whistle and hiss, the blow-off valve, the P1's motor.
   let air=0,tones=0;
   if(turbo){this.whistle[0]=(this.whistle[0]+whistleF*dt)%1;this.whistle[1]=(this.whistle[1]+whistleF*1.013*dt)%1;
    tones+=(Math.sin(TAU*this.whistle[0])+Math.sin(TAU*this.whistle[1]))*whistleA*.34+this.whistleBand.run(noise)*whistleA*6;air+=this.hiss.run(r()*2-1)*hissA;
    if(this.bov>0){this.bovT+=dt;const env=Math.exp(-this.bovT/.27)*this.bovA;
     // The P1's flutter: the compressor surging, about 20 times a second.
     const flutter=turbo.flutter?1-turbo.flutter+turbo.flutter*Math.pow(Math.max(0,Math.sin(TAU*(16+8*Math.exp(-this.bovT/.2))*this.bovT)),2):1;
     air+=this.blow.run(r()*2-1)*env*turbo.bov*2.5*flutter;if(env<.002)this.bov=0;}}
   if(motorA>0){this.motor[0]=(this.motor[0]+motorF*dt)%1;this.motor[1]=(this.motor[1]+6200*dt)%1;
    tones+=(Math.sin(TAU*this.motor[0])+.35*Math.sin(TAU*2*this.motor[0]))*motorA+Math.sin(TAU*this.motor[1])*motorA*.12;}
   // Outside: the tailpipes, the intake, the block. Inside: the exhaust
   // through the body (the boom kept), the intake and the block through
   // the bulkhead.
   // (The exhaust weighed by the load: on a shut throttle the pulses are
   // short gulps of gas back into the cylinders, not a blowdown.)
   const pulse=this.exhaust.run(load,rev);
   const direct=pulse*(1+.14*this.nitro)+this.exhaust.shake*(1.6+2.6*load+1.3*cockpit+1.1*this.nitro);
   const xk=SX*mix.exhaust*this.weight*(.81+.19*this.burning);
   const xL=exL*xk+direct,xR=exR*xk+direct,iL=inL*SI,iR=inR*SI;
   if(this.meter){const M=this.meter;M.ex+=xL*xL;M.in+=iL*iL;M.block+=knock*knock;M.mech+=mech*mech;M.air+=(air+tones)*(air+tones);M.n++;}
   let L=(xL+iL+knock+mech*.35+air)*outside,Rr=(xR+iR+knock+mech*.35+air)*outside;
   if(cockpit>.001){const c0=this.cabin[0],c1=this.cabin[1];
    const bodyL=c0.boom.run(c0.lp2.run(c0.lp1.run(xL))),bodyR=c1.boom.run(c1.lp2.run(c1.lp1.run(xR)));
    const front=c0.air.run((iL+iR)*.5*mix.cabinIntake+knock*mix.cabinBlock+mech*.6+air*.5);
    L+=(bodyL*1.18+front+xL*.27)*cockpit;Rr+=(bodyR*1.18+front+xR*.27)*cockpit;}
   L+=tones*(1-cockpit*.6);Rr+=tones*(1-cockpit*.6);
   const reflections=this.reflections;
   reflections.run((L+Rr)*.5);
   L+=reflections.left;Rr+=reflections.right;
   // A real engine is some 25 dB louder flat out than at idle: squeezed
   // (about 2.6:1, quick to catch a bang, slow to let go) so both carry,
   // then a touch of saturation.
   const a=Math.abs(L)+Math.abs(Rr);this.level+=(a-this.level)*(a>this.level?this.attack:this.release);
   const squeeze=gain*Math.min(COMP.most,Math.pow(Math.max(this.level,1e-7)/COMP.ref,-COMP.slope));
   this.dcL+=(L-this.dcL)*this.dcK;this.dcR+=(Rr-this.dcR)*this.dcK;
   left[i]=Math.tanh((L-this.dcL)*squeeze)*.85;right[i]=Math.tanh((Rr-this.dcR)*squeeze)*.85;
  }
 }
 // A pop: unburnt fuel lighting in the exhaust, in one of a bank's
 // primaries (a sharp pressure rise and its rattle through the system).
 popIn(bank,a){
  // The firing order alternates banks, starting with bank zero.
  const pair=Math.floor(this.random()*this.cyl.length/2);
  this.popAt(this.cyl[2*pair+bank],a);
 }
 popAt(c,a){
  this.exhaust.pulse(c,this.e.banks[c.index],0,a*.58);
  this.exhaust.snap=Math.max(this.exhaust.snap,a*1.05);
  c.pop=Math.max(c.pop,a*.62e5);c.popT=0;c.popTau=.0025+this.random()*.006;this.pops++;}
 // The engine's indicated power from the last cycle of each cylinder (the
 // work round its pressure-volume loop), kW.
 indicatedPower(){let w=0;for(const c of this.cyl)w+=c.lastWork;return w*this.rpm/120/1000;}
}
