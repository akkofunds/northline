import assert from 'node:assert/strict';
import {createCar,stepCar,resolveBarriers,collideCar,CAR,AVENTADOR,SPECS,PEAK_SLIP,maxCornering} from '../public/car-physics.js';
const flat=(s,o)=>{o.k=0;o.g=0;o.b=0;o.vc=0;},dt=1/240;
function run(car,input,until,road=flat,max=60){let t=0;while(t<max){stepCar(car,typeof input==='function'?input(car,t):input,dt,road);t+=dt;if(until(car,t))break;}return t;}
// Straight line: an M4 Competition's numbers.
let c=createCar();const t100=run(c,{throttle:1},c=>c.u>=100/3.6);const t200=run(c,{throttle:1},c=>c.u>=200/3.6)+t100;
assert(t100>3.7&&t100<4.4,'0-100 km/h '+t100.toFixed(2)+' s');assert(t200>10.5&&t200<12.8,'0-200 km/h '+t200.toFixed(2)+' s');
c=createCar();run(c,{throttle:1},(c,t)=>t>45);assert(c.u*3.6>286&&c.u*3.6<293,'limited at 290 km/h (M Driver\'s Package): '+(c.u*3.6).toFixed(0));
c=createCar();c.u=100/3.6;c.gear=4;run(c,{brake:1},c=>c.u<=.01);assert(c.s>29&&c.s<37,'100-0 km/h in '+c.s.toFixed(1)+' m');
// Grip: about 1 g in a steady bend, and no spin from a held lock at speed.
c=createCar();c.u=25;c.gear=4;run(c,()=>({throttle:.35,steer:1}),(c,t)=>t>5,(s,o)=>{o.k=.01;o.g=0;o.b=0;o.vc=0;});assert(Math.abs(c.ay)/9.81>.85&&Math.abs(c.ay)/9.81<1.15,'lateral grip '+(Math.abs(c.ay)/9.81).toFixed(2)+' g');
// Stability control keeps the tail in line and the car turning; without it
// the car slides further but a held lock still does not spin it.
for(const [assists,kmh,most] of [[undefined,216,.1],[undefined,260,.12],['off',216,.25]]){c=createCar();c.u=kmh/3.6;c.gear=7;let worst=0;
 run(c,{throttle:.5,steer:1,assists},(car,t)=>{worst=Math.max(worst,Math.abs(Math.atan2(car.v,car.u)));return t>3;});
 assert(worst<most,`held lock at ${kmh} km/h, assists ${assists||'on'}: slip ${(worst*57.3).toFixed(1)}°`);if(!assists)assert(c.psi>.45,'keeps turning: '+(c.psi*57.3).toFixed(0)+'° in 3 s');}
// No auto turn: round a fast sweeper (140 km/h, a 250 m radius eased in
// over 110 m like the loop's bends) with the wheel left straight, the car
// does not steer itself along the road. It runs on straight (no yaw) and
// the bend falls away from it, as a real car's would with the wheel held
// straight; stability control has nothing to do.
c=createCar();c.u=38.9;c.gear=5;let dsc=0,yaw=0;run(c,car=>({throttle:Math.max(0,Math.min(1,(38.9-car.u)*.5+.3)),steer:0}),(car,t)=>{if(car.esc)dsc++;yaw=Math.max(yaw,Math.abs(car.r));return t>4;},(s,o)=>{o.k=Math.min(1,Math.max(0,s/110))/250;o.g=0;o.b=0;o.vc=0;});
assert(yaw<.002,'hands off, the car does not turn itself into the bend: yaw rate '+yaw.toFixed(4)+' rad/s');assert(c.x<-10,'it runs on straight and the bend falls away: '+c.x.toFixed(1)+' m');assert.equal(dsc,0,'stability control stays out');
// The body moves on its springs: nose dives under braking, rolls out of a bend.
c=createCar();c.u=30;c.gear=5;run(c,{brake:1},(c,t)=>t>.4);assert(c.pitch>.01,'nose dives');
c=createCar();c.u=25;c.gear=4;run(c,{steer:1,throttle:.3},(c,t)=>t>1);assert(c.ay>3&&c.roll>.01,'turning right rolls the body left (outward)');
// A climb slows the car; reverse works from a standstill.
c=createCar();c.u=30;c.gear=6;run(c,{},(c,t)=>t>5,(s,o)=>{o.k=0;o.g=.06;o.b=0;o.vc=0;});assert(c.u<27,'a 6% climb slows a coasting car');
c=createCar();run(c,{brake:1},(c,t)=>t>1.5);assert.equal(c.u,0);assert.equal(c.reverse,false);
run(c,{reverse:true},(c,t)=>t>1.5);assert.equal(c.gear,'R');assert(c.u<-2,'reverse');
// Barriers and other cars push back.
c=createCar(0,5);c.u=30;c.gear=5;c.psi=.35;let hit=null;run(c,{throttle:.3},(car,t)=>{const h=resolveBarriers(car,-6.9,8.4);if(h.length&&!hit)hit=h[0];return t>2;});assert(hit&&hit.impact>3,'wall strike');assert(c.x<=8.4-CAR.width/2+.05,'kept inside the barrier');assert(Math.abs(c.psi)<.2,'glances off along the wall');
// Brushing the outside wall in a bend and steering away from it, the car
// comes off the wall: a touch at its tail does not swing the nose back into
// it (at 120 mph in a 320 m bend against the outside barrier, the key held
// into the bend).
{c=createCar(0,7.4);c.u=120/2.237;c.gear=6;c.r=-c.u/320;let late=0,most=-Infinity;
 run(c,{throttle:1,steer:-1},(car,t)=>{const h=resolveBarriers(car,-6.9,8.4);if(t>.8&&h.length)late++;if(h.length)most=Math.max(most,car.r);return t>2;},(s,o)=>{o.k=-1/320;o.g=0;o.b=0;o.vc=0;});
 assert(late===0&&c.x<6.5,`off the wall in a bend: x ${c.x.toFixed(2)} m, ${late} touches after 0.8 s`);assert(most<0,`a touch never turns the car back into the wall (yaw ${most.toFixed(3)} rad/s)`);}
