// Driving model for the garage's cars: a single-track (bicycle) car with
// combined-slip tyres, load transfer, downforce, the engine's torque curve,
// a turbo that takes a moment to build boost (the M4, the P1) or a
// free-revving V12 (the Aventador), the P1's electric motor filling in while
// its turbos spool, and the gearbox: the M4's 8-speed automatic with its
// torque converter, the Aventador's 7-speed ISR with a launch clutch and
// all-wheel drive, the P1's 7-speed dual-clutch. It is integrated in the road's own frame: s along the
// loop, x to the right of the carriageway centreline and psi, the heading
// relative to the road, so a curving, climbing, banked road needs no world
// coordinates here. Each car carries its spec (car.spec); CAR is the M4.
//
// Car frame: u forward, v to the right, yaw rate r clockwise seen from above
// (turning right), steering delta positive to the right.

// Factory figures for the rear-drive M4 Competition: 375 kW (510 PS) at
// 6,250 rpm, 650 Nm from 2,750 to 5,500 rpm, 1,725 kg, 0-100 km/h in 3.9 s
// and 290 km/h with the M Driver's Package. The widebody kit's wider tyres
// (285 front, 305 rear) grip more than the stock 275/285s, and its
// swan-neck wing adds some downforce and drag.
export const CAR=Object.freeze({
 id:'bmw',name:'BMW M4 Competition',cylinders:6,
 mass:1725,inertia:3300,wheelbase:2.857,cgToFront:1.4,cgToRear:1.457,cgHeight:.5,track:1.6,
 length:4.79,width:1.95,wheelRadius:.345,
 mu:1.2,            // peak cornering grip on dry asphalt (the widebody's wide performance tyres)
 longGrip:1.04,     // grip in line (braking, pulling away) against cornering grip
 rearGrip:1.1,rearStiffness:1.14, // the wider rear tyres: grip and cornering stiffness against the fronts
 cda:.8,crr:.012,   // drag area (m^2) and rolling resistance
 cla:.32,aeroFront:.4, // downforce area (m^2) and the share on the front axle
 maxSteer:.56,      // road-wheel angle at full lock
 rackRate:1.6,      // fastest the road wheels turn (rad/s): a quick pair of hands
 torque:[[0,180],[800,230],[1500,370],[2000,510],[2750,650],[5500,650],[6250,573],[7000,505],[7400,470]], // S58: 650 Nm from 2750 to 5500 rpm, 375 kW at 6250 rpm
 turbo:true,        // boost builds with throttle and revs
 converter:true,    // torque converter: the engine runs above the wheels at a launch, torque multiplied
 drag:[28,.0105],   // closed-throttle engine braking (Nm): a + b*rpm
 gears:[5,3.2,2.143,1.72,1.314,1,.822,.64],reverse:3.456,finalDrive:3.154,efficiency:.9,
 idle:850,redline:7200,limiter:7350,shiftUp:7050,shiftTime:[.12,.16],
 frontDrive:0,      // share of the drive on the front axle (rear drive)
 brakeForce:24000,brakeBias:.64,
 topSpeed:80.6      // 290 km/h governor (M Driver's Package)
});
// Lamborghini Aventador SVJ (LP 770-4, 2019): 566 kW (770 CV) at 8,500 rpm,
// 720 Nm at 6,750 rpm from the 6.5-litre naturally aspirated V12, the
// 7-speed ISR (3.909, 2.438, 1.810, 1.458, 1.185, 0.967, 0.844, reverse
// 2.929, final drive 2.867), Haldex all-wheel drive, 1,525 kg dry (about
// 1,700 kg with fluids and a driver), 43/57 front/rear, 2,700 mm wheelbase,
// 1,720/1,680 mm tracks, 4,943 x 2,098 mm, P Zero Corsa 255/30 ZR20 and
// 355/25 ZR21, carbon-ceramic brakes (400 and 380 mm) and ALA 2.0 active
// aero. Lamborghini: 0-100 km/h in 2.8 s, 0-200 km/h in 8.6 s, over
// 350 km/h, 100-0 km/h in 30 m.
export const AVENTADOR=Object.freeze({
 id:'aventador',name:'Lamborghini Aventador SVJ',cylinders:12,
 mass:1770,inertia:2800,wheelbase:2.7,cgToFront:1.539,cgToRear:1.161,cgHeight:.44,track:1.7,
 length:4.943,width:2.098,wheelRadius:.355,
 mu:1.32,longGrip:1.1,rearGrip:1.12,rearStiffness:1.2,
 cda:.78,crr:.012,
 cla:.78,aeroFront:.42,
 maxSteer:.6,       // rear-wheel steering tightens the lock at low speed (11.5 m turning circle)
 rackRate:1.8,
 torque:[[0,260],[1000,330],[2000,450],[3000,540],[4000,600],[5000,650],[5500,675],[6750,720],[7500,705],[8500,636],[8700,615]],
 turbo:false,converter:false,
 launch:6000,       // the clutch holds the revs here on a standing start (Thrust mode)
 drag:[40,.0125],
 gears:[3.909,2.438,1.81,1.458,1.185,.967,.844],reverse:2.929,finalDrive:2.867,efficiency:.85,
 idle:950,redline:8700,limiter:8750,shiftUp:8550,shiftTime:[.13,.15],
 frontDrive:.3,     // Haldex: about a third forward, up to 60% when the rears slip
 brakeForce:23500,brakeBias:.62,
 topSpeed:97.5      // 351 km/h
});
// McLaren P1 (2013): the 3.8-litre twin-turbo V8 (542 kW / 737 PS at
// 7,500 rpm, 720 Nm from 4,000 rpm) with an electric motor (132 kW / 179 PS,
// 260 Nm from standstill, IPAS) for 674 kW (916 PS) and 900 Nm together,
// driving the rear wheels through a 7-speed dual-clutch (the Graziano
// seven-speed it shares with the 12C: 3.98, 2.61, 1.91, 1.48, 1.16, 0.91,
// 0.69, final drive 3.31), 1,490 kg DIN kerb weight, 42/58 front/rear,
// 2,670 mm wheelbase, 1,658/1,525 mm tracks, 4,588 x 1,946 mm, P Zero Corsa
// 245/35 R19 and 315/30 R20, carbon-ceramic brakes and an active rear wing
// (600 kg of downforce in Race mode). McLaren: 0-100 km/h in 2.8 s, 0-200
// km/h in 6.8 s, 0-300 km/h in 16.5 s, 350 km/h (limited), 100-0 km/h in 30 m.
export const P1=Object.freeze({
 id:'p1',name:'McLaren P1',cylinders:8,
 mass:1565,inertia:2350,wheelbase:2.67,cgToFront:1.55,cgToRear:1.12,cgHeight:.42,track:1.59,
 length:4.588,width:1.946,wheelRadius:.347,
 mu:1.33,longGrip:.97, // rear drive only: 916 PS spin the rears off the line where the SVJ's four wheels hook up
 rearGrip:1.14,rearStiffness:1.24,
 cda:.85,crr:.012,  // with the wing and the radiators' drag
 cla:1.2,aeroFront:.4, // the wing and the underfloor: more downforce than the SVJ, short of Race mode
 maxSteer:.58,
 rackRate:1.9,
 torque:[[0,250],[1000,310],[2000,450],[3000,610],[4000,720],[7000,720],[7500,690],[8000,640],[8500,590]], // the V8 alone
 turbo:true,
 electric:Object.freeze({torque:260,power:132000}), // the motor: 260 Nm up to 132 kW, at once
 maxTorque:900,     // the two together, as McLaren rates them
 converter:false,
 launch:4500,       // launch control holds the revs here
 drag:[34,.0118],
 gears:[3.98,2.61,1.91,1.48,1.16,.91,.69],reverse:2.9,finalDrive:3.31,efficiency:.8,
 idle:1000,redline:8500,limiter:8550,shiftUp:8350,shiftTime:[.07,.09],
 frontDrive:0,
 brakeForce:22000,brakeBias:.6,
 topSpeed:97.2      // 350 km/h, limited
});
export const SPECS=Object.freeze({bmw:CAR,aventador:AVENTADOR,p1:P1});
const G=9.81,AIR=1.2;
// Normalised magic-formula lateral curve: peak near 6.3 degrees of slip,
// sliding grip about 83% of the peak. Each car's rear tyres are stiffer by
// its rearStiffness.
const TYRE={B:12.7,C:1.65,E:0};
export const tyreCurve=(alpha,stiffness=1)=>{const x=TYRE.B*stiffness*alpha;return Math.sin(TYRE.C*Math.atan(x-TYRE.E*(x-Math.atan(x))));};
export const PEAK_SLIP=(()=>{let best=0,a=0;for(let i=1;i<400;i++){const t=tyreCurve(i/1000);if(t>best){best=t;a=i/1000;}}return a;})();
// The driver's hands. Keys turn the wheel toward full lock at a rate (share
// of full lock per second) that eases from on to onFast as the speed builds,
// so a tap is a small correction and a held key a full turn, and back to the
// centre at off; a gamepad or wheel is followed at analog (1/s). letGo is
// how long a key must be up before the wheel counts as let go (s). Assisted
// steering: the share of each axle's peak grip full lock uses, the tail slip
// (share of the rear peak) where the wheel starts to catch a slide and how
// hard, the yaw-rate loop's gain (share of full lock per share of the most
// yaw rate the grip gives), how far ahead it looks (s of yaw acceleration)
// and how quickly that yaw acceleration is followed (1/s).
export const STEER=Object.freeze({on:14,onFast:8,off:30,analog:30,letGo:.12,front:.99,rear:.97,catchAt:.8,follow:1.2,gain:3.5,lead:.04,smooth:18});
// The bend assist: it starts with the wheel past `hand` of full lock into a
// bend that takes `from` of the car's grip at its speed (here or `ahead`
// seconds on), and is in full `span` further on: the first half of it eases
// the throttle off, the second brakes. How quickly it comes and goes (1/s),
// the most it brakes (share of the car's weight) and the most it turns the
// car in by braking the inside wheels harder (N m).
export const UNDER=Object.freeze({hand:.6,from:.88,span:.14,ahead:1,rate:5,brake:.4,yaw:700});
// Steady cornering on a flat road at lateral acceleration ay (m/s2) and
// speed u: each axle's share of its grip (y, 1 at the peak) and the steering
// angle it takes, L*ay/u^2 for the geometry plus the front slip angle minus
// the rear one (tyre curves inverted on their rising side).
function axleUse(ay,u,C=CAR){
 const w=C.mass*G,L=C.wheelbase,aero=.5*AIR*C.cla*u*u,lat=C.mass*ay*C.cgHeight/C.track/(w+aero);
 const fzf=w*C.cgToRear/L+aero*C.aeroFront,fzr=w*C.cgToFront/L+aero*(1-C.aeroFront);
 const muF=C.mu*(1-.2*lat*lat*1.15),muR=C.mu*C.rearGrip*(1-.2*lat*lat*.85);
 return [C.mass*ay*C.cgToRear/L/(muF*fzf),C.mass*ay*C.cgToFront/L/(muR*fzr)];
}
const slipFor=(y,stiffness=1)=>Math.tan(Math.asin(Math.min(1,y))/TYRE.C)/(TYRE.B*stiffness);
export function steadySteer(ay,u,C=CAR){
 if(ay<=0)return 0;u=Math.max(u,.5);const [yf,yr]=axleUse(ay,u,C);
 return C.wheelbase*ay/(u*u)+slipFor(yf)-slipFor(yr,C.rearStiffness);
}
// The most lateral g each car holds steadily at speed u, with the front just
// under its peak and the rear a little further from its own (a stable,
// mildly understeering balance), tabulated every 1 m/s.
const CORNERING=new Map();
function cornering(C){let t=CORNERING.get(C);if(t)return t;t=new Float32Array(101);
 for(let i=0;i<t.length;i++){let lo=0,hi=30;for(let k=0;k<40;k++){const mid=(lo+hi)/2,[yf,yr]=axleUse(mid,i,C);if(yf<=STEER.front&&yr<=STEER.rear)lo=mid;else hi=mid;}t[i]=lo;}
 CORNERING.set(C,t);return t;}
