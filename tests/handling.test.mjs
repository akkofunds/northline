import test from 'node:test';
import assert from 'node:assert/strict';
import {createCar,indicatedRpm,SPECS,stepCar} from '../public/car-physics.js';

const flat=(s,o)=>{o.k=o.b=o.g=o.vc=0;};
function drive(c,t,input){
 for(let i=0;i<Math.round(240*t);i++)stepCar(c,{sport:true,...input},1/240,flat);
}
function rolling(spec,u){
 const c=createCar(0,0,spec);c.u=u;c.gear=Math.max(1,Math.floor(u/10));return c;
}
const angle=c=>Math.atan2(-c.v,c.u)*180/Math.PI;
for(const spec of Object.values(SPECS)){
 test(spec.id+' turns tighter at parking, approach and highway speeds',()=>{
  for(const u of [4,20,30,48,70]){
   const base=rolling(spec,u),street=rolling(spec,u);
   drive(base,1,{sport:false,steer:1,throttle:.4});
   drive(street,1,{steer:1,throttle:.4});
   assert.ok(street.r>base.r*1.1,'yaw response at '+u);
   if(u===4)assert.ok(street.steer>spec.maxSteer);
   if(u>=20)assert.ok(street.x>base.x*1.1);
   // At walking speeds the centre of mass follows a tighter arc than
   // the nose. Rear tyre slip separates sliding from ordinary rotation.
   assert.ok(Math.abs(street.slipRear)<.09);
   if(u>=20)assert.ok(Math.abs(angle(street))<6);
  }
 });
 test(spec.id+' handbrake supports a sustained slide in both directions and a clean release',()=>{
  for(const side of [-1,1]){
   const c=rolling(spec,30);
   drive(c,.18,{steer:side,throttle:1});
   drive(c,1.2,{steer:side,handbrake:true,throttle:1});
   assert.ok(angle(c)*side>16&&angle(c)*side<32);
   assert.ok(c.u>18&&c.r*side>0);
   drive(c,1.4,{throttle:.4});
   assert.ok(Math.abs(angle(c))<2&&Math.abs(c.r)<.12);
   assert.ok(c.drift<.01&&!c.reverse);
  }
 });
 test(spec.id+' carries rear slip through release and settles without snapping',()=>{
  for(const side of [-1,1]){
   const c=rolling(spec,30);
   drive(c,.18,{steer:side,throttle:1});
   drive(c,1.3,{handbrake:true,steer:side,throttle:1});
   const entry=side*angle(c),power={...c},counter={...c};
   drive(c,.1,{});
   assert.ok(side*angle(c)>.9*entry&&side*c.r>0,'no immediate reversal');
   assert.ok(c.rearLoss>0&&c.rearLoss<power.rearLoss);
   drive(c,.45,{});
   drive(power,.55,{throttle:1});
   drive(counter,.55,{steer:-side});
   assert.ok(side*angle(counter)<side*angle(c)&&side*angle(c)<side*angle(power));
   drive(c,.95,{});
   assert.ok(Math.abs(c.slipRear)<.01&&Math.abs(c.r)<.02&&c.rearLoss===0);
  }
 });
 test(spec.id+' throttle carries a flick after Space is released and opposite lock catches it',()=>{
  for(const side of [-1,1]){
   const c=rolling(spec,25);
   drive(c,.18,{steer:side,throttle:1});
   const grip={...c};
   drive(grip,1.48,{steer:side,throttle:1});
   assert.ok(Math.abs(angle(grip))<5&&grip.drift===0);
   drive(c,.12,{steer:side,throttle:1,handbrake:true});
   assert.ok(c.spinSpeed<0,'handbrake slows rear wheels even at full throttle');
   drive(c,.16,{steer:side,throttle:1,handbrake:true});
   const lift={...c},trim={...c},counter={...c},deeper={...c};
   drive(c,1.2,{throttle:1});
   drive(trim,1.2,{throttle:.8,analog:true});
   drive(lift,1.2,{});
   drive(counter,1.2,{steer:-side,throttle:1});
   drive(deeper,1.2,{steer:side,throttle:1});
   assert.ok(side*angle(c)>15&&side*angle(c)<30);
   assert.ok(side*c.steer<-.1&&side*c.r>0,'wheels countersteer as body rotates');
   assert.ok(c.spinSpeed>2&&c.wheelSpin>.05);
   assert.ok(indicatedRpm(c)>indicatedRpm({...c,spinSpeed:0})+200);
   assert.ok(side*angle(deeper)>side*angle(c)+4);
   assert.ok(side*angle(trim)>3&&side*angle(trim)<side*angle(c)-3);
   assert.ok(Math.abs(angle(counter))<3&&Math.abs(angle(lift))<2);
   assert.equal(lift.spinSpeed,0);
   assert.ok(lift.wheelSpin<.01&&lift.drift<.01);
  }
 });
 test(spec.id+' a second handbrake pull can link opposite slides',()=>{
  const c=rolling(spec,25);
  drive(c,.18,{steer:1,throttle:1});
  drive(c,.28,{steer:1,throttle:1,handbrake:true});
  drive(c,1.2,{throttle:1});
  assert.ok(angle(c)>15);
  drive(c,.72,{steer:-1,throttle:1,handbrake:true});
  drive(c,.85,{throttle:1});
  assert.ok(angle(c)<-10&&c.steer>0&&c.r<0);
  drive(c,1.5,{});
  assert.ok(Math.abs(angle(c))<1&&Math.abs(c.r)<.03&&c.drift===0);
 });
 test(spec.id+' a brief tap of Space produces less slip than a sustained slide',()=>{
  for(const speed of [15,30,50]){
   const c=rolling(spec,speed);
   drive(c,.18,{steer:1,throttle:1});
   drive(c,.15,{steer:1,throttle:1,handbrake:true});
   for(let i=0;i<36;i++){
    drive(c,1/24,{});
    assert.ok(Math.abs(angle(c))<15);
   }
   assert.ok(Math.abs(c.slipRear)<.01&&c.drift<.01);
  }
 });
 test(spec.id+' straight handbrake does not kick the tail out and S never shifts to reverse',()=>{
  const c=rolling(spec,24);
  drive(c,.75,{handbrake:true});
  assert.ok(c.u<23&&c.drift===0&&c.r===0);
  drive(c,5,{brake:1});
  assert.ok(!c.reverse&&Math.abs(c.u)<.1);
  drive(c,.9,{reverse:true});assert.ok(c.reverse&&c.u<0);
  drive(c,3,{brake:1});assert.ok(Math.abs(c.u)<.1&&!c.reverse);
 });
}