c=createCar(0,0);c.u=35;const contact=collideCar(c,{x:0,z:4.5,heading:0,length:4.5,width:1.85,speed:25,lateral:0,mass:1350});assert(contact&&contact.impact>5&&c.u<35&&contact.impulse<0,'rear-ending a slower car slows you and pushes it on');
// Steering. Hold speed with the throttle and steer on a flat, straight road.
const hold=(car,v0,steer,extra={})=>({throttle:Math.max(0,Math.min(1,(v0-car.u)*.8+.35)),steer:typeof steer==='function'?steer(car):steer,...extra});
const G=9.81;
// A held key at any speed corners on the edge of the grip (about 1.15 g),
// the front tyres short of their peak slip angle (no plough), the nose does
// not dart in (yaw rate at most about a quarter past its steady value) and
// stability control has almost nothing to do.
for(const kmh of [60,100,160,220,260]){const v0=kmh/3.6;c=createCar();c.u=v0;c.gear=7;let peak=0,esc=0,front=0;
 run(c,car=>hold(car,v0,1),(car,t)=>{peak=Math.max(peak,car.r);if(car.esc)esc+=dt;if(t>1)front=Math.max(front,Math.abs(car.slipFront));return t>4;});
 const g=c.u*c.r/G;assert(g>1.1&&g<1.25,`held lock at ${kmh} km/h corners at ${g.toFixed(2)} g`);
 assert(peak<c.r*1.3,`held lock at ${kmh} km/h: yaw rate peaks ${(peak/c.r*100-100).toFixed(0)}% past its steady value`);
 assert(front<=PEAK_SLIP,`held lock at ${kmh} km/h: front slip ${front.toFixed(3)} stays short of the peak`);assert(esc<.25,`held lock at ${kmh} km/h: stability control ${esc.toFixed(2)} s`);}