export function maxCornering(u,C=CAR){const t=cornering(C),x=clamp(Math.abs(u),0,99.999),i=Math.floor(x),f=x-i;return t[i]+(t[i+1]-t[i])*f;}
export function engineTorque(rpm,C=CAR){
 const T=C.torque;if(rpm<=T[0][0])return T[0][1];
 for(let i=1;i<T.length;i++)if(rpm<=T[i][0]){const [r0,t0]=T[i-1],[r1,t1]=T[i];return t0+(t1-t0)*(rpm-r0)/(r1-r0);}
 return T[T.length-1][1];
}
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const sign=v=>v<0?-1:1;

export function createCar(s=0,x=0,spec=CAR){
 return {spec,s,x,psi:0,u:0,v:0,r:0,steer:0,hand:0,released:0,yawAcc:0,gear:1,rpm:spec.idle,boost:0,shift:0,shiftTo:1,reverse:false,
  electric:0,ax:0,ay:0,pitch:0,roll:0,pitchRate:0,rollRate:0,wheelSpin:0,slipFront:0,slipRear:0,tyreSlide:0,frontLoad:.5,
  speed:0,heading:0,throttle:0,brake:0,driveForce:0,abs:false,tc:false,esc:false,under:0,airborne:0,drift:0,slideSide:0,slideTime:0,commit:0,arcHold:0,slideDemand:0,rearLoss:0,spinSpeed:0,nitro:1,nitroActive:false,nitroPower:0,nitroWait:0};
}
// What the car's speed would be at a given rpm in a gear.
const wheelRpm=(u,ratio,C)=>Math.abs(u)/C.wheelRadius*ratio*C.finalDrive*60/(2*Math.PI);

