// ai.js — rival drivers. Each follows the racing line (centreline with a
// corner-cutting offset), brakes for the curvature ahead, and gets a gentle
// rubber-band so the field stays close for the whole race: faster when
// behind the player, slower when far ahead. Per-driver skill and
// aggression make the three rivals drive differently.

import { pointAhead, maxCurvatureAhead, progressAt } from './track.js';
import { PHYSICS } from './config.js';

export function makeAiDriver(rival) {
  return {
    skill: rival.skill,
    aggression: rival.aggression,
    topSpeed: rival.topSpeed,
    // Racing-line offset: the driver picks a side through each corner.
    lineBias: (rival.aggression - 0.5) * 30,
    wobble: 0,
  };
}

// Steer + throttle for one rival this frame. Returns a physics input.
export function driveAi(track, car, player, dt) {
  const ai = car.ai;
  const step = track.length / track.count;
  const speed = Math.max(60, car.speed);
  const lookahead = 70 + speed * 0.42;

  // Target point on the racing line ahead, with a corner-cutting offset:
  // aim inside on approach, drift wide on exit.
  const target = pointAhead(track, car.sampleIndex, lookahead);
  const aheadCurv = maxCurvatureAhead(track, car.sampleIndex, lookahead + 120);
  const targetIdx = (car.sampleIndex + Math.round(lookahead / step)) % track.count;
  const [nx, ny] = track.normals[targetIdx];
  const cut = Math.sin(car.sampleIndex * 0.05 + ai.lineBias) * 18;
  const tx = target[0] + nx * cut;
  const ty = target[1] + ny * cut;

  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  let diff = wantAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Speed target: brake for the corner ahead. Sharper curvature ahead
  // means a lower corner speed. Skill scales the whole target.
  let cornerSpeed = 560 - aheadCurv * 1500;
  cornerSpeed = Math.max(170, Math.min(560, cornerSpeed));
  let targetSpeed = Math.min(ai.topSpeed, cornerSpeed) * (0.94 + ai.skill * 0.06);

  // Rubber-banding: keep the pack close. Behind the player -> faster,
  // far ahead -> ease off. Never more than +/-6%.
  if (player && !player.finished) {
    const gap = progressAt(track, player.sampleIndex) + player.lap * track.length -
      (progressAt(track, car.sampleIndex) + car.lap * track.length);
    if (gap > PHYSICS.rubberBand) targetSpeed *= 1 + PHYSICS.rubberBandFactor;
    else if (gap < -PHYSICS.rubberBand) targetSpeed *= 1 - PHYSICS.rubberBandFactor;
  }

  // A rival stuck behind a slower car nudges to the side to overtake.
  const throttle = car.speed < targetSpeed;
  const brake = car.speed > targetSpeed + 40;
  return { throttle, brake, steer, drift: false };
}
