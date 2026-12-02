// physics.js — arcade car movement: engine force along the heading, strong
// lateral grip that the handbrake loosens into a drift, off-track drag,
// car-car bumps, and slipstream. One update step per car per frame.

import { PHYSICS } from './config.js';
import { nearestSample, lateralOffset, advanceLap } from './track.js';

export function makeCar(track, spec, opts) {
  const startIdx = track.startIndex;
  const back = 34; // grid slot distance behind the start line
  const idx = (startIdx - Math.round(back / (track.length / track.count)) * (opts.gridRow || 0) + track.count) % track.count;
  const [sx, sy] = track.samples[idx];
  const [tx, ty] = track.tangents[idx];
  const [nx, ny] = track.normals[idx];
  const lat = opts.gridLane || 0; // -1 left, +1 right of the grid slot
  return {
    name: spec.name || 'CAR',
    color: spec.color,
    body: spec.body || 'comet',
    x: sx + nx * lat * 26,
    y: sy + ny * lat * 26,
    angle: Math.atan2(ty, tx),
    vx: 0, vy: 0,
    speed: 0, // forward speed along the heading
    topSpeed: spec.topSpeed,
    accel: spec.accel,
    brake: spec.brake,
    grip: spec.grip ?? 1,
    steer: spec.steer ?? 2.75,
    sampleIndex: idx,
    prevSampleIndex: idx,
    lap: 0,
    crossedStart: false,
    nextCheckpoint: 0,
    lapStart: 0,
    lastLapMs: null,
    bestLapMs: null,
    finished: false,
    finishMs: null,
    offTrack: false,
    drifting: false,
    driftTime: 0,
    slipstream: false,
    scrape: 0, // frames of scrape shake left
    isPlayer: !!opts.isPlayer,
    ai: opts.ai || null,
    progress: 0,
  };
}

// Place a car at a track position for a staged screenshot scene.
export function placeCarAt(track, car, progressUnits, lane, speed) {
  const step = track.length / track.count;
  const idx = (track.startIndex + Math.round(progressUnits / step)) % track.count;
  const [sx, sy] = track.samples[idx];
  const [tx, ty] = track.tangents[idx];
  const [nx, ny] = track.normals[idx];
  car.x = sx + nx * lane;
  car.y = sy + ny * lane;
  car.angle = Math.atan2(ty, tx);
  car.vx = tx * speed;
  car.vy = ty * speed;
  car.speed = speed;
  car.sampleIndex = idx;
  car.prevSampleIndex = idx;
  car.lap = 0;
  car.crossedStart = false;
  car.nextCheckpoint = 0;
}