// Revs for the sound and tachometer. The torque calculation holds a
// fixed stall speed at launch and freezes rpm until the shift ends.
// Let the note rise as the clutch takes up and follow the new gear
// during the cut, without changing the torque delivered to the wheels.
export function indicatedRpm(car){
 const {spec,gear,rpm,shift,shiftTo,throttle=0,u}=car;
 if(!spec?.gears?.[gear-1]||!u||car.reverse)return rpm;
 const coupled=g=>clamp(wheelRpm(u+Math.max(0,car.spinSpeed||0),spec.gears[g-1],spec),spec.idle,spec.limiter);
 const wheel=coupled(gear);
 const slip=gear===1 ? throttle*(spec.converter ? .62 : .66) : 0;
 const from=wheel+(rpm-wheel)*slip;
 if(!(shift>0)||shiftTo===gear||!spec.gears[shiftTo-1])return from;
 const up=shiftTo>gear,t=clamp(1-shift/spec.shiftTime[up?0:1],0,1);
 return from+(coupled(shiftTo)-from)*t*t*(3-2*t);
}

// The same motion in another car (the garage swaps cars on the road): where
// it is, its heading and velocity, in the gear that suits the speed.
export function swapCar(car,spec){
 const next=createCar(car.s,car.x,spec);
 for(const k of ['psi','u','v','r','reverse','nitro','nitroWait'])next[k]=car[k];
 if(!next.reverse){let g=1;while(g<spec.gears.length&&wheelRpm(next.u,spec.gears[g-1],spec)>spec.shiftUp*.9)g++;
  next.gear=next.shiftTo=g;next.rpm=clamp(wheelRpm(next.u,spec.gears[g-1],spec),spec.idle,spec.redline);}
 return next;
}

function gearbox(car,throttle,brake,dt){
 const C=car.spec;
 if(car.reverse){car.gear='R';return;}
 if(car.shift>0){car.shift-=dt;if(car.shift<=0)car.gear=car.shiftTo;return;}
 // In a slide the longitudinal component alone can be close to zero.
 // Hold the engaged gear under power until the driven wheels straighten.
 if(car.drift>.35&&throttle>.25&&Math.abs(car.v)>Math.abs(car.u)*.68)return;
 const g=car.gear,top=C.gears.length,rpm=wheelRpm(car.u,C.gears[g-1],C),k=C.redline/7200;
 // Sport-mode shift points: hold gears to the redline when flat out, short
 // shift when cruising, kick down when the throttle goes in.
 const up=throttle>.85?C.shiftUp:(2300+throttle*4200)*k,down=brake>.3?(2900+brake*900)*k:(1250+throttle*2600)*k;
 let next=g;
 if(rpm>up&&g<top)next=g+1;
 else if(g>1&&wheelRpm(car.u,C.gears[g-2],C)<Math.min(up-450*k,down>rpm?6600*k:down)&&rpm<down)next=g-1;
 if(next!==g){car.shiftTo=next;car.shift=next>g?C.shiftTime[0]:C.shiftTime[1];}
}