// A gamepad's half lock is half the grip, at any speed.
for(const kmh of [100,220]){const v0=kmh/3.6;c=createCar();c.u=v0;c.gear=7;run(c,car=>hold(car,v0,.5,{analog:true}),(car,t)=>t>3);const g=c.u*c.r/G;assert(g>.48&&g<.62,`half lock at ${kmh} km/h: ${g.toFixed(2)} g`);}
// A lane change at 200 km/h: tap right, then tap left to straighten. The
// car moves over, ends up pointing straight and does not weave; the wheel
// never chatters from one step to the next.
{const v0=200/3.6;c=createCar();c.u=v0;c.gear=7;let swings=0,last=0,prev=0,prevD=0,chatter=0,step=0,lastTurn=-9;
 run(c,(car,t)=>hold(car,v0,t<.25?1:t>.85&&t<1.1?-1:0),(car,t)=>{step++;const d=car.steer-prev;if(Math.abs(d)>1e-6&&Math.abs(prevD)>1e-6&&Math.sign(d)!==Math.sign(prevD)){if(step-lastTurn<=2)chatter++;lastTurn=step;}prevD=d;prev=car.steer;
  if(t>1.2&&Math.abs(car.r)>.004){const sg=Math.sign(car.r);if(last&&sg!==last)swings++;last=sg;}return t>4;});
 assert(c.x>1&&c.x<3,'a lane change moves the car over: '+c.x.toFixed(2)+' m');assert.equal(swings,0,'without weaving: '+swings+' swings');
 assert(Math.abs(c.psi)<.01&&Math.abs(c.r)<.002,'and ends pointing straight: '+(c.psi*57.3).toFixed(2)+'°');assert(chatter<=3,'the wheel does not chatter: '+chatter+' step-to-step reversals');}
// Let go and the car stops turning where it points: after a tap at 110 to
// 260 km/h the turn it started runs on for a moment (the car's own inertia)
// but never swings back, a short tap is a fine correction (under 0.5 m/s
// sideways) and a longer one turns it several times further, the car
// answering within a few hundredths of a second.
for(const kmh of [110,160,210,260]){const v0=kmh/3.6;const turned=[];
 for(const tap of [.05,.2]){c=createCar();c.u=v0;c.gear=7;let atRelease=0,most=0,moving=0;
  run(c,(car,t)=>hold(car,v0,t<tap?1:0),(car,t)=>{if(t<=tap)atRelease=car.psi;most=Math.max(most,car.psi);if(!moving&&Math.abs(car.ay)>.3)moving=t;return t>2;});
  assert(moving>0&&moving<.05,`${kmh} km/h: the car answers a ${tap} s tap in ${(moving*1000).toFixed(0)} ms`);
  assert(most-c.psi<.05/57.3,`${kmh} km/h: no swing back after a ${tap} s tap (${((most-c.psi)*57.3).toFixed(3)}°)`);
  assert(Math.abs(c.r)<.001,`${kmh} km/h: the car stops turning after a ${tap} s tap`);
  if(tap===.2)assert(c.psi<atRelease*1.8,`${kmh} km/h: a 0.2 s tap runs on from ${(atRelease*57.3).toFixed(2)}° to ${(c.psi*57.3).toFixed(2)}°`);
  turned.push(c.psi*57.3);}
 const drift=v0*Math.sin(turned[0]/57.3);assert(drift<.5&&turned[1]>turned[0]*4,`${kmh} km/h: a 0.05 s tap turns the car ${turned[0].toFixed(2)}° (${drift.toFixed(2)} m/s sideways), a 0.2 s tap ${turned[1].toFixed(2)}°`);}
// Bends on the keys alone, with human timing and no help from the car:
// every 0.1 s the driver looks 0.8 s up the road and compares the turn that
// would bring the car onto the line there with the turn it is making now
// (pure pursuit), holds the key for more turn, lets go for less and only
// steers the other way for a turn the other way; they act 0.15 s later. The
// downtown bend (230 m radius, eased in over 110 m like the loop's) at
// 160 km/h (0.88 g) and 170 km/h (0.99 g), and the end loop (82 m) at
// 100 km/h: tapping the key, the car stays within a few metres of the line,
// without stability control.
function keyDriver(spec,kmh,radius){const v0=kmh/3.6;c=createCar(0,0,spec);c.u=v0;c.gear=6;let worst=0,esc=0,key=0;const plan=[],seen={};
 const bend=(s,o)=>{o.k=Math.min(1,Math.max(0,s/110))/radius;o.g=0;o.b=0;o.vc=0;};
 run(c,(car,t)=>{if(Math.round(t/dt)%24===0){bend(car.s,seen);const D=Math.max(15,car.u*.8),lateral=-(car.x+(car.psi+Math.atan2(car.v,car.u))*D-seen.k*D*D/2),want=2*lateral/(D*D),now=car.r/Math.max(5,car.u),e=.0006;
   plan.push([t+.15,want-now>e?(want>-e?1:0):want-now<-e?(want<e?-1:0):0]);}while(plan.length&&plan[0][0]<=t)key=plan.shift()[1];return hold(car,v0,key);},
  (car,t)=>{if(car.s>110+v0)worst=Math.max(worst,Math.abs(car.x));if(car.esc)esc+=dt;return t>10;},bend);
 return {worst,esc};}
