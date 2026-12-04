// BMW M4 (G82) vehicle dynamics.
//
// A two-axle ("bicycle") rigid-body model in the ground plane:
//  * Pacejka-style lateral tyre curves with a friction ellipse, so braking or
//    power reduces cornering grip and the car can understeer, oversteer or spin;
//  * longitudinal load transfer (braking loads the front, throttle the rear);
//  * engine torque curve, 6-speed gearbox with automatic shifting, clutch slip,
//    engine braking, aerodynamic drag and rolling resistance;
//  * a steering rack with finite speed (no instant full lock from a key tap);
//  * "Road" mode: keyboard steering mapped to a share of available grip, plus
//    stability and traction control. "Sport" mode is raw: no ESC or mapping.
// Coordinates: x east, z south, heading clockwise from north, forward =
// (sin h, -cos h), right = (cos h, sin h). Body velocity: u forward, v right,
// r yaw rate (positive = turning right).

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const G = 9.81;

export const CAR = {
  mass: 1725, inertia: 2950, wheelbase: 2.857, a: 1.40, b: 1.457, cgHeight: .5, track: 1.6,
  length: 4.79, width: 1.89, wheelRadius: .345,
  maxSteer: .52, steerRatio: 14.2,
  // Rear tyres (wider on the M4) peak at a larger slip angle and lose less grip
  // past the peak than the fronts: at the limit the car pushes rather than spins.
  muFront: 1.0, muRear: 1.12, bFront: 13, bRear: 17.9, shape: 1.5, shapeRear: 1.3, understeer: .0016,
  cdA: .72, clA: .12, rollCoef: .011,
  gears: [4.11, 2.32, 1.54, 1.18, 1.0, .85], reverse: 3.68, final: 3.46, efficiency: .9,
  idle: 850, redline: 7200, limiter: 7300, shiftTime: .16, vmax: 290 / 3.6, // electronically limited
  brakeForce: 1.3 * 1725 * G, brakeBias: .64,
};

// Torque (N·m) at full throttle: twin-turbo S58, flat 650 N·m mid-range.
export function engineTorque(rpm) {
  const pts = [[0, 260], [1000, 330], [1800, 520], [2750, 650], [5500, 650], [6250, 600], [7200, 510], [7600, 0]];
  for (let i = 1; i < pts.length; i++) if (rpm <= pts[i][0]) { const [r0, t0] = pts[i - 1], [r1, t1] = pts[i]; return t0 + (t1 - t0) * (rpm - r0) / (r1 - r0); }
  return 0;
}
// Lateral tyre curve: normalised force for slip angle (rad).
export function tyreCurve(alpha, B, C = CAR.shape) { return Math.sin(C * Math.atan(B * alpha)); }
const peakSlip = (B, C = CAR.shape) => Math.tan(Math.PI / (2 * C)) / B;

export function createCar(x = 0, z = 0, heading = 0) {
  return {
    x, z, heading, u: 0, v: 0, r: 0,
    steer: 0, steerInput: 0, throttle: 0, brake: 0,
    gear: 1, reverse: false, rpm: CAR.idle, shiftTimer: 0, shiftCooldown: 0, stopTimer: 0,
    ax: 0, ay: 0, slipFront: 0, slipRear: 0, wheelspin: 0, skid: 0, esc: 0, tcs: 0,
    distance: 0, wheelTravel: 0, roll: 0, pitch: 0,
    gripFront: 1, gripRear: 1, rollingFront: 0, rollingRear: 0,
  };
}
export const speedOf = car => Math.hypot(car.u, car.v);
export const forwardVector = h => ({ x: Math.sin(h), z: -Math.cos(h) });
export const rightVector = h => ({ x: Math.cos(h), z: Math.sin(h) });
export function worldVelocity(car) {
  const s = Math.sin(car.heading), c = Math.cos(car.heading);
  return { x: car.u * s + car.v * c, z: -car.u * c + car.v * s };
}
function setWorldVelocity(car, vx, vz) {
  const s = Math.sin(car.heading), c = Math.cos(car.heading);
  car.u = vx * s - vz * c; car.v = vx * c + vz * s;
}
// Axle positions in world space (front, rear).
export function axlePoints(car) {
  const f = forwardVector(car.heading);
  return [{ x: car.x + f.x * CAR.a, z: car.z + f.z * CAR.a }, { x: car.x - f.x * CAR.b, z: car.z - f.z * CAR.b }];
}