// road(s,out) fills out.k (curvature, right positive), out.g (grade), out.b
// (bank, right edge lower positive) and out.vc (vertical curvature, sag positive).
const roadAt={k:0,g:0,b:0,vc:0},ahead={k:0,g:0,b:0,vc:0};
export function stepCar(car,input,dt,road){
 dt=clamp(dt,0,.05);if(dt<=0)return car;
 const C=car.spec||CAR,throttleIn=clamp(input.throttle||0,0,1),brakeIn=clamp(input.brake||0,0,1),steerIn=clamp(input.steer||0,-1,1),assist=input.assists!=='off';
 roadAt.runoff=0;roadAt.bend=ahead.bend=undefined;road(car.s,roadAt);
 const m=C.mass,a=C.cgToFront,b=C.cgToRear,L=C.wheelbase,speed=Math.abs(car.u),rearPeak=PEAK_SLIP/C.rearStiffness;
 // Only Q engages reverse. S always requests braking on both axles.
 if(!car.reverse&&speed<.6&&input.reverse&&!brakeIn&&!throttleIn){car.reverse=true;car.gear='R';}
 if(car.reverse&&speed<.6&&!input.reverse){car.reverse=false;car.gear=1;}
 const brake=car.reverse?Math.max(throttleIn,brakeIn):brakeIn;
 const throttle=brake>.05?0:car.reverse?Number(!!input.reverse):throttleIn;
 car.throttle=damp(car.throttle,throttle,14,dt);car.brake=damp(car.brake,brake,18,dt);
 // --- Steering. The keys turn a steering wheel (hand, -1 to 1): toward a
 // held key progressively, so a tap is a small correction and a held key a
 // full turn, and straight back to the centre (and through it, for the other
 // key) when it is let go. A gamepad or wheel sets it directly.
 if(input.analog)car.hand=damp(car.hand,steerIn,STEER.analog,dt);
 else{const back=steerIn===0||steerIn*car.hand<0,rate=back?STEER.off:STEER.on+(STEER.onFast-STEER.on)*clamp((speed-10)/35,0,1);car.hand+=clamp(steerIn-car.hand,-rate*dt,rate*dt);}
 car.released=steerIn===0?car.released+dt:0;
 const frontTravel=speed>1?clamp(Math.atan2(car.v+a*car.r,speed),-1.4,1.4):0,rearSlip=speed>1?clamp(Math.atan2(car.v-b*car.r,speed),-.6,.6):0,hand=car.hand;
 // Street response adds lateral grip at committed steering inputs. Retain
 // short, precise corrections near centre, especially at highway speeds.
 const sport=assist&&input.sport;
 const turn=sport?clamp((Math.abs(hand)-.17)/.72,0,1):0;
 const travel=Math.hypot(car.u,car.v);
 const lockMax=C.maxSteer+(sport ? .195 : 0)+car.drift*.41;
 // Space changes the rear-axle balance only when the driver commits to
 // a turn. Holding it in a straight line applies no brake or yaw moment.
 const beta=Math.atan2(-car.v,Math.max(1,car.u));
 const request=assist&&input.driftMode&&travel>5&&car.u>0&&!car.reverse&&brake<.1;
 if(request&&Math.abs(steerIn)>.16){
  if(!car.slideTime)car.slideSide=sign(steerIn);
  // A short correction trims the angle. Sustained opposite lock crosses
  // through centre and transfers the slide into the next bend.
  if(steerIn*car.slideSide<-.32&&beta*car.slideSide<.095&&car.slideTime>.28){
   car.slideSide=sign(steerIn);car.commit=0;
  }
 }
 const skid=!!(request&&car.slideSide&&(car.slideTime||Math.abs(steerIn)>.16));
 const side=car.slideSide,into=hand*side,counter=Math.max(0,-into);
 const power=car.throttle*(1-C.frontDrive*.48);
 const catchRate=5.2-power*1.35+counter*3+car.brake*2;
 const range=clamp((travel-4)/10,0,1)*clamp(1-(travel-31)*.012,.54,1);
 if(skid){
  car.slideTime+=dt;
  // A sustained powered steering input progressively asks for more yaw.
  // A quick flick, unwinding the steering, or lifting the throttle trims it.
  const angle=clamp(input.driftAngle??80,40,80)*Math.PI/180;
  const push=clamp((into-.42)/.58,0,1)*clamp((car.throttle-.42)/.58,0,1);
  // Feed one continuous target to the yaw controller. The old entry
  // and extension phases let the car settle at ~35° before rotating again.
  const duration=2.12;
  car.commit=clamp(car.commit+dt*(push*4-3),0,duration);
  const t=car.commit/duration;
  const entry=range*(.155+.305*power+.235*into-.37*counter);
  const reach=clamp((travel-9)/10,0,1);
  const initial=Math.min(entry*.39,angle*.37);
  const sweep=initial+(angle-initial)*t;
  const demand=side*(entry+(sweep-entry)*reach*push);
  car.slideDemand=damp(car.slideDemand,demand,9.5,dt);
 }else{
  // Blend out the target from the measured angle. Throttle slows the
  // catch a little but cannot start another drift after Space is released.
  if(car.slideTime)car.slideDemand=beta;
  car.slideTime=car.commit=0;
  car.slideDemand=damp(car.slideDemand,0,catchRate,dt);
 }
 const carrying=side&&travel>4?clamp((Math.abs(beta)-.044)/.155,0,1):0;
 car.drift=damp(car.drift,skid?1:carrying,skid?15:10,dt);
 if(car.drift<.002&&!skid){car.drift=car.slideSide=car.slideDemand=0;}
 const drift=car.drift,slideTarget=car.slideDemand;
 // Meter rear torque under load to retain cornering grip. Feeding in
 // steering buys a tighter line, while unwinding lets the car accelerate.
 const corner=drift*Math.max(0,into);
 // Let the cornering force decay with the rear slip on exit. A direct
 // countersteer still cancels it immediately for linked bends.
 car.arcHold=!drift?0:skid||counter>.05?Math.max(0,into):car.arcHold*Math.exp(-dt*2.15);
 const agility=1+turn*.43*(1-drift)+.39*corner;
 let target;
 if(assist){
  // With the assists on, the wheel asks for a rate of turn: the hand's share
  // of the most the grip gives at this speed, so full lock holds the car on
  // the edge of its grip, the front tyres just under their peak, at any
  // speed, and the wheel straight asks for none: the car only turns when
  // the driver turns it, never by itself round a bend. The lock is the
  // steady angle for that rate (see steadySteer) plus a share of the
  // difference between the rate asked for and the car's own: the car turns
  // in at once, stops turning the moment the wheel comes back and does not
  // swing back past it. It never goes past the full-grip lock; a tail past
  // most of its grip is caught with opposite lock.
  const base=maxCornering(speed,C),cap=base*agility/Math.max(speed,1);
  const standard=Math.min(C.maxSteer,steadySteer(base,speed,C));
  const lock=Math.min(lockMax,standard+C.wheelbase*base*(agility-1)/Math.max(1,speed*speed)+.029*turn);
  const fade=clamp((car.u-4)/6,0,1),share=hand;
  const command=Math.sign(share)*Math.min(lockMax,Math.min(C.maxSteer,steadySteer(Math.abs(share)*base,speed,C))+Math.abs(share)*(lock-standard));
  const correct=fade*STEER.gain*(share-(car.r+car.yawAcc*STEER.lead)/cap)*lock;
  const catchSlide=car.u>1?Math.max(0,Math.abs(rearSlip)-rearPeak*STEER.catchAt)*Math.sign(rearSlip)*STEER.follow*Math.min(1,car.u/6):0;
  target=clamp(command+correct,-lock,lock)+catchSlide;
 }else{
  // Without them the wheel is the wheel, and hands off (no key for a
  // moment, not the gap between taps) the caster lines the front wheels up
  // with the way they are travelling.
  const free=clamp((car.released-STEER.letGo)/.2,0,1)*(1-Math.abs(hand));
  target=hand*C.maxSteer+free*frontTravel*.85;
 }
 // Aim the wheels along the front contact patch's travel as the tail
 // swings out. Grip steering returns as the slip dissipates.
 if(assist&&drift){
  const trail=frontTravel+side*(.062+.048*into-.03*counter)+(skid ? .22 : .085)*(slideTarget-beta);
  target+=(trail-target)*drift;
 }
 const rack=C.rackRate*(1+.75*turn+.92*drift);
 car.steer+=clamp(clamp(target,-lockMax,lockMax)-car.steer,-rack*dt,rack*dt);
 const delta=car.steer;
 // --- Loads: weight, crest/sag, longitudinal transfer from last step.
 const cosGrade=1/Math.sqrt(1+roadAt.g*roadAt.g),vertical=Math.max(.15*G,G*cosGrade+clamp(car.u*car.u*roadAt.vc,-.85*G,1.2*G));
 const fz=m*vertical,transfer=clamp(m*car.ax*C.cgHeight/L,-.42*fz,.42*fz),aero=.5*AIR*C.cla*car.u*car.u;
 let fzf=fz*b/L-transfer+aero*C.aeroFront,fzr=fz*a/L+transfer+aero*(1-C.aeroFront);fzf=Math.max(fzf,.05*fz);fzr=Math.max(fzr,.05*fz);
 car.frontLoad=fzf/(fzf+fzr);
 // Lateral load transfer costs grip (tyre load sensitivity); the front takes
 // the larger share. The wider rear tyres hold on a little longer than the
 // fronts: a stable, mildly understeering balance at the limit, like the real
 // cars, so a fast sweeper does not snap the tail round.
 const latShare=Math.abs(m*car.ay*C.cgHeight/C.track)/(fz+aero);
 const grip=C.mu*(1-.23*roadAt.runoff);
 const muF=grip*(1-.2*latShare*latShare*1.15),muR=grip*C.rearGrip*(1-.2*latShare*latShare*.85);
 // --- Engine and gearbox.
 gearbox(car,throttle,brake,dt);
 const ratio=car.reverse?C.reverse:C.gears[(car.shift>0?Math.min(car.gear,car.shiftTo):car.gear)-1];
 const wheel=wheelRpm(car.u+Math.max(0,car.spinSpeed),ratio,C);
 // Pulling away: the M4's torque converter lets the engine run above the
 // wheels (and multiplies its torque); the Aventador's clutch slips with the
 // revs held at its launch speed, flat out.
 const stall=C.converter?(car.reverse?1800:1800+car.throttle*1900):(car.reverse?1600:C.idle+(C.launch-C.idle)*car.throttle),coupled=Math.max(wheel,C.idle);
 const rpmTarget=car.shift>0?car.rpm:(wheel<stall&&car.throttle>.05?Math.max(coupled,stall*Math.min(1,car.throttle*1.4)):coupled);
 car.rpm=damp(car.rpm,Math.min(C.limiter,rpmTarget),car.shift>0?6:22,dt);
 // Turbo boost builds with throttle and revs over a fraction of a second;
 // the V12 has none to wait for.
 let charge=1;
 if(C.turbo){const boostTarget=car.throttle*clamp((car.rpm-1200)/1700,0,1);car.boost=damp(car.boost,boostTarget,boostTarget>car.boost?3.2:7,dt);charge=.48+.52*car.boost;}
 // Ease engine drag into a loaded rear axle when the driver lifts mid-turn.
 const coast=sport&&!skid&&!car.reverse?turn*(1-drift)*(1-car.brake):0;
 let torque=car.throttle>.02?engineTorque(car.rpm,C)*car.throttle*charge:-(C.drag[0]+car.rpm*C.drag[1])*(1-car.brake*.6)*(1-.68*coast);
 // The P1's electric motor: its torque is there at once, filling the gap
 // while the turbos spool, up to the pair's combined limit.
 car.electric=0;
 if(C.electric&&car.throttle>.02){const motor=Math.min(C.electric.torque,C.electric.power/Math.max(car.rpm*Math.PI/30,1))*car.throttle;car.electric=motor/C.electric.torque;torque=Math.min(torque+motor,C.maxTorque||Infinity);}
 // Four seconds of boost per tank. Inject torque upstream of the tyre
 // model, so a gear change interrupts thrust and a spinning tyre can waste it.
 car.nitroActive=!!input.nitro&&car.nitro>0&&car.u>4&&!car.reverse&&throttle>.2&&
  !input.driftMode&&drift<.1&&car.shift<=0&&car.rpm<C.limiter-20;
 if(car.nitroActive){
  car.nitro=Math.max(0,car.nitro-dt/4);car.nitroWait=2;
 }else{
  car.nitroWait=Math.max(0,car.nitroWait-dt);
  if(!input.nitro&&!car.nitroWait&&!car.reverse&&travel>4){
   const sliding=drift*clamp((Math.abs(beta)-.14)/.24,0,1);
   car.nitro=Math.min(1,car.nitro+dt*(1+sliding*2)/20);
  }
 }
 car.nitroPower=damp(car.nitroPower,car.nitroActive?1:0,car.nitroActive?12:8,dt);
 if(car.nitroActive&&torque>0)torque*=1+.65*car.nitroPower;
 if(car.rpm>=C.limiter-20||car.shift>0||(!car.reverse&&car.u>C.topSpeed+8*car.nitroPower))torque=Math.min(torque,0);
 // Torque multiplication while the converter slips at a launch.
 const slipFactor=C.converter&&wheel<stall?1+.9*clamp(1-wheel/stall,0,1):1;
 let drive=torque*ratio*C.finalDrive*C.efficiency*slipFactor/C.wheelRadius*(car.reverse?-1:1);
 if(speed<.3&&car.throttle<.05)drive=0;
 // --- Service brakes on both axles.
 const dir=Math.abs(car.u)>.05?sign(car.u):0;
 let brakeF=car.brake*C.brakeForce,brakeFront=brakeF*C.brakeBias,brakeRear=brakeF*(1-C.brakeBias);
 // --- Slip angles and pure lateral forces.
 const u=Math.max(speed,.5);
 const alphaF=Math.atan2(car.v+a*car.r,u)-delta*(car.u<0?-1:1),alphaR=Math.atan2(car.v-b*car.r,u);
 // --- Bend assist (with the assists on): the wheel held well over into a
 // bend too fast for the car (following the road a second ahead takes a
 // sharper turn than the grip gives at this speed: flat out the car only
 // goes faster and wider). Like a driver backing off, it eases the throttle
 // and then brakes (with the brakes' own balance, so the car stays settled),
 // until the car is slow enough to hold the bend with a little grip to
 // spare. It eases in over a moment, never acts on a bend the car can make
 // at its speed (nor on the straight), and the driver still does the
 // steering.
 let underYaw=0;
 if(assist&&!car.reverse&&car.u>12&&!skid&&drift<.1&&Math.abs(hand)>UNDER.hand){
  road(car.s+car.u*UNDER.ahead,ahead);const k=Math.max((roadAt.bend??roadAt.k)*sign(hand),(ahead.bend??ahead.k)*sign(hand));
  const over=k>0?k*car.u*car.u/(maxCornering(car.u,C)*agility):0;
  car.under=damp(car.under,clamp((over-UNDER.from)/UNDER.span,0,1)*clamp((Math.abs(hand)-UNDER.hand)/.25,0,1),UNDER.rate,dt);
 }else car.under=damp(car.under,0,UNDER.rate*2,dt);
 if(car.under>.005){if(drive>0)drive*=1-Math.min(1,car.under*2);const extra=Math.max(0,car.under*2-1)*UNDER.brake*m*G;brakeFront+=extra*C.brakeBias;brakeRear+=extra*(1-C.brakeBias);underYaw=sign(hand)*car.under*UNDER.yaw;}
 let fyf=-tyreCurve(alphaF)*muF*fzf,fyr=-tyreCurve(alphaR,C.rearStiffness)*muR*fzr;
 // --- Combined slip: each axle's friction ellipse (tyres grip a little more
 // in line than sideways, by the car's longGrip). ABS and traction control leave room for the
 // cornering force the car is already using; without them a locked or
 // spinning wheel gives up its side grip.
 const rearGrip=1+.46*turn*(1-drift)+.245*corner+.07*coast*(1-car.throttle);
 const capF=muF*fzf*agility,capR=muR*fzr*rearGrip;
 fyf*=agility;fyr*=rearGrip;
 const longF=muF*fzf*C.longGrip,longR=muR*fzr*C.longGrip;
 const roomF=longF*Math.sqrt(Math.max(0,.97-(fyf/capF)**2)),roomR=longR*Math.sqrt(Math.max(0,.97-(fyr/capR)**2));
 // All-wheel drive: the front takes its share of the drive, and more (up to
 // 60%) when the rears could not put it down.
 let driveFront=0,driveRear=drive;
 if(C.frontDrive>0&&drive!==0){driveFront=drive*C.frontDrive;driveRear=drive-driveFront;
  const over=Math.abs(driveRear)-roomR;if(over>0){const move=(1-drift)*Math.min(over,Math.abs(drive)*.6-Math.abs(driveFront));if(move>0){driveFront+=Math.sign(drive)*move;driveRear-=Math.sign(drive)*move;}}}
 let fxf=driveFront-dir*brakeFront,fxr=driveRear-dir*brakeRear;
 car.abs=car.tc=false;
 if(Math.abs(fxf)>roomF){if(fxf*dir>0||(dir===0&&driveFront))car.tc=car.throttle>.1;else car.abs=car.brake>.1;fxf=sign(fxf)*Math.max(roomF,Math.min(Math.abs(fxf),longF*.55));}
 // Allow rear wheelspin while retaining enough lateral force to arc
 // through a corner. The driver's throttle still supplies all the power.
 if(skid){
  car.rearLoss=damp(car.rearLoss,.10+.20*Math.exp(-8*car.slideTime),19,dt);
 }else if(car.rearLoss>0){
  car.rearLoss=damp(car.rearLoss,0,catchRate*1.45,dt);
  if(car.rearLoss<.001)car.rearLoss=0;
 }
 const spinning=assist&&travel>4&&(skid||drift>.025);
 if(spinning){
  // Combined slip in the plane of the rear contact patch. Wheel torque
  // accelerates the driven axle, and the tyre force opposes that torque.
  const slipX=car.spinSpeed/u,slipY=(b*car.r-car.v)/u;
  const slip=Math.hypot(slipX,slipY);
  const friction=slip>1e-6?tyreCurve(Math.atan(slip),C.rearStiffness)/slip:0;
  const wheelForce=longR*friction*slipX;
  if(fxr>0&&drift){
   // Aim for tread speed relative to the path. At high slip angles the
   // driven wheels still have to carry the sideways speed of the car.
   const targetSpeed=travel*(1.32-.12*corner);
   const over=(car.u+car.spinSpeed-targetSpeed)/travel;
   fxr*=1-drift*clamp(over*8,0,1);
  }
  // spinSpeed is tyre surface speed minus road speed (m/s). Approximate
  // the wheel and reflected engine inertia as an equivalent mass (kg).
  const inertia=85+ratio*ratio*7;
  const reserve=Math.max(0,C.limiter/wheelRpm(1,ratio,C)-car.u);
  car.spinSpeed=clamp(car.spinSpeed+(fxr-wheelForce)*dt/inertia,-car.u,Math.min(1.4*travel,reserve));
  const mix=skid?1:drift;
  fxr+=(wheelForce-fxr)*mix;
  fyr+=(capR*friction*slipY-fyr)*mix;
 }else{
  car.spinSpeed=0;
 }
 fyr*=1-car.rearLoss;
 if(!skid&&!spinning&&Math.abs(fxr)>roomR){
  if(assist||car.brake>.1){if(fxr*dir>0||(dir===0&&drive))car.tc=car.throttle>.1;else car.abs=true;fxr=sign(fxr)*Math.max(roomR,Math.min(Math.abs(fxr),longR*.5));}
  else{const over=Math.min(1,Math.abs(fxr)/longR);fxr=sign(fxr)*longR*.9;fyr*=Math.sqrt(Math.max(0,1-over*over))*.6+.12;}
 }
 // Scale each axle back inside its ellipse.
 const nf=Math.hypot(fxf/Math.max(1,longF),fyf/Math.max(1,capF)),nr=Math.hypot(fxr/Math.max(1,longR),fyr/Math.max(1,capR));
 if(nf>1){fxf/=nf;fyf/=nf;}if(nr>1){fxr/=nr;fyr/=nr;}
 car.driveForce=fxr+(driveFront?fxf:0);
 // Spin of the driven wheels: drive force past the available grip.
 const spin=assist?Math.max(0,car.spinSpeed)/u:Math.max(0,driveRear-roomR)/Math.max(1,longR);
 car.wheelSpin=damp(car.wheelSpin,spin,spin<car.wheelSpin?12:8,dt);
 // --- Resistances and gravity along the road (grade, bank) in the car frame.
 const resist=-dir*((C.crr+.085*roadAt.runoff)*fz+.5*AIR*C.cda*car.u*car.u);
 const gs=-G*roadAt.g*cosGrade,gx=G*Math.sin(roadAt.b),cp=Math.cos(car.psi),sp=Math.sin(car.psi);
 const gu=gs*cp+gx*sp,gv=-gs*sp+gx*cp;
 // --- Stability control (with the assists on): when the car rotates
 // faster than its tyres (and downforce) can turn it, or the tail slides past its grip, brake
 // the outside front wheel. That pulls the nose back in line and scrubs a
 // little speed, the way the real system catches a car at the limit.
 let yawAid=0,escDrag=0;car.esc=false;
 if(assist&&car.u>8&&!skid&&drift<.04){
  const spin=Math.max(0,Math.abs(car.r)-1.2*maxCornering(car.u,C)/car.u),tail=Math.max(0,Math.abs(alphaR)-rearPeak*.9);
  if(spin>0||tail>0){yawAid=clamp(-sign(car.r)*spin*30000+sign(alphaR)*tail*60000,-3600,3600);escDrag=Math.abs(yawAid)/(C.track/2);car.esc=true;}
 }
 // --- Equations of motion.
 const cd=Math.cos(delta),sd=Math.sin(delta);
 let fx=fxf*cd-fyf*sd+fxr+resist-escDrag,fy=fyf*cd+fxf*sd+fyr;
 // Drift momentum assist operates on tyre forces in the direction of
 // travel. Never restore speed after an impact or oppose gravity or brakes.
 if(assist&&input.driftCarry!==false&&drift>.01&&throttle>0&&brakeIn===0&&!car.reverse&&car.u>0&&travel>5){
  const tx=car.u/travel,ty=car.v/travel;
  const grip=drift*clamp((Math.abs(beta)-.04)/.2,0,1)*(1-roadAt.runoff);
  const supply=grip*Math.min(throttle,car.throttle)*clamp((C.topSpeed-travel)/8,0,1);
  const loss=clamp(-(fx*tx+fy*ty),0,.67*fz);
  // Keeping more speed also requires more lateral grip. With lock still
  // applied, bring the sideways component up toward the car's grip limit.
  const arc=side*(fy*tx-fx*ty);
  const target=m*Math.min(1.44*G,maxCornering(travel,C)*1.24);
  const turnIn=side*car.arcHold*clamp(target-arc,0,.65*fz);
  fx+=supply*(loss*tx-turnIn*ty);
  fy+=supply*(loss*ty+turnIn*tx);
 }
 const du=fx/m+car.v*car.r+gu,dv=fy/m-car.u*car.r+gv;
 let dr=(a*(fyf*cd+fxf*sd)-b*fyr+yawAid+underYaw)/C.inertia;
 // At the limit the bend assist can brake hard enough to unload the
 // rear axle. Feed back excess yaw relative to the velocity vector
 // before the tail breaks away. Never clamp lateral velocity or heading.
 if(sport&&!skid&&drift<.12&&car.u>6){
  const tail=clamp((Math.abs(rearSlip)-.052)/.038,0,1);
  if(tail){
   const path=((fy/m+gv)*Math.cos(beta)+(fx/m+gu)*Math.sin(beta))/Math.hypot(car.u,car.v);
   const excess=beta-clamp(beta,-.043,.043);
   const correction=clamp(14*(path-car.r-4*excess),-6,6);
   dr+=(correction-dr)*tail*(1-drift/.12);
  }
 }
 if(assist&&drift&&travel>3){
  // Follow tyre forces round the bend while controlling the difference
  // between the body's heading and the direction of travel.
  const path=(fy*Math.cos(beta)+fx*Math.sin(beta))/(m*travel);
  const limit=1.62+clamp((17-travel)*.14,0,.96);
  const deep=clamp((Math.abs(beta)-.63)/.47,0,1);
  const decay=1.13+.34*counter-.33*power+.40*deep;
  const transfer=side*beta<-.04;
  const aim=skid?4.9*(slideTarget-beta):clamp(3.65*(slideTarget-beta),-decay,decay);
  const wanted=clamp(path+aim,-limit,limit);
  // Limit how quickly the yaw rate can reverse as rear grip returns.
  // Leave a small share of the tyre moment for weight transfer and bumps.
  const yawRate=skid?(transfer?8:6.4):3.4+1.35*(1-car.throttle)+counter*1.8+Math.min(4,Math.abs(car.r-path)*4);
  const guided=clamp((8.6+deep*5)*(wanted-car.r)+.24*(1-deep)*dr,-yawRate,yawRate);
  dr+=(guided-dr)*Math.min(1,drift*2.1);
 }
 const oldU=car.u;
 car.u+=du*dt;
 if(spinning)car.spinSpeed-=du*dt;
 // Brakes and rolling resistance stop the car; they never push it backwards.
 if(dir!==0&&sign(car.u)!==dir&&Math.sign(oldU)===dir&&Math.abs(drive)<1){car.u=0;}
 if(dir===0&&Math.abs(drive)<1){const hold=car.brake>.2||Math.abs(gu)<.6;if(hold){car.u=0;}}
 if(car.reverse)car.u=Math.max(-9,Math.min(car.u,.5));
 car.v+=dv*dt;car.r+=dr*dt;
 // Yaw acceleration for the steering's look-ahead, smoothed over a few
 // hundredths of a second: it answers the wheel within the same step, so
 // unsmoothed it would chatter the wheel from step to step.
 car.yawAcc=damp(car.yawAcc,dr,STEER.smooth,dt);
 // Low speed: blend into rolling without slip (the tyre equations are stiff there).
 // In a deep slide forward speed alone can be walking pace at 100 km/h.
 const kin=car.u<0?0:clamp(((drift?travel:car.u)-1.2)/3.5,0,1);
 if(kin<1){const rk=car.u*Math.tan(delta)/L,vk=rk*b;car.r=rk+(car.r-rk)*kin;car.v=vk+(car.v-vk)*kin;}
 // --- Advance in the road frame.
 const k=roadAt.k,denominator=Math.max(.2,1-k*car.x);
 const ds=(car.u*cp-car.v*sp)/denominator,dx=car.u*sp+car.v*cp;
 car.s+=ds*dt;car.x+=dx*dt;car.psi+=(car.r-k*ds)*dt;
 car.psi=Math.atan2(Math.sin(car.psi),Math.cos(car.psi));
 // --- Outputs for the camera, body motion, sound and the traffic.
 car.ax=damp(car.ax,(car.u-oldU)/dt-car.v*car.r-gu,12,dt);car.ay=damp(car.ay,dv+car.u*car.r-gv,12,dt);
 car.slipFront=alphaF;car.slipRear=alphaR;
 const slide=Math.max(0,Math.abs(alphaR)-PEAK_SLIP*.8)*3+Math.max(0,Math.abs(alphaF)-PEAK_SLIP)*2.2+(car.abs?.25:0)+car.wheelSpin*1.4+drift*.4;
 car.tyreSlide=damp(car.tyreSlide,speed>3?Math.min(1,slide):0,10,dt);
 // Body on its springs: pitch under braking and power, roll in corners.
 const pitchTarget=clamp(-car.ax*.0042,-.06,.05),rollTarget=clamp(car.ay*.0046,-.07,.07);
 car.pitchRate+=((pitchTarget-car.pitch)*95-car.pitchRate*11)*dt;car.pitch+=car.pitchRate*dt;
 car.rollRate+=((rollTarget-car.roll)*80-car.rollRate*10)*dt;car.roll+=car.rollRate*dt;
 car.speed=car.u;car.heading=car.psi;
 return car;
}

