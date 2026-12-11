// BMW M4 Competition (G82, widebody) driving model: a single-track (bicycle)
// car with combined-slip tyres, load transfer, downforce from the widebody's
// wing, the S58 torque curve, a turbo that takes a moment to build boost and
// an 8-speed automatic. It is integrated in the road's own frame:
// s along the loop, x to the right of the carriageway centreline and psi, the
// heading relative to the road, so a curving, climbing, banked road needs no
// world coordinates here.
//
// Car frame: u forward, v to the right, yaw rate r clockwise seen from above
// (turning right), steering delta positive to the right.

// Factory figures for the rear-drive M4 Competition: 375 kW (510 PS) at
// 6,250 rpm, 650 Nm from 2,750 to 5,500 rpm, 1,725 kg, 0-100 km/h in 3.9 s
// and 290 km/h with the M Driver's Package. The widebody kit's wider tyres
// (285 front, 305 rear) grip a little more than the stock 275/285s, and its
// swan-neck wing adds some downforce and drag.
export const CAR=Object.freeze({
 mass:1725,inertia:3300,wheelbase:2.857,cgToFront:1.4,cgToRear:1.457,cgHeight:.5,track:1.6,
 length:4.79,width:1.95,wheelRadius:.345,
 mu:1.13,           // peak tyre grip on dry asphalt (wide performance tyres)
 cda:.8,crr:.012,   // drag area (m^2) and rolling resistance
 cla:.32,aeroFront:.4, // downforce area (m^2) and the share on the front axle
 maxSteer:.56,      // road-wheel angle at full lock
 rackRate:1.6,      // fastest the road wheels turn (rad/s): a quick pair of hands
 gears:[5,3.2,2.143,1.72,1.314,1,.822,.64],reverse:3.456,finalDrive:3.154,efficiency:.9,
 idle:850,redline:7200,limiter:7350,
 brakeForce:24000,brakeBias:.64,
 topSpeed:80.6      // 290 km/h governor (M Driver's Package)
});
const G=9.81,AIR=1.2;
// Normalised magic-formula lateral curve: peak near 6.3 degrees of slip,
// sliding grip about 83% of the peak. The wider rear tyres are stiffer.
const TYRE={B:12.7,C:1.65,E:0,rear:1.14,long:1.1};
export const tyreCurve=(alpha,stiffness=1)=>{const x=TYRE.B*stiffness*alpha;return Math.sin(TYRE.C*Math.atan(x-TYRE.E*(x-Math.atan(x))));};
export const PEAK_SLIP=(()=>{let best=0,a=0;for(let i=1;i<400;i++){const t=tyreCurve(i/1000);if(t>best){best=t;a=i/1000;}}return a;})();
const REAR_PEAK=PEAK_SLIP/TYRE.rear;
// The driver's hands. Keys turn the wheel toward full lock at a rate (share
// of full lock per second) that eases from on to onFast as the speed builds,
// so a tap is a small correction and a held key a full turn, and back to the
// centre at off; a gamepad or wheel is followed at analog (1/s). letGo is
// how long a key must be up before the wheel counts as let go (s). Assisted
// steering: the share of each axle's peak grip full lock uses, the tail slip
// (share of the rear peak) where the wheel starts to catch a slide and how
// hard, the yaw-rate loop's gain (share of full lock per share of the most
// yaw rate the grip gives), how far ahead it looks (s of yaw acceleration)
// and how quickly that yaw acceleration is followed (1/s); hands off, how
// quickly the car turns back to the heading it should hold along the road
// (1/s), how long after the last key (s) and how close to the rate asked for
// (share) it must be before it does, and how quickly that is let go while
// the hands are busy (1/s).
export const STEER=Object.freeze({on:14,onFast:8,off:30,analog:30,letGo:.12,front:.99,rear:.97,catchAt:.8,follow:1.2,gain:3.5,lead:.04,smooth:18,hold:1.5,after:.5,settled:.06,drain:4});
// Steady cornering on a flat road at lateral acceleration ay (m/s2) and
// speed u: each axle's share of its grip (y, 1 at the peak) and the steering
// angle it takes, L*ay/u^2 for the geometry plus the front slip angle minus
// the rear one (tyre curves inverted on their rising side).
function axleUse(ay,u){
 const w=CAR.mass*G,L=CAR.wheelbase,aero=.5*AIR*CAR.cla*u*u,lat=CAR.mass*ay*CAR.cgHeight/CAR.track/(w+aero);
 const fzf=w*CAR.cgToRear/L+aero*CAR.aeroFront,fzr=w*CAR.cgToFront/L+aero*(1-CAR.aeroFront);
 const muF=CAR.mu*(1-.2*lat*lat*1.15),muR=CAR.mu*1.1*(1-.2*lat*lat*.85);
 return [CAR.mass*ay*CAR.cgToRear/L/(muF*fzf),CAR.mass*ay*CAR.cgToFront/L/(muR*fzr)];
}
const slipFor=(y,stiffness=1)=>Math.tan(Math.asin(Math.min(1,y))/TYRE.C)/(TYRE.B*stiffness);
export function steadySteer(ay,u){
 if(ay<=0)return 0;u=Math.max(u,.5);const [yf,yr]=axleUse(ay,u);
 return CAR.wheelbase*ay/(u*u)+slipFor(yf)-slipFor(yr,TYRE.rear);
}
// The car's steady attitude (sideslip at the centre of mass, rad) cornering
// at lateral acceleration ay on a flat road: the rear axle runs at its slip
// angle and the centre of mass, b ahead of it, a little inside its path.
function attitude(ay,u){
 if(!ay)return 0;u=Math.max(u,.5);const m=Math.abs(ay),[,yr]=axleUse(m,u);
 return Math.sign(ay)*(CAR.cgToRear*m/(u*u)-slipFor(yr,TYRE.rear));
}
// The most lateral g the car holds steadily at speed u, with the front just
// under its peak and the rear a little further from its own (a stable,
// mildly understeering balance), tabulated every 1 m/s.
const CORNERING=(()=>{const t=new Float32Array(101);
 for(let i=0;i<t.length;i++){let lo=0,hi=25;for(let k=0;k<40;k++){const mid=(lo+hi)/2,[yf,yr]=axleUse(mid,i);if(yf<=STEER.front&&yr<=STEER.rear)lo=mid;else hi=mid;}t[i]=lo;}
 return t;})();