export function stepCar(track, car, input, dt, nowMs, events) {
  const top = car.topSpeed * (car.offTrack ? PHYSICS.offTrackTop : 1) *
    (car.slipstream ? PHYSICS.slipstreamBoost : 1);
  const forward = { x: Math.cos(car.angle), y: Math.sin(car.angle) };
  const fwdSpeed = car.vx * forward.x + car.vy * forward.y;
  const latX = -forward.y;
  const latY = forward.x;
  const latSpeed = car.vx * latX + car.vy * latY;

  // Engine / brake / reverse.
  if (input.throttle) {
    car.vx += forward.x * car.accel * dt;
    car.vy += forward.y * car.accel * dt;
  }
  if (input.brake) {
    if (fwdSpeed > 20) {
      car.vx -= forward.x * car.brake * dt;
      car.vy -= forward.y * car.brake * dt;
    } else {
      car.vx -= forward.x * car.accel * 0.55 * dt;
      car.vy -= forward.y * car.accel * 0.55 * dt;
    }
  }
  // Rolling drag + off-track drag.
  const drag = 0.35 + (car.offTrack ? PHYSICS.offTrackDrag : 0);
  car.vx -= car.vx * drag * dt * 0.35;
  car.vy -= car.vy * drag * dt * 0.35;

  // Clamp forward speed to the car's top speed.
  const fwd2 = car.vx * forward.x + car.vy * forward.y;
  const lat2 = car.vx * latX + car.vy * latY;
  const clampedFwd = Math.max(-PHYSICS.reverseMax, Math.min(top, fwd2));

  // Lateral grip: kills sideways velocity. The handbrake loosens it, so
  // the car slides — a drift. Grip also falls slightly at very low speed
  // so the car can turn on the spot less.
  const wasDrifting = car.drifting;
  car.drifting = !!input.drift && Math.abs(fwd2) > 120;
  const gripRate = (car.drifting ? PHYSICS.driftGrip : PHYSICS.lateralGrip) * car.grip;
  const latKept = lat2 * Math.exp(-gripRate * dt);
  car.vx = forward.x * clampedFwd + latX * latKept;
  car.vy = forward.y * clampedFwd + latY * latKept;

  // Steering: turn rate scales with speed (less at a standstill, less at
  // flat-out), boosted while drifting.
  const spd = Math.abs(clampedFwd);
  const steerAuthority = Math.min(1, spd / 120) * (1 - PHYSICS.steerSpeedFactor * Math.min(1, spd / car.topSpeed));
  const turn = (input.steer || 0) * car.steer * steerAuthority *
    (car.drifting ? PHYSICS.driftTurnBoost : 1) * (clampedFwd < 0 ? -1 : 1);
  car.angle += turn * dt;

  // Recompute velocity along the new heading so the car follows its nose.
  const nf = { x: Math.cos(car.angle), y: Math.sin(car.angle) };
  const nfwd = car.vx * nf.x + car.vy * nf.y;
  const nlat = car.vx * -nf.y + car.vy * nf.x;
  car.vx = nf.x * nfwd + -nf.y * nlat;
  car.vy = nf.y * nfwd + nf.x * nlat;

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // Drift exit boost: a clean drift (no wall scrape) pays a little speed.
  if (wasDrifting && !car.drifting && car.driftTime > 0.45 && car.scrape <= 0) {
    car.vx += nf.x * PHYSICS.driftExitBoost;
    car.vy += nf.y * PHYSICS.driftExitBoost;
    if (events) events.push({ type: 'driftBoost', car });
  }
  car.driftTime = car.drifting ? car.driftTime + dt : 0;

  // Where is the car relative to the road?
  car.prevSampleIndex = car.sampleIndex;
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  const lat = lateralOffset(track, near.index, car.x, car.y);
  car.offTrack = Math.abs(lat) > track.halfWidth + 6;
  if (car.offTrack && car.speed > 140 && events) {
    events.push({ type: 'dust', x: car.x, y: car.y, n: 1 });
  }

  // Lap / checkpoint logic.
  const lapEvent = advanceLap(track, car);
  if (lapEvent === 'lap' && events) {
    const lapMs = nowMs - car.lapStart;
    car.lapStart = nowMs;
    car.lastLapMs = lapMs;
    if (!car.bestLapMs || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
    events.push({ type: 'lap', car, lapMs });
  }
}

// Car-car bumps: push overlapping cars apart, trade a little speed, and
// throw sparks. Called once per frame for every pair.
export function collideCars(cars, events) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 44;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        // Exchange a little forward speed so the bump reads.
        const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
        if (rel < 0) {
          const imp = -rel * PHYSICS.carBounce;
          a.vx -= ux * imp; a.vy -= uy * imp;
          b.vx += ux * imp; b.vy += uy * imp;
          a.scrape = 12; b.scrape = 12;
          if (events) {
            events.push({ type: 'sparks', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, n: 6 });
            events.push({ type: 'scrape', car: a });
          }
        }
      }
    }
  }
}

// Slipstream: a car tucked close behind another, roughly in line, gains
// top speed. Sets car.slipstream for the HUD indicator.
export function updateSlipstream(cars) {
  for (const car of cars) {
    car.slipstream = false;
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    for (const other of cars) {
      if (other === car) continue;
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      const ahead = dx * fx + dy * fy;
      const side = Math.abs(dx * -fy + dy * fx);
      if (ahead > 30 && ahead < PHYSICS.slipstreamRange && side < 42 && car.speed > 240) {
        car.slipstream = true;
        break;
      }
    }
  }
}