for(const [kmh,radius,most] of [[160,230,2.5],[170,230,3],[100,82,2.5]]){const {worst,esc}=keyDriver(CAR,kmh,radius);
 if(process.env.SHOW_BENDS)console.log(`  ${kmh} km/h, ${radius} m: worst ${worst.toFixed(2)} m, stability control ${esc.toFixed(2)} s`);assert(worst<most,`keys alone round a ${radius} m bend at ${kmh} km/h: worst ${worst.toFixed(2)} m off the line`);assert(esc<.05,`no stability control in the bend: ${esc.toFixed(2)} s`);}
// The bend assist: flat out into a bend too fast for the car (the 320 m
// end loops, eased in over 110 m), the wheel held into it by a driver who
// looks ahead (a gamepad's stick, set each step): the car eases off and
// brakes to what the bend allows and holds its line, where flat out it would
// only go faster and run wide. A bend the car can make at its speed is left
// alone.
function flatOut(spec,mph,radius,{throttle=null}={}){const v0=mph/2.237;c=createCar(0,0,spec);c.u=v0;c.gear=6;let worst=0,slowest=v0,assist=0;const seen={};
 const bend=(s,o)=>{o.k=s<20?0:Math.min(1,(s-20)/110)/radius;o.g=0;o.b=0;o.vc=0;};
 run(c,car=>{const D=Math.max(15,car.u*.8);let h=0,off=0;for(let d=0;d<D;d++){bend(car.s+d,seen);h+=seen.k;off+=h;}
   const want=2*-(car.x+(car.psi+Math.atan2(car.v,car.u))*D-off)/(D*D)*car.u,steer=Math.max(-1,Math.min(1,want/(maxCornering(car.u,spec)/car.u)));
   return {throttle:throttle?throttle(car,v0):1,steer,analog:true};},
  (car,t)=>{if(car.s>20){worst=Math.max(worst,Math.abs(car.x));slowest=Math.min(slowest,car.u);assist=Math.max(assist,car.under);}return car.s>130+Math.PI*radius;},bend);
 return {worst,slowest:slowest*2.237,assist};}
for(const [spec,mph,limit] of [[CAR,140,137],[AVENTADOR,160,148],[SPECS.p1,165,154]]){const {worst,slowest,assist}=flatOut(spec,mph,320);
 if(process.env.SHOW_BENDS)console.log(`  flat out at ${mph} mph into the 320 m loop: worst ${worst.toFixed(2)} m, slows to ${slowest.toFixed(0)} mph, assist ${assist.toFixed(2)}`);
 assert(worst<3&&slowest<limit&&assist>.5,`${spec.name||spec.id}: flat out at ${mph} mph into the 320 m loop it slows to ${slowest.toFixed(0)} mph and holds its line (${worst.toFixed(2)} m)`);}
{const {worst,assist,slowest}=flatOut(CAR,105,320,{throttle:(car,v0)=>Math.max(0,Math.min(1,(v0-car.u)*.8+.35))});assert(assist<.01&&slowest>104&&worst<1,`a bend the car can make is left alone (assist ${assist.toFixed(2)})`);}
// The Lamborghini Aventador SVJ, on its own numbers: Lamborghini's 0-100 km/h
// in 2.8 s, 0-200 km/h in 8.6 s, over 350 km/h and 100-0 km/h in 30 m;
// quicker, faster and stopping shorter than the M4 everywhere, with more
// grip; all-wheel drive puts the V12 down from a standstill; and the same
// steering: a held key on the edge of the grip, no swing back, the bends on
// the keys alone.
const sv={};{c=createCar(0,0,AVENTADOR);sv.t100=run(c,{throttle:1},c=>c.u>=100/3.6);sv.t200=run(c,{throttle:1},c=>c.u>=200/3.6)+sv.t100;
 c=createCar(0,0,AVENTADOR);let front=0;run(c,{throttle:1},(car,t)=>{if(t<1&&car.tc)front++;return t>60;});sv.top=c.u*3.6;
 c=createCar(0,0,AVENTADOR);c.u=100/3.6;c.gear=4;run(c,{brake:1},c=>c.u<=.01);sv.b100=c.s;
 assert(sv.t100>2.65&&sv.t100<2.95,'SVJ 0-100 km/h '+sv.t100.toFixed(2)+' s (Lamborghini: 2.8 s)');assert(sv.t200>8&&sv.t200<8.9,'SVJ 0-200 km/h '+sv.t200.toFixed(2)+' s (Lamborghini: 8.6 s)');
 assert(sv.top>348&&sv.top<354,'SVJ top speed '+sv.top.toFixed(1)+' km/h (Lamborghini: over 350)');assert(sv.b100>28.5&&sv.b100<31.5,'SVJ 100-0 km/h in '+sv.b100.toFixed(1)+' m (Lamborghini: 30 m)');
 assert(sv.t100<t100-.8&&sv.t200<t200-2&&sv.top>c.u*0+300&&sv.b100<31.4,'the SVJ beats the M4: 0-100 '+sv.t100.toFixed(2)+' vs '+t100.toFixed(2)+' s, 0-200 '+sv.t200.toFixed(1)+' vs '+t200.toFixed(1)+' s');
 for(const kmh of [60,100,160,220,260])assert(maxCornering(kmh/3.6,AVENTADOR)>maxCornering(kmh/3.6,CAR)*1.08,`SVJ out-corners the M4 at ${kmh} km/h`);
 assert.equal(SPECS.aventador,AVENTADOR);assert.equal(SPECS.bmw,CAR);
 // The V12 has no turbo to wait for: full torque the moment the throttle opens.
 c=createCar(0,0,AVENTADOR);c.u=30;c.gear=2;run(c,{throttle:1},(car,t)=>t>.3);assert.equal(c.boost,0,'no boost on the V12');const m4=createCar(0,0,CAR);m4.u=30;m4.gear=3;run(m4,{throttle:1},(car,t)=>t>.3);assert(c.ax>5&&c.ax>m4.ax+1,'the V12 pulls at once: '+c.ax.toFixed(1)+' m/s2 after 0.3 s (M4 '+m4.ax.toFixed(1)+')');}