// Steering input -> road-wheel angle.
function steering(car, input, dt) {
  const speed = Math.abs(car.u), target = clamp(input.steer || 0, -1, 1);
  // A real rack turns at finite speed; slower at speed for fine keyboard control.
  const rate = target === 0 ? 3.4 : (Math.sign(target) !== Math.sign(car.steerInput) && car.steerInput !== 0 ? 4.5 : 2.1 / (1 + speed / 42));
  const diff = target - car.steerInput;
  car.steerInput += clamp(diff, -rate * dt, rate * dt);
  const n = car.steerInput, sign = Math.sign(n), mag = Math.abs(n);
  let delta;
  if (input.assist !== false) {
    // Input is a share of the available grip (like a real driver who knows the car):
    // feed-forward wheel angle for that lateral acceleration plus slip allowance.
    const mu = Math.min(CAR.muFront, CAR.muRear) * Math.min(car.gripFront, car.gripRear);
    const ay = Math.pow(mag, 1.45) * mu * G * .93;
    const v2 = Math.max(speed * speed, 1);
    const slip = .55 * peakSlip(CAR.bFront) * Math.pow(ay / (mu * G), 2) + .0009 * ay;
    // The rack's geometry is the other limit: at parking speeds a small input is
    // a small wheel angle (a gentle arc), and only full input reaches full lock.
    const geometric = Math.pow(mag, 1.35) * CAR.maxSteer;
    delta = sign * Math.min(CAR.maxSteer, geometric, CAR.wheelbase * ay / v2 + slip);
    // Mild countersteer help when the rear steps out (like a quick driver).
    const beta = Math.atan2(car.v, Math.max(Math.abs(car.u), 1));
    if (speed > 8 && car.u > 0) delta += clamp(beta * .55, -.12, .12);
  } else {
    const limit = Math.min(CAR.maxSteer, CAR.wheelbase * CAR.muFront * G / Math.max(speed * speed, 1) + .75 * peakSlip(CAR.bFront));
    delta = sign * Math.pow(mag, 1.15) * limit;
  }
  car.steer = clamp(delta, -CAR.maxSteer, CAR.maxSteer);
}

function shiftLogic(car, throttle, dt) {
  car.shiftCooldown = Math.max(0, car.shiftCooldown - dt);
  if (car.reverse || car.shiftTimer > 0 || car.shiftCooldown > 0) return;
  const g = car.gear, ratio = r => CAR.gears[r - 1] * CAR.final;
  const rpmAt = r => Math.abs(car.u) / CAR.wheelRadius * ratio(r) * 60 / (2 * Math.PI);
  const up = throttle > .85 ? 6950 : 2300 + 3600 * throttle;
  if (g < 6 && rpmAt(g) > up) { car.gear++; car.shiftTimer = CAR.shiftTime; car.shiftCooldown = .5; return; }
  const down = 1250 + 1700 * throttle;
  if (g > 1 && (rpmAt(g) < down || (throttle > .95 && rpmAt(g - 1) < 6200 && rpmAt(g) < 3600))) { car.gear--; car.shiftTimer = CAR.shiftTime * .8; car.shiftCooldown = .45; }
}

