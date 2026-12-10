// BMW M4 driving model: a single-track (bicycle) car with combined-slip tyres,
// load transfer, the S58 torque curve, a turbo that takes a moment to build
// boost and an 8-speed automatic. It is integrated in the road's own frame:
// s along the loop, x to the right of the carriageway centreline and psi, the
// heading relative to the road, so a curving, climbing, banked road needs no
// world coordinates here.
//
// Car frame: u forward, v to the right, yaw rate r clockwise seen from above
// (turning right), steering delta positive to the right.

export const CAR=Object.freeze({
 mass:1725,inertia:3300,wheelbase:2.857,cgToFront:1.4,cgToRear:1.457,cgHeight:.5,track:1.6,
 length:4.79,width:1.95,wheelRadius:.345,
 mu:1.08,           // peak tyre grip on dry asphalt (performance tyres)
 cda:.76,crr:.012,  // drag area (m^2) and rolling resistance
 maxSteer:.56,      // road-wheel angle at full lock
 gears:[5,3.2,2.143,1.72,1.314,1,.822,.64],reverse:3.456,finalDrive:3.154,efficiency:.9,
 idle:850,redline:7200,limiter:7350,
 brakeForce:24000,brakeBias:.64,
 topSpeed:83.4      // 300 km/h governor
});
const G=9.81,AIR=1.2;
// Normalised magic-formula lateral curve: peak near 6.3 degrees of slip,
// sliding grip about 83% of the peak. The wider rear tyres are stiffer.
const TYRE={B:12.7,C:1.65,E:0,rear:1.14,long:1.15};
export const tyreCurve=(alpha,stiffness=1)=>{const x=TYRE.B*stiffness*alpha;return Math.sin(TYRE.C*Math.atan(x-TYRE.E*(x-Math.atan(x))));};
export const PEAK_SLIP=(()=>{let best=0,a=0;for(let i=1;i<400;i++){const t=tyreCurve(i/1000);if(t>best){best=t;a=i/1000;}}return a;})();
const REAR_PEAK=PEAK_SLIP/TYRE.rear;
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
 return {s,x,psi:0,u:0,v:0,r:0,steer:0,gear:1,rpm:CAR.idle,boost:0,shift:0,shiftTo:1,reverse:false,reverseHold:0,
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
 // --- Steering: speed-sensitive lock so full keyboard lock lands near the
 // tyres' peak; let go and the caster brings the wheels back in line with
 // where the front is travelling (natural counter-steer in a slide).
 const limitAngle=Math.min(CAR.maxSteer,L*CAR.mu*G/Math.max(speed*speed,1)+PEAK_SLIP*1.1);
 const frontTravel=speed>2?clamp(Math.atan2(car.v+a*car.r,speed),-.35,.35):0;
 const target=steerIn?steerIn*(assist?limitAngle:CAR.maxSteer):frontTravel*.85;
 const lockTime=.24+.24*Math.min(1,speed/30);
 const rate=steerIn?Math.max(limitAngle/lockTime,.3)+(Math.sign(steerIn)!==Math.sign(car.steer)?limitAngle/.4:0):Math.max(limitAngle/.15,.45);
 car.steer+=clamp(target-car.steer,-rate*dt,rate*dt);
 const delta=car.steer;
 // --- Loads: weight, crest/sag, longitudinal transfer from last step.
 const cosGrade=1/Math.sqrt(1+roadAt.g*roadAt.g),vertical=Math.max(.15*G,G*cosGrade+clamp(car.u*car.u*roadAt.vc,-.85*G,1.2*G));
 const fz=m*vertical,transfer=clamp(m*car.ax*CAR.cgHeight/L,-.42*fz,.42*fz);
 let fzf=fz*b/L-transfer,fzr=fz*a/L+transfer;fzf=Math.max(fzf,.05*fz);fzr=Math.max(fzr,.05*fz);
 car.frontLoad=fzf/(fzf+fzr);
 // Lateral load transfer costs grip (tyre load sensitivity); the front takes
 // the larger share. The wider rear tyres hold on a little longer than the
 // fronts: a stable, mildly understeering balance at the limit, like the real
 // car, so a fast sweeper does not snap the tail round.
 const latShare=Math.abs(m*car.ay*CAR.cgHeight/CAR.track)/fz;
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
  const spin=Math.max(0,Math.abs(car.r)-1.05*CAR.mu*G/car.u),tail=Math.max(0,Math.abs(alphaR)-REAR_PEAK*.9);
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