// Impulse at a point of the car (forward px, right py from the centre) in
// the car frame (jx forward, jy right).
export function applyImpulse(car,px,py,jx,jy){
 const C=car.spec||CAR;car.u+=jx/C.mass;car.v+=jy/C.mass;car.r+=(px*jy-py*jx)/C.inertia;
}
// Contact with a fixed surface (barrier) or a moving body of the given mass.
// n is the contact normal in the car frame pointing into the car, point the
// contact point in the car frame and velocity the other body's velocity
// (car frame). Returns the closing speed.
export function resolveContact(car,point,n,otherVelocity={x:0,y:0},otherMass=Infinity,restitution=.22,friction=.38){
 const [px,py]=point,vx=car.u-car.r*py-otherVelocity.x,vy=car.v+car.r*px-otherVelocity.y,vn=vx*n[0]+vy*n[1];
 if(vn>=0)return 0;
 const C=car.spec||CAR,inv=1/C.mass+(otherMass===Infinity?0:1/otherMass),cn=px*n[1]-py*n[0],kn=inv+cn*cn/C.inertia;
 const jn=-(1+restitution)*vn/kn;
 const t=[-n[1],n[0]],vt=vx*t[0]+vy*t[1],ct=px*t[1]-py*t[0],kt=inv+ct*ct/C.inertia;
 const jt=clamp(-vt/kt,-friction*jn,friction*jn);
 applyImpulse(car,px,py,jn*n[0]+jt*t[0],jn*n[1]+jt*t[1]);
 return -vn;
}
// The car's corners in its own frame.
const cornersOf=C=>[[C.length/2,-C.width/2],[C.length/2,C.width/2],[-C.length/2,-C.width/2],[-C.length/2,C.width/2]];
const CORNERS=new Map();
const corners=C=>{let c=CORNERS.get(C);if(!c){c=cornersOf(C);CORNERS.set(C,c);}return c;};
// Keep the car between the barrier faces left/right (lateral offsets).
export function resolveBarriers(car,left,right,contacts=[]){
 const cp=Math.cos(car.psi),sp=Math.sin(car.psi);
 for(let side=-1;side<=1;side+=2){
  const limit=side>0?right:left;let depth=0,point=null;
  for(const [px,py] of corners(car.spec||CAR)){const xc=car.x+px*sp+py*cp,d=side>0?xc-limit:limit-xc;if(d>depth){depth=d;point=[px,py];}}
  if(!point)continue;
  car.x-=side*depth;
  // The barrier pushes towards the road centre: road (0,-side) in the car frame.
  const n=[-side*sp,-side*cp];
  // Nose into the wall, the corner strikes it and the car glances off along
  // it. Pointing away from it (turning off the wall, the tail brushing it),
  // the wall only stops the car sliding into it: a kick at the tail would
  // swing the nose back into the wall at every touch and pin the car to it,
  // however hard it was steered away.
  const away=car.psi*side<0&&Math.abs(car.psi)<.5;
  const impact=resolveContact(car,away?[0,point[1]]:point,n,{x:0,y:0},Infinity,away?0:.18,.42);
  contacts.push({id:side>0?'right-barrier':'left-barrier',impact,forward:point[0],right:point[1]});
 }
 return contacts;
}