export function stepCar(car, input, dt) {
  dt = clamp(dt, 0, .05);
  let throttle = clamp(input.throttle || 0, 0, 1), brake = clamp(input.brake || 0, 0, 1);
  const handbrake = !!input.handbrake, assist = input.assist !== false;
  // Automatic gearbox with reverse: hold brake at a stop (or Q) to reverse.
  const stopped = Math.abs(car.u) < .4;
  if (stopped && (input.reverse || (brake > .5 && !throttle && car.stopTimer > .45))) car.reverse = true;
  if (car.reverse && stopped && throttle > 0 && !input.reverse) car.reverse = false;
  car.stopTimer = stopped && brake > .5 ? car.stopTimer + dt : 0;
  if (car.reverse) {
    // In reverse, brake pedal drives backwards and throttle brakes.
    const back = input.reverse ? 1 : brake; brake = throttle; throttle = back;
  }
  car.throttle = throttle; car.brake = brake;
  steering(car, input, dt);
  shiftLogic(car, throttle, dt);
  car.shiftTimer = Math.max(0, car.shiftTimer - dt);

  const m = CAR.mass, L = CAR.wheelbase, a = CAR.a, b = CAR.b, u = car.u, v = car.v, r = car.r;
  const speed = Math.hypot(u, v);
  // Loads with longitudinal transfer and a little downforce.
  const down = CAR.clA * .6 * u * u;
  const transfer = clamp(m * car.ax * CAR.cgHeight / L, -m * G * .35, m * G * .35);
  const fzF = Math.max(200, m * G * b / L - transfer + down * .45);
  const fzR = Math.max(200, m * G * a / L + transfer + down * .55);
  const muF = CAR.muFront * car.gripFront, muR = CAR.muRear * car.gripRear;

  // Drivetrain.
  const ratio = car.reverse ? CAR.reverse * CAR.final : CAR.gears[car.gear - 1] * CAR.final;
  const wheelRpm = Math.abs(u) / CAR.wheelRadius * 60 / (2 * Math.PI);
  let rpm = wheelRpm * ratio;
  const clutchRpm = CAR.idle + throttle * 2600; // launch with clutch slip
  const slipping = rpm < clutchRpm && (car.gear === 1 || car.reverse);
  const engineRpm = Math.min(CAR.limiter, Math.max(CAR.idle, slipping ? Math.max(rpm, clutchRpm * Math.min(1, throttle * 1.5)) : rpm));
  let driveTorque = car.shiftTimer > 0 || engineRpm >= CAR.limiter ? 0 : engineTorque(engineRpm) * throttle;
  if (u > CAR.vmax) driveTorque = Math.min(driveTorque, 0);
  if (!throttle && !slipping) driveTorque = -(18 + engineRpm * .0075) * (car.shiftTimer > 0 ? 0 : 1); // engine braking
  if (car.reverse && Math.abs(u) > 11) driveTorque = Math.min(driveTorque, 0);
  let drive = driveTorque * ratio * CAR.efficiency / CAR.wheelRadius * (car.reverse ? -1 : 1);
  if (!throttle && Math.abs(u) < 1.5) drive = 0;

  // Brakes with ABS (never above the axle's grip).
  const dirU = Math.abs(u) > .05 ? Math.sign(u) : 0;
  let brakeF = brake * CAR.brakeForce * CAR.brakeBias, brakeR = brake * CAR.brakeForce * (1 - CAR.brakeBias);
  brakeF = Math.min(brakeF, .97 * muF * fzF); brakeR = Math.min(brakeR, .97 * muR * fzR);
  let fxF = -dirU * brakeF, fxR = drive - dirU * brakeR;
  if (handbrake) fxR = -dirU * .8 * muR * fzR;

  // Lateral tyre forces from slip angles (friction ellipse on each axle).
  const ux = Math.max(Math.abs(u), .5);
  const alphaF = Math.atan2(v + a * r, ux) - car.steer * Math.sign(u || 1);
  const alphaR = Math.atan2(v - b * r, ux);
  // Rear wheelspin: traction control caps drive at the grip that remains.
  const capR = muR * fzR;
  let latShareR = 1;
  car.tcs = 0; car.wheelspin = 0;
  const pushing = drive !== 0 && (dirU === 0 || Math.sign(drive) === dirU);
  if (pushing && !handbrake) {
    // Traction control keeps the cornering force the rear tyres need first.
    const latDemand = Math.min(.97, Math.abs(tyreCurve(alphaR, CAR.bRear, CAR.shapeRear)));
    const room = assist ? .95 * Math.sqrt(Math.max(.04, 1 - latDemand * latDemand)) : .92;
    if (Math.abs(fxR) > room * capR) {
      if (assist) { fxR = Math.sign(fxR) * room * capR; car.tcs = 1; }
      else { car.wheelspin = Math.min(1, (Math.abs(fxR) - .92 * capR) / capR + .3); fxR = Math.sign(fxR) * .85 * capR; }
    }
  }
  latShareR = Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(fxR) / capR), 2)));
  if (car.wheelspin) latShareR *= .55;
  if (handbrake) latShareR *= .45;
  const latShareF = Math.sqrt(Math.max(0, 1 - Math.pow(Math.min(1, Math.abs(fxF) / (muF * fzF)), 2)));
  // Near standstill the rolling (kinematic) constraint takes over from slip forces.
  const rollingOnly = 1 - clamp((Math.abs(u) - 1.5) / 4.5, 0, 1);
  const fyF = -muF * fzF * latShareF * tyreCurve(alphaF, CAR.bFront) * (1 - rollingOnly);
  const fyR = -muR * fzR * latShareR * tyreCurve(alphaR, CAR.bRear, CAR.shapeRear) * (1 - rollingOnly);
  car.slipFront = Math.abs(alphaF) / peakSlip(CAR.bFront); car.slipRear = Math.abs(alphaR) / peakSlip(CAR.bRear, CAR.shapeRear);

  // Resistances.
  const drag = .5 * 1.2 * CAR.cdA * speed * speed;
  const rolling = (CAR.rollCoef + (car.rollingFront + car.rollingRear) / 2) * m * G;
  const cs = Math.cos(car.steer), sn = Math.sin(car.steer);
  let fx = fxF * cs - fyF * sn + fxR - (speed > .01 ? (drag * u / speed) : 0) - rolling * dirU;
  let fy = fxF * sn + fyF * cs + fyR - (speed > .01 ? drag * v / speed : 0);
  let mz = a * (fxF * sn + fyF * cs) - b * fyR;

  // Stability control (Road mode): compare yaw rate with what the steering asks
  // for; brake individual wheels (a yaw moment) and trim power when they differ.
  car.esc = 0;
  if (assist && u > 5) {
    const muMin = Math.min(muF, muR), rCap = muMin * G / u;
    const rDes = clamp(u * car.steer / (L + CAR.understeer * u * u), -rCap, rCap);
    const beta = Math.atan2(v, u);
    let corr = 0;
    const err = r - rDes;
    if (Math.abs(err) > .025 && Math.sign(err) === Math.sign(r)) corr -= (err - Math.sign(err) * .025) * 52000; // oversteer
    else if (Math.abs(err) > .06) corr -= (err - Math.sign(err) * .06) * 14000; // understeer: inner rear brake
    if (Math.abs(beta) > .05) corr += (beta - Math.sign(beta) * .05) * 110000;
    if (Math.abs(corr) > 200) {
      corr = clamp(corr, -5200, 5200);
      mz += corr;
      fx -= (Math.abs(corr) / (CAR.track / 2)) * .4 * dirU + Math.max(0, fxR) * .45;
      car.esc = 1;
    }
  }

  // Integrate in the rotating body frame (semi-implicit Euler).
  let du = fx / m + r * v, dv = fy / m - r * u, dr = mz / CAR.inertia;
  let nu = u + du * dt, nv = v + dv * dt, nr = r + dr * dt;
  // Brakes and resistance stop the car; only drive can reverse its direction.
  if (u !== 0 && Math.sign(nu) !== Math.sign(u) && !(drive !== 0 && Math.sign(drive) === Math.sign(nu))) nu = 0;
  // Low speed: blend toward kinematic rolling (slip angles are meaningless there).
  const kin = 1 - clamp((Math.abs(nu) - 1.5) / 4.5, 0, 1);
  if (kin > 0) {
    const rKin = nu * Math.tan(car.steer) / L, vKin = rKin * b;
    nr += (rKin - nr) * kin; nv += (vKin - nv) * kin;
  }
  if (Math.abs(nu) < .03 && !drive) { nu = 0; nv *= .7; nr *= .7; }
  car.u = nu; car.v = nv; car.r = nr;
  // Inertial accelerations (not the body-frame rates) drive load transfer.
  car.ax = damp(car.ax, fx / m, 8, dt); car.ay = damp(car.ay, fy / m, 8, dt);
  car.heading += car.r * dt;
  const w = worldVelocity(car);
  car.x += w.x * dt; car.z += w.z * dt;
  car.distance += Math.hypot(w.x, w.z) * dt;
  car.wheelTravel += car.u * dt;

  // Engine speed for sound/HUD.
  const targetRpm = car.wheelspin ? Math.min(CAR.limiter, engineRpm + 2500 * car.wheelspin) : engineRpm;
  car.rpm = damp(car.rpm, car.shiftTimer > 0 ? targetRpm * .82 : targetRpm, 14, dt);
  car.skid = Math.max(0, Math.min(1, Math.max(car.slipFront, car.slipRear) - .85) * 1.6, car.wheelspin, handbrake && Math.abs(u) > 3 ? .8 : 0, brake > .9 && Math.abs(u) > 5 ? .25 : 0);
  // Body motion for visuals: roll from lateral g, pitch from longitudinal g.
  car.roll = damp(car.roll, clamp(-car.ay * .0042, -.045, .045), 7, dt);
  car.pitch = damp(car.pitch, clamp(car.ax * .0028, -.03, .03), 7, dt);
  return car;
}

