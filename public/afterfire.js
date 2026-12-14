// Tuned-exhaust visual model. Heat is a dimensionless recent-load proxy,
// not a measured exhaust temperature or an OEM combustion calibration.
export const tips={
 bmw:{x:[-.541,-.453,.453,.541],y:.32,z:2.324,radius:.04,length:.76,duration:.17,blue:.25},
 aventador:{x:[-.281,.281],y:.605,z:2.364,radius:.055,length:1.19,duration:.193,blue:.31},
 p1:{x:[0],y:.58,z:2.141,radius:.092,length:1.04,duration:.177,blue:.4}
};

// A bounded event number + strength survives the 10 Hz snapshot interval.
// Other drivers animate it once, even when more than one packet repeats it.
export const cleanFlash=n=>Number.isInteger(n)&&n>0&&n<=65535?n:0;
export class Afterfire{
 constructor(){this.serial=0;this.packet=0;}
 reset(car){
  this.car=car;this.heat=this.recent=this.cooldown=this.packet=0;
  this.cut=false;this.previous=0;
 }
 step(car,dt){
  if(car!==this.car)this.reset(car);
  const revs=car.rpm/car.spec.redline;
  const load=car.throttle*revs;
  this.cooldown=Math.max(0,this.cooldown-dt);
  this.heat+=(load-this.heat)*(1-Math.exp(-dt*(load>this.heat?2: .53)));
  this.recent=Math.max(0,this.recent-dt);
  if(car.throttle>.78&&revs>.59)this.recent=.28;
  const cut=car.shift>0&&car.shiftTo>car.gear;
  const upshift=cut&&!this.cut&&car.throttle>.67&&revs>.76;
  const lift=this.previous>.09&&car.throttle<=.09&&this.recent>0&&revs>.53;
  this.cut=cut;this.previous=car.throttle;
  if((!upshift&&!lift)||this.cooldown||car.reverse||car.u<9||this.heat<.36)return;
  this.cooldown=.42;this.recent=0;
  const amount=Math.min(1,(.34+this.heat*.67+Math.max(0,revs-.7)*.35)*(lift?1:.86));
  this.serial=this.serial%255+1;
  this.packet=this.serial*256+Math.round(255*amount);
 }
}