// Oriented boxes in a local road plane: {x (right), z (forward), heading
// (clockwise from forward), length, width}. Returns the deepest corner of
// either box inside the other, with the normal pushing a out of b.
export function boxContact(a,b){
 const axes=[],boxes=[a,b];
 for(const o of boxes){const c=Math.cos(o.heading),s=Math.sin(o.heading);o._f=[s,c];o._r=[c,-s];axes.push(o._f,o._r);}
 const d=[a.x-b.x,a.z-b.z];let depth=Infinity,normal=null;
 for(const ax of axes){
  const ra=Math.abs(a._f[0]*ax[0]+a._f[1]*ax[1])*a.length/2+Math.abs(a._r[0]*ax[0]+a._r[1]*ax[1])*a.width/2;
  const rb=Math.abs(b._f[0]*ax[0]+b._f[1]*ax[1])*b.length/2+Math.abs(b._r[0]*ax[0]+b._r[1]*ax[1])*b.width/2;
  const sep=d[0]*ax[0]+d[1]*ax[1],pen=ra+rb-Math.abs(sep);
  if(pen<=0)return null;if(pen<depth){depth=pen;const sg=sep<0?-1:1;normal=[ax[0]*sg,ax[1]*sg];}
 }
 // Contact point: the corner of one box reaching furthest into the other.
 let point=[(a.x+b.x)/2,(a.z+b.z)/2],best=-Infinity;
 const corners=(o)=>[[1,1],[1,-1],[-1,1],[-1,-1]].map(([i,j])=>[o.x+o._f[0]*o.length/2*i+o._r[0]*o.width/2*j,o.z+o._f[1]*o.length/2*i+o._r[1]*o.width/2*j]);
 for(const p of corners(a)){const v=-(p[0]-b.x)*normal[0]-(p[1]-b.z)*normal[1];if(v>best){best=v;point=p;}}
 for(const p of corners(b)){const v=(p[0]-a.x)*normal[0]+(p[1]-a.z)*normal[1];if(v>best){best=v;point=p;}}
 return {depth,normal,point};
}
// Collide the car (at lateral x, s) with another body given in the same
// local plane; other: {x, z (forward offset), heading, length, width, speed
// (along the road), lateral (sideways speed), mass}. Moves the car out and
// returns the closing speed and the impulse for the other body.
export function collideCar(car,other){
 const C=car.spec||CAR,self={x:car.x,z:0,heading:car.psi,length:C.length,width:C.width};
 const hit=boxContact(self,other);if(!hit)return null;
 // Separate: the car takes the full correction against heavy bodies.
 const share=other.mass===Infinity?1:other.mass/(other.mass+C.mass);
 car.x+=hit.normal[0]*hit.depth*share;car.s+=hit.normal[1]*hit.depth*share;
 // Into the car frame (forward = road z rotated by psi).
 const cp=Math.cos(car.psi),sp=Math.sin(car.psi);
 const toCar=(x,z)=>[z*cp+x*sp,-z*sp+x*cp];
 const n=toCar(hit.normal[0],hit.normal[1]),p=toCar(hit.point[0]-car.x,hit.point[1]);
 const ov=toCar(other.lateral||0,other.speed||0);
 const before=car.u;
 const impact=resolveContact(car,p,n,{x:ov[0],y:ov[1]},other.mass,.15,.3);
 return {impact,impulse:(car.u-before)*C.mass,normal:hit.normal,forward:p[0],right:p[1]};
}