export function maxCornering(u){const x=clamp(Math.abs(u),0,99.999),i=Math.floor(x),f=x-i;return CORNERING[i]+(CORNERING[i+1]-CORNERING[i])*f;}
// S58: 650 Nm from 2750 to 5500 rpm, 375 kW at 6250 rpm.
const TORQUE=[[0,180],[800,230],[1500,370],[2000,510],[2750,650],[5500,650],[6250,573],[7000,505],[7400,470]];
export function engineTorque(rpm){
 if(rpm<=TORQUE[0][0])return TORQUE[0][1];
 for(let i=1;i<TORQUE.length;i++)if(rpm<=TORQUE[i][0]){const [r0,t0]=TORQUE[i-1],[r1,t1]=TORQUE[i];return t0+(t1-t0)*(rpm-r0)/(r1-r0);}
 return TORQUE[TORQUE.length-1][1];
}
// Closed-throttle engine braking (negative torque) at the crank.
const engineDrag=rpm=>-(28+rpm*.0105);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const damp=(a,b,k,dt)=>a+(b-a)*(1-Math.exp(-k*dt));
const sign=v=>v<0?-1:1;

export function createCar(s=0,x=0){
 return {s,x,psi:0,u:0,v:0,r:0,steer:0,hand:0,released:0,yawAcc:0,attitude:0,hold:0,gear:1,rpm:CAR.idle,boost:0,shift:0,shiftTo:1,reverse:false,reverseHold:0,
  ax:0,ay:0,pitch:0,roll:0,pitchRate:0,rollRate:0,wheelSpin:0,slipFront:0,slipRear:0,tyreSlide:0,frontLoad:.5,
  speed:0,heading:0,throttle:0,brake:0,driveForce:0,abs:false,tc:false,esc:false,airborne:0};
}
// What the car's speed would be at a given rpm in a gear.
const wheelRpm=(u,ratio)=>Math.abs(u)/CAR.wheelRadius*ratio*CAR.finalDrive*60/(2*Math.PI);