// Rigid-body contact impulse at a world point. Normal points toward the car.
// otherMass: Infinity for walls. Returns the change in closing speed (m/s).
export function applyContact(car, px, pz, nx, nz, depth, other = null, restitution = .22, friction = .32) {
  const m = CAR.mass, I = CAR.inertia;
  const rx = px - car.x, rz = pz - car.z;
  const w = worldVelocity(car);
  // Velocity of the contact point: v + r x p (yaw clockwise from above).
  const cvx = w.x - car.r * rz, cvz = w.z + car.r * rx;
  const ovx = other ? other.vx : 0, ovz = other ? other.vz : 0;
  const relx = cvx - ovx, relz = cvz - ovz;
  const vn = relx * nx + relz * nz;
  // Positional correction first.
  // Deep overlaps resolve over a few steps instead of one big jump.
  const push = Math.min(.5, other ? depth * (other.mass / (m + other.mass)) : depth);
  car.x += nx * (push + .002); car.z += nz * (push + .002);
  if (vn >= 0) return 0;
  const rn = rx * nz - rz * nx;
  const inv = 1 / m + rn * rn / I + (other ? 1 / other.mass : 0);
  const jn = -(1 + restitution) * vn / inv;
  // Friction along the contact tangent.
  const tx = -nz, tz = nx, vt = relx * tx + relz * tz;
  const rt = rx * tz - rz * tx;
  const invT = 1 / m + rt * rt / I + (other ? 1 / other.mass : 0);
  const jt = clamp(-vt / invT, -friction * jn, friction * jn);
  const jx = nx * jn + tx * jt, jz = nz * jn + tz * jt;
  setWorldVelocity(car, w.x + jx / m, w.z + jz / m);
  car.r += (rx * jz - rz * jx) / I;
  car.r = clamp(car.r, -3.5, 3.5);
  if (other) { other.jx = -jx; other.jz = -jz; }
  return -vn;
}

// Oriented rectangle corners (world), for barrier tests.
export function carCorners(car, inset = 0) {
  const f = forwardVector(car.heading), rt = rightVector(car.heading);
  const hl = CAR.length / 2 - inset, hw = CAR.width / 2 - inset;
  const out = [];
  for (const [lf, lr] of [[hl, hw], [hl, -hw], [-hl, hw], [-hl, -hw], [hl, 0], [-hl, 0], [0, hw], [0, -hw]]) out.push({ x: car.x + f.x * lf + rt.x * lr, z: car.z + f.z * lf + rt.z * lr });
  return out;
}