for(const kmh of [100,200,280]){const v0=kmh/3.6;c=createCar(0,0,AVENTADOR);c.u=v0;c.gear=6;let peak=0,esc=0,worst=0;
 run(c,car=>hold(car,v0,1),(car,t)=>{peak=Math.max(peak,car.r);if(car.esc)esc+=dt;worst=Math.max(worst,Math.abs(Math.atan2(car.v,car.u)));return t>4;});
 const g=c.u*c.r/G;assert(g>1.22&&g<1.5,`SVJ held lock at ${kmh} km/h corners at ${g.toFixed(2)} g`);assert(peak<c.r*1.3&&esc<.25&&worst<.1,`SVJ at ${kmh} km/h: no dart (${(peak/c.r).toFixed(2)}), stability control ${esc.toFixed(2)} s, slip ${(worst*57.3).toFixed(1)}°`);}
for(const kmh of [140,240]){const v0=kmh/3.6;c=createCar(0,0,AVENTADOR);c.u=v0;c.gear=6;let most=0;run(c,(car,t)=>hold(car,v0,t<.2?1:0),(car,t)=>{most=Math.max(most,car.psi);return t>2;});
 assert(most-c.psi<.05/57.3&&Math.abs(c.r)<.001,`SVJ at ${kmh} km/h: a tap stops where it points (${((most-c.psi)*57.3).toFixed(3)}° back)`);}
for(const [kmh,radius,most] of [[170,230,2.5],[185,230,3],[110,82,2.5]]){const {worst,esc}=keyDriver(AVENTADOR,kmh,radius);
 if(process.env.SHOW_BENDS)console.log(`  SVJ ${kmh} km/h, ${radius} m: worst ${worst.toFixed(2)} m, stability control ${esc.toFixed(2)} s`);assert(worst<most&&esc<.05,`SVJ keys alone round a ${radius} m bend at ${kmh} km/h: worst ${worst.toFixed(2)} m off the line`);}
console.log(`PASS SVJ physics: 0-100 ${sv.t100.toFixed(2)} s, 0-200 ${sv.t200.toFixed(1)} s, ${sv.top.toFixed(0)} km/h, 100-0 in ${sv.b100.toFixed(1)} m, more grip than the M4, the same steering`);
console.log(`PASS M4 physics: 0-100 ${t100.toFixed(2)} s, 0-200 ${t200.toFixed(1)} s, 290 km/h limiter, 100-0 in ~32 m, ~1.15 g grip, steering on the edge of the grip without darting or weaving, taps that stop where they point with no swing back, no auto turn hands off, lane changes and bends on the keys alone, the bend assist flat out into the loops, off the wall in a bend, stability control, pitch and roll, grades, reverse, walls and contact`);
