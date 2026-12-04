import test from 'node:test';
import assert from 'node:assert/strict';
import { createCar, stepCar, speedOf, CAR } from '../public/vehicle.js';

const H = 1 / 120;
const kmh = v => v / 3.6;
function hold(car, input, seconds) { for (let i = 0; i < seconds * 120; i++) stepCar(car, input, H); return car; }
// Steady cornering: returns path radius, lateral g and peak body slip angle.
function corner(speed, steer, assist = true, seconds = 3) {
  const c = createCar(); c.u = speed; c.gear = speed > 45 ? 5 : speed > 25 ? 3 : 1;
  let beta = 0;
  for (let i = 0; i < seconds * 120; i++) {
    stepCar(c, { throttle: Math.max(0, Math.min(1, (speed - c.u) * .5 + .25)), steer, assist }, H);
    beta = Math.max(beta, Math.abs(Math.atan2(c.v, Math.abs(c.u))));
  }
  const v = speedOf(c);
  return { radius: v / Math.abs(c.r), g: v * Math.abs(c.r) / 9.81, beta: beta * 180 / Math.PI, speed: v };
}

test('straight-line performance is close to a real M4 Competition', () => {
  const c = createCar(); let t = 0, t100 = 0;
  while (t < 70) { stepCar(c, { throttle: 1 }, H); t += H; if (!t100 && c.u > kmh(100)) t100 = t; }
  assert(t100 > 3.6 && t100 < 5.2, `0-100 km/h in ${t100.toFixed(2)} s`);
  assert(c.u > kmh(270) && c.u < kmh(295), `top speed ${(c.u * 3.6).toFixed(0)} km/h is limited near 290`);
  assert.equal(c.gear, 6);
  const b = createCar(); b.u = kmh(100); b.gear = 4; let dist = 0;
  while (b.u > .1) { stepCar(b, { brake: 1 }, H); dist += b.u * H; }
  assert(dist > 32 && dist < 40, `100-0 km/h in ${dist.toFixed(1)} m`);
});

test('low speed: small inputs make gentle arcs, full lock is a real turning circle', () => {
  const gentle = corner(kmh(10), .3);
  assert(gentle.radius > 20, `30% input at 10 km/h gives a ${gentle.radius.toFixed(1)} m radius`);
  const full = corner(kmh(10), 1);
  assert(full.radius > 4.5 && full.radius < 6.5, `full lock radius ${full.radius.toFixed(1)} m`);
});

test('road mode stays planted at high speed with full keyboard input', () => {
  for (const speed of [100, 160, 220]) {
    const r = corner(kmh(speed), 1);
    assert(r.g > .85 && r.g < 1.12, `${speed} km/h: ${r.g.toFixed(2)} g`);
    assert(r.beta < 6, `${speed} km/h: body slip ${r.beta.toFixed(1)}°`);
  }
  const tap = corner(kmh(200), .3);
  assert(tap.g < .2, 'a light tap at 200 km/h is a gentle lane-change input');
});

test('sport mode understeers when overdriven and only power-oversteers in low gears', () => {
  const lift = corner(kmh(160), 1, false);
  assert(lift.beta < 12 && lift.speed > kmh(120), 'lifting at full lock at 160 km/h pushes wide, no spin');
  const c = createCar(); c.u = kmh(100); c.gear = 3; let beta = 0;
  for (let i = 0; i < 360; i++) { stepCar(c, { throttle: 1, steer: 1, assist: false }, H); beta = Math.max(beta, Math.abs(Math.atan2(c.v, c.u))); }
  assert(beta > .3, 'full throttle and full lock at 100 km/h in 3rd breaks the rear loose');
});

test('stability control catches a slide in road mode', () => {
  const c = createCar(); c.u = kmh(120); c.gear = 4; c.v = -3; c.r = .5;
  hold(c, { throttle: .3, steer: 0 }, 2);
  assert(Math.abs(c.r) < .08 && Math.abs(c.v) < 1, `recovered: r=${c.r.toFixed(3)}, v=${c.v.toFixed(2)}`);
});

test('reverse engages after holding the brake at a stop', () => {
  const c = createCar();
  hold(c, { brake: 1 }, 1);
  assert(c.reverse);
  hold(c, { brake: 1 }, 2);
  assert(c.u < -1 && c.u > -12, `reversing at ${c.u.toFixed(2)} m/s`);
  hold(c, { throttle: 1 }, .6); hold(c, {}, 1); hold(c, { throttle: 1 }, 1);
  assert(!c.reverse && c.u > 1);
});

test('the rack turns at a finite rate', () => {
  const c = createCar(); c.u = kmh(30); c.gear = 2;
  stepCar(c, { steer: 1, throttle: .2 }, 1 / 60);
  assert(c.steerInput < .1, 'one frame of input is not full lock');
  assert(CAR.maxSteer > .45 && CAR.maxSteer < .6);
});