for(const spec of Object.values(SPECS)){
 test(spec.id+' keeps rear grip when W is released mid-turn, including bend assist',()=>{
  for(const steer of [-1,1])for(const u of [22,35,45,60,77])for(const k of [0,.014]){
   const car=rolling(spec,u);
   const bend=(s,o)=>{flat(s,o);o.bend=k*steer;};
   let worst=0;
   for(let i=0;i<980;i++){
    const throttle=Number(i<252||i>=612);
    stepCar(car,{sport:true,steer,throttle},1/240,bend);
    worst=Math.max(worst,Math.abs(car.slipRear));
    assert.equal(car.drift,0);
   }
   assert.ok(worst<.1,'rear slip at '+u+' m/s, curvature '+k+' was '+worst);
   assert.ok(car.r*steer>0,'still turns after lifting');
  }
 });
 test(spec.id+' unwinds a handbrake slide with steering held and stays caught on throttle',()=>{
  for(const steer of [-1,1]){
   const car=rolling(spec,35);
   drive(car,.2,{steer,throttle:1});
   drive(car,.4,{steer,throttle:1,handbrake:true});
   assert.ok(angle(car)*steer>10);
   drive(car,1.5,{steer});
   assert.equal(car.slideArmed,false);
   assert.ok(Math.abs(angle(car))<4);
   drive(car,1,{steer,throttle:1});
   assert.equal(car.drift,0);
   assert.ok(Math.abs(angle(car))<4);
  }
 });
}