function gearbox(car,throttle,brake,dt){
 if(car.reverse){car.gear='R';return;}
 if(car.shift>0){car.shift-=dt;if(car.shift<=0)car.gear=car.shiftTo;return;}
 const g=car.gear,rpm=wheelRpm(car.u,CAR.gears[g-1]);
 // Sport-mode shift points: hold gears to the redline when flat out, short
 // shift when cruising, kick down when the throttle goes in.
 const up=throttle>.85?7050:2300+throttle*4200,down=brake>.3?2900+brake*900:1250+throttle*2600;
 let next=g;
 if(rpm>up&&g<8)next=g+1;
 else if(g>1&&wheelRpm(car.u,CAR.gears[g-2])<Math.min(up-450,down>rpm?6600:down)&&rpm<down)next=g-1;
 if(next!==g){car.shiftTo=next;car.shift=next>g?.12:.16;}
}

// road(s,out) fills out.k (curvature, right positive), out.g (grade), out.b
// (bank, right edge lower positive) and out.vc (vertical curvature, sag positive).
const roadAt={k:0,g:0,b:0,vc:0};
export function stepCar(car,input,dt,road){
 dt=clamp(dt,0,.05);if(dt<=0)return car;
 const throttleIn=clamp(input.throttle||0,0,1),brakeIn=clamp(input.brake||0,0,1),steerIn=clamp(input.steer||0,-1,1),assist=input.assists!=='off';
 road(car.s,roadAt);
 const m=CAR.mass,a=CAR.cgToFront,b=CAR.cgToRear,L=CAR.wheelbase,speed=Math.abs(car.u);
 // --- Reverse: hold brake (or Q) at a standstill to select it; throttle selects drive.
 if(!car.reverse&&speed<.6&&(brakeIn>.5||input.reverse)&&!throttleIn){car.reverseHold+=dt;if(car.reverseHold>.35||input.reverse){car.reverse=true;car.gear='R';}}else if(!car.reverse)car.reverseHold=0;
 if(car.reverse&&speed<.6&&throttleIn>.1&&!input.reverse){car.reverse=false;car.reverseHold=0;car.gear=1;}
 // In reverse the pedals swap roles: brake (S) drives backwards, throttle stops.
 const throttle=car.reverse?(input.reverse?1:brakeIn):throttleIn,brake=car.reverse?throttleIn:brakeIn;
 car.throttle=damp(car.throttle,throttle,14,dt);car.brake=damp(car.brake,brake,18,dt);
 // --- Steering. The keys turn a steering wheel (hand, -1 to 1): toward a
 // held key progressively, so a tap is a small correction and a held key a
 // full turn, and straight back to the centre (and through it, for the other
 // key) when it is let go. A gamepad or wheel sets it directly.
 if(input.analog)car.hand=damp(car.hand,steerIn,STEER.analog,dt);
 else{const back=steerIn===0||steerIn*car.hand<0,rate=back?STEER.off:STEER.on+(STEER.onFast-STEER.on)*clamp((speed-10)/35,0,1);car.hand+=clamp(steerIn-car.hand,-rate*dt,rate*dt);}
 car.released=steerIn===0?car.released+dt:0;
 const frontTravel=speed>1?clamp(Math.atan2(car.v+a*car.r,speed),-.6,.6):0,rearSlip=speed>1?clamp(Math.atan2(car.v-b*car.r,speed),-.6,.6):0,hand=car.hand;
 let target;
 if(assist){
  // With the assists on, the wheel asks for a rate of turn: the road's own,
  // so with the wheel straight the car keeps its line along the road, round
  // a bend too (turning its nose in by the attitude the bend's lateral g
  // takes as it comes), plus the hand's share of the most the grip gives at
  // this speed, so full lock holds the car on the edge of its grip, the
  // front tyres just under their peak, at any speed. The lock is the steady
  // angle for that rate (see steadySteer) plus a share of the difference
  // between the rate asked for and the car's own: the car turns in at once,
  // stops turning the moment the wheel comes back and does not swing back
  // past it. It never goes past the full-grip lock; a tail past most of its
  // grip is caught with opposite lock.
  const grip=maxCornering(speed),cap=grip/Math.max(speed,1),lock=Math.min(CAR.maxSteer,steadySteer(grip,speed));
  const fade=clamp((car.u-4)/6,0,1),along=(car.u*Math.cos(car.psi)-car.v*Math.sin(car.psi))/Math.max(.2,1-roadAt.k*car.x);
  const settle=attitude(fade*roadAt.k*along*speed,speed),turnIn=clamp((car.attitude-settle)/dt,-.05,.05);car.attitude-=turnIn*dt;
  const base=hand+fade*(roadAt.k*along+turnIn)/cap,share=clamp(base+fade*car.hold*STEER.hold/cap,-1,1);
  const command=Math.sign(share)*Math.min(CAR.maxSteer,steadySteer(Math.abs(share)*grip,speed));
  const correct=fade*STEER.gain*(share-(car.r+car.yawAcc*STEER.lead)/cap)*lock;
  // Hands off, the car holds its heading along the road: the heading it
  // falls short of while the steady angle misses a little (the drive at the
  // rear, a bend coming in) is made up slowly. It counts only once the car
  // has settled from the driver's last turn, so it never pulls the car back
  // from where they pointed it.
  const miss=base-car.r/cap;
  if(fade>=1&&Math.abs(hand)<.02&&(input.analog||car.released>STEER.after)&&Math.abs(miss)<STEER.settled)car.hold=clamp(car.hold+miss*cap*dt,-.02,.02);
  else car.hold-=car.hold*Math.min(1,STEER.drain*dt);
  const catchSlide=car.u>1?Math.max(0,Math.abs(rearSlip)-REAR_PEAK*STEER.catchAt)*Math.sign(rearSlip)*STEER.follow*Math.min(1,car.u/6):0;
  target=clamp(command+correct,-lock,lock)+catchSlide;
 }else{
  // Without them the wheel is the wheel, and hands off (no key for a
  // moment, not the gap between taps) the caster lines the front wheels up
  // with the way they are travelling.
  const free=clamp((car.released-STEER.letGo)/.2,0,1)*(1-Math.abs(hand));
  target=hand*CAR.maxSteer+free*frontTravel*.85;
 }
 car.steer+=clamp(clamp(target,-CAR.maxSteer,CAR.maxSteer)-car.steer,-CAR.rackRate*dt,CAR.rackRate*dt);
 const delta=car.steer;
 // --- Loads: weight, crest/sag, longitudinal transfer from last step.
 const cosGrade=1/Math.sqrt(1+roadAt.g*roadAt.g),vertical=Math.max(.15*G,G*cosGrade+clamp(car.u*car.u*roadAt.vc,-.85*G,1.2*G));
 const fz=m*vertical,transfer=clamp(m*car.ax*CAR.cgHeight/L,-.42*fz,.42*fz),aero=.5*AIR*CAR.cla*car.u*car.u;
 let fzf=fz*b/L-transfer+aero*CAR.aeroFront,fzr=fz*a/L+transfer+aero*(1-CAR.aeroFront);fzf=Math.max(fzf,.05*fz);fzr=Math.max(fzr,.05*fz);
 car.frontLoad=fzf/(fzf+fzr);
 // Lateral load transfer costs grip (tyre load sensitivity); the front takes
 // the larger share. The wider rear tyres hold on a little longer than the
 // fronts: a stable, mildly understeering balance at the limit, like the real
 // car, so a fast sweeper does not snap the tail round.
 const latShare=Math.abs(m*car.ay*CAR.cgHeight/CAR.track)/(fz+aero);
 const muF=CAR.mu*(1-.2*latShare*latShare*1.15),muR=CAR.mu*1.1*(1-.2*latShare*latShare*.85);
 // --- Engine and gearbox.
 gearbox(car,throttle,brake,dt);
 const ratio=car.reverse?CAR.reverse:CAR.gears[(car.shift>0?Math.min(car.gear,car.shiftTo):car.gear)-1];
 const wheel=wheelRpm(car.u,ratio);
 // Torque converter: the engine can run above the wheels at a launch.
 const stall=car.reverse?1800:1800+car.throttle*1900,coupled=Math.max(wheel,CAR.idle);
 const rpmTarget=car.shift>0?car.rpm:(wheel<stall&&car.throttle>.05?Math.max(coupled,stall*Math.min(1,car.throttle*1.4)):coupled);
 car.rpm=damp(car.rpm,Math.min(CAR.limiter,rpmTarget),car.shift>0?6:22,dt);
 // Turbo boost builds with throttle and revs over a fraction of a second.
 const boostTarget=car.throttle*clamp((car.rpm-1200)/1700,0,1);car.boost=damp(car.boost,boostTarget,boostTarget>car.boost?3.2:7,dt);
 let torque=car.throttle>.02?engineTorque(car.rpm)*car.throttle*(.48+.52*car.boost):engineDrag(car.rpm)*(1-car.brake*.6);
 if(car.rpm>=CAR.limiter-20||car.shift>0||(!car.reverse&&car.u>CAR.topSpeed))torque=Math.min(torque,0);
 // Torque multiplication while the converter slips at a launch.
 const slipFactor=wheel<stall?1+.9*clamp(1-wheel/stall,0,1):1;
 let drive=torque*ratio*CAR.finalDrive*CAR.efficiency*slipFactor/CAR.wheelRadius*(car.reverse?-1:1);
 if(speed<.3&&car.throttle<.05)drive=0;
 // --- Brakes (the parking brake locks the rears).
 const dir=Math.abs(car.u)>.05?sign(car.u):0;
 let brakeF=car.brake*CAR.brakeForce,brakeFront=brakeF*CAR.brakeBias,brakeRear=brakeF*(1-CAR.brakeBias);
 if(input.handbrake)brakeRear+=9000;
 // --- Slip angles and pure lateral forces.
 const u=Math.max(speed,.5);
 const alphaF=Math.atan2(car.v+a*car.r,u)-delta*(car.u<0?-1:1),alphaR=Math.atan2(car.v-b*car.r,u);
 let fyf=-tyreCurve(alphaF)*muF*fzf,fyr=-tyreCurve(alphaR,TYRE.rear)*muR*fzr;
 // --- Combined slip: each axle's friction ellipse (tyres grip a little more
 // in line than sideways). ABS and traction control leave room for the
 // cornering force the car is already using; without them a locked or
 // spinning wheel gives up its side grip.
 const capF=muF*fzf,capR=muR*fzr,longF=capF*TYRE.long,longR=capR*TYRE.long;
 let fxf=-dir*brakeFront,fxr=drive-dir*brakeRear;
 car.abs=car.tc=false;
 const roomF=longF*Math.sqrt(Math.max(0,.97-(fyf/capF)**2)),roomR=longR*Math.sqrt(Math.max(0,.97-(fyr/capR)**2));
 if(Math.abs(fxf)>roomF){car.abs=car.brake>.1;fxf=sign(fxf)*Math.max(roomF,Math.min(Math.abs(fxf),longF*.55));}
 const handLock=input.handbrake&&speed>2;
 if(handLock){fxr=-dir*longR*.8;fyr*=.35;}
 else if(Math.abs(fxr)>roomR){
  if(assist||car.brake>.1){if(fxr*dir>0)car.tc=car.throttle>.1;else car.abs=true;fxr=sign(fxr)*Math.max(roomR,Math.min(Math.abs(fxr),longR*.5));}
  else{const over=Math.min(1,Math.abs(fxr)/longR);fxr=sign(fxr)*longR*.9;fyr*=Math.sqrt(Math.max(0,1-over*over))*.6+.12;}
 }
 // Scale each axle back inside its ellipse.
 const nf=Math.hypot(fxf/Math.max(1,longF),fyf/Math.max(1,capF)),nr=Math.hypot(fxr/Math.max(1,longR),fyr/Math.max(1,capR));
 if(nf>1){fxf/=nf;fyf/=nf;}if(nr>1){fxr/=nr;fyr/=nr;}
 car.driveForce=fxr;
 // Spin of the driven wheels: drive force past the available grip.
 const spin=!assist&&drive>0?Math.max(0,drive-roomR)/Math.max(1,longR):0;
 car.wheelSpin=damp(car.wheelSpin,spin,8,dt);
 // --- Resistances and gravity along the road (grade, bank) in the car frame.
 const resist=-dir*(CAR.crr*fz+.5*AIR*CAR.cda*car.u*car.u);
 const gs=-G*roadAt.g*cosGrade,gx=G*Math.sin(roadAt.b),cp=Math.cos(car.psi),sp=Math.sin(car.psi);
 const gu=gs*cp+gx*sp,gv=-gs*sp+gx*cp;
 // --- Stability control (DSC, with the assists on): when the car rotates
 // faster than its tyres can turn it, or the tail slides past its grip, brake
 // the outside front wheel. That pulls the nose back in line and scrubs a
 // little speed, the way the real system catches a car at the limit.
 let yawAid=0,escDrag=0;car.esc=false;
 if(assist&&car.u>8&&!handLock){
  const spin=Math.max(0,Math.abs(car.r)-1.2*CAR.mu*G/car.u),tail=Math.max(0,Math.abs(alphaR)-REAR_PEAK*.9);
  if(spin>0||tail>0){yawAid=clamp(-sign(car.r)*spin*30000+sign(alphaR)*tail*60000,-3600,3600);escDrag=Math.abs(yawAid)/(CAR.track/2);car.esc=true;}
 }
 // --- Equations of motion.
 const cd=Math.cos(delta),sd=Math.sin(delta);
 const fx=fxf*cd-fyf*sd+fxr+resist-escDrag,fy=fyf*cd+fxf*sd+fyr;
 const du=fx/m+car.v*car.r+gu,dv=fy/m-car.u*car.r+gv,dr=(a*(fyf*cd+fxf*sd)-b*fyr+yawAid)/CAR.inertia;
 const oldU=car.u;
 car.u+=du*dt;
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
 const kin=car.u<0?0:clamp((car.u-1.2)/3.5,0,1);
 if(kin<1){const rk=car.u*Math.tan(delta)/L,vk=rk*b;car.r=rk+(car.r-rk)*kin;car.v=vk+(car.v-vk)*kin;}
 // --- Advance in the road frame.
 const k=roadAt.k,denominator=Math.max(.2,1-k*car.x);
 const ds=(car.u*cp-car.v*sp)/denominator,dx=car.u*sp+car.v*cp;
 car.s+=ds*dt;car.x+=dx*dt;car.psi+=(car.r-k*ds)*dt;
 car.psi=Math.atan2(Math.sin(car.psi),Math.cos(car.psi));
 // --- Outputs for the camera, body motion, sound and the traffic.
 car.ax=damp(car.ax,(car.u-oldU)/dt-car.v*car.r-gu,12,dt);car.ay=damp(car.ay,dv+car.u*car.r-gv,12,dt);
 car.slipFront=alphaF;car.slipRear=alphaR;
 const slide=Math.max(0,Math.abs(alphaR)-PEAK_SLIP*.8)*3+Math.max(0,Math.abs(alphaF)-PEAK_SLIP)*2.2+(car.abs?.25:0)+car.wheelSpin*1.4+(handLock?.6:0);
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
 car.u+=jx/CAR.mass;car.v+=jy/CAR.mass;car.r+=(px*jy-py*jx)/CAR.inertia;
}
// Contact with a fixed surface (barrier) or a moving body of the given mass.
// n is the contact normal in the car frame pointing into the car, point the
// contact point in the car frame and velocity the other body's velocity
// (car frame). Returns the closing speed.
export function resolveContact(car,point,n,otherVelocity={x:0,y:0},otherMass=Infinity,restitution=.22,friction=.38){
 const [px,py]=point,vx=car.u-car.r*py-otherVelocity.x,vy=car.v+car.r*px-otherVelocity.y,vn=vx*n[0]+vy*n[1];
 if(vn>=0)return 0;
 const inv=1/CAR.mass+(otherMass===Infinity?0:1/otherMass),cn=px*n[1]-py*n[0],kn=inv+cn*cn/CAR.inertia;
 const jn=-(1+restitution)*vn/kn;
 const t=[-n[1],n[0]],vt=vx*t[0]+vy*t[1],ct=px*t[1]-py*t[0],kt=inv+ct*ct/CAR.inertia;
 const jt=clamp(-vt/kt,-friction*jn,friction*jn);
 applyImpulse(car,px,py,jn*n[0]+jt*t[0],jn*n[1]+jt*t[1]);
 return -vn;
}
// The car's corners in its own frame.
const CORNERS=[[CAR.length/2,-CAR.width/2],[CAR.length/2,CAR.width/2],[-CAR.length/2,-CAR.width/2],[-CAR.length/2,CAR.width/2]];
// Keep the car between the barrier faces left/right (lateral offsets).
export function resolveBarriers(car,left,right){
 const cp=Math.cos(car.psi),sp=Math.sin(car.psi),contacts=[];
 for(const side of [-1,1]){
  const limit=side>0?right:left;let depth=0,point=null;
  for(const [px,py] of CORNERS){const xc=car.x+px*sp+py*cp,d=side>0?xc-limit:limit-xc;if(d>depth){depth=d;point=[px,py];}}
  if(!point)continue;
  car.x-=side*depth;
  // The barrier pushes towards the road centre: road (0,-side) in the car frame.
  const n=[-side*sp,-side*cp];
  const impact=resolveContact(car,point,n,{x:0,y:0},Infinity,.18,.42);
  contacts.push({id:side>0?'right-barrier':'left-barrier',impact});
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
 const self={x:car.x,z:0,heading:car.psi,length:CAR.length,width:CAR.width};
 const hit=boxContact(self,other);if(!hit)return null;
 // Separate: the car takes the full correction against heavy bodies.
 const share=other.mass===Infinity?1:other.mass/(other.mass+CAR.mass);
 car.x+=hit.normal[0]*hit.depth*share;car.s+=hit.normal[1]*hit.depth*share;
 // Into the car frame (forward = road z rotated by psi).
 const cp=Math.cos(car.psi),sp=Math.sin(car.psi);
 const toCar=(x,z)=>[z*cp+x*sp,-z*sp+x*cp];
 const n=toCar(hit.normal[0],hit.normal[1]),p=toCar(hit.point[0]-car.x,hit.point[1]);
 const ov=toCar(other.lateral||0,other.speed||0);
 const before=car.u;
 const impact=resolveContact(car,p,n,{x:ov[0],y:ov[1]},other.mass,.15,.3);
 return {impact,impulse:(car.u-before)*CAR.mass,normal:hit.normal};
}
