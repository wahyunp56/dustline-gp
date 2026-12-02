// shots.js — `?shot=` staging for the screenshots. Each shot is a fixed,
// deterministic scene built from the game's own code: the cars are placed
// on the real track, the HUD is live, skid marks and smoke are seeded in.
// No shot ever fakes a frame the game cannot produce while playing.
//
//   ?shot=start&seed=1   — grid + countdown lights on the gantry
//   ?shot=race&seed=1    — pack racing through the hairpin, lap 2
//   ?shot=drift&seed=1   — drifting the S-curves, skid marks + smoke
//   ?shot=finish&seed=1  — crossing the finish line, results screen

import { placeCarAt } from './physics.js';
import { TRACK } from './config.js';

export function parseShot() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  if (!shot) return null;
  const seed = Number(q.get('seed') || 1);
  return { shot, seed };
}

// Stage one scene. `race` is the live race object from main.js; this
// function moves its cars, seeds its skid marks and particles, sets the
// lap counter and the camera target, and returns the phase to run in.
export function stageShot(race, name, seed) {
  const { track, cars, player } = race;
  const step = track.length / track.count;
  const at = (progress) => (track.startIndex + Math.round(progress / step)) % track.count;

  if (name === 'start') {
    // Grid: rivals ahead, player P4 at the back, countdown at "2".
    // Camera sits on the player, so the shot reads front-to-back.
    const grid = [cars[1], cars[2], cars[3], player];
    grid.forEach((car, i) => {
      placeCarAt(track, car, -60 - i * 62, (i % 2 === 0 ? -1 : 1) * 24, 0);
      car.lap = 0;
    });
    race.phase = 'countdown';
    race.countdownMs = 1300; // lights show 2
    race.raceMs = 0;
    race.cameraTarget = player;
    return;
  }

  if (name === 'race') {
    // Lap 2, pack bunched through the hairpin (east end), player P2
    // tucked behind the leader at speed. Skid marks arc the corner.
    // The hairpin is the sharpest bend on the east side of the circuit.
    let hairpinIdx = 0;
    let hairpinCurv = -1;
    for (let i = 0; i < track.count; i++) {
      if (track.samples[i][0] > 1850 && track.curvature[i] > hairpinCurv) {
        hairpinCurv = track.curvature[i];
        hairpinIdx = i;
      }
    }
    const hairpin = ((hairpinIdx - track.startIndex + track.count) % track.count) / track.count * track.length;
    const order = [cars[1], player, cars[2], cars[3]];
    order.forEach((car, i) => {
      placeCarAt(track, car, hairpin - i * 52, (i % 2 === 0 ? -14 : 16), 430 - i * 18);
      car.lap = 1;
      car.lapStart = -82000;
      car.lastLapMs = 31240 + i * 640;
      car.bestLapMs = 30880;
    });
    player.lap = 1;
    race.phase = 'racing';
    race.raceMs = 82400;
    race.cameraTarget = player;
    seedSkids(race, at(hairpin - 260), at(hairpin + 60), seed);
    return;
  }

  if (name === 'drift') {
    // S-curves mid-circuit: player sideways with smoke, rivals chasing.
    const sCurves = 0.52 * track.length;
    placeCarAt(track, player, sCurves, -8, 380);
    player.angle += 0.55; // car rotated into the slide
    player.drifting = true;
    player.driftTime = 0.8;
    player.lap = 1;
    player.lastLapMs = 31480;
    player.bestLapMs = 30880;
    placeCarAt(track, cars[1], sCurves - 90, 20, 360);
    placeCarAt(track, cars[2], sCurves - 170, -22, 350);
    placeCarAt(track, cars[3], sCurves + 120, 18, 390);
    cars[1].lap = 1; cars[2].lap = 1; cars[3].lap = 1;
    race.phase = 'racing';
    race.raceMs = 96400;
    race.cameraTarget = player;
    seedSkids(race, at(sCurves - 320), at(sCurves + 40), seed);
    seedSmoke(race, player, seed);
    return;
  }

  if (name === 'finish') {
    // Final straight: player crossing the line to win, results screen up.
    const straight = track.length - 30;
    placeCarAt(track, player, straight, -6, 520);
    player.lap = 2;
    player.lapStart = -29500;
    player.lastLapMs = 30120;
    player.bestLapMs = 29880;
    placeCarAt(track, cars[1], straight - 130, 20, 480);
    placeCarAt(track, cars[2], straight - 260, -20, 470);
    placeCarAt(track, cars[3], straight - 380, 22, 460);
    race.phase = 'racing';
    race.raceMs = 118400;
    race.cameraTarget = player;
    race.finishStaged = true;
    return;
  }
  return;
}

// Lay a plausible arc of skid marks through a corner: pairs of marks
// following the centreline with a lateral wobble, as a real drift leaves.
function seedSkids(race, fromIdx, toIdx, seed) {
  let s = seed * 7919 + 13;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  const { track } = race;
  let i = fromIdx;
  let guard = 0;
  while (i !== toIdx && guard++ < 400) {
    const [x, y] = track.samples[i];
    const [nx, ny] = track.normals[i];
    const off = (rnd() - 0.5) * 30;
    const j = (i + 2) % track.count;
    const [x2, y2] = track.samples[j];
    const [nx2, ny2] = track.normals[j];
    race.skids.push({
      x1: x + nx * (off - 8), y1: y + ny * (off - 8),
      x2: x2 + nx2 * (off - 8), y2: y2 + ny2 * (off - 8),
      alpha: 0.5,
    });
    race.skids.push({
      x1: x + nx * (off + 8), y1: y + ny * (off + 8),
      x2: x2 + nx2 * (off + 8), y2: y2 + ny2 * (off + 8),
      alpha: 0.5,
    });
    i = (i + 3) % track.count;
  }
}

function seedSmoke(race, car, seed) {
  let s = seed * 104729 + 7;
  const rnd = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  for (let k = 0; k < 22; k++) {
    race.particles.push({
      x: car.x - Math.cos(car.angle) * (10 + k * 9) + (rnd() - 0.5) * 26,
      y: car.y - Math.sin(car.angle) * (10 + k * 9) + (rnd() - 0.5) * 26,
      vx: (rnd() - 0.5) * 20, vy: (rnd() - 0.5) * 20,
      life: 0.6 + rnd() * 0.8, maxLife: 1.4,
      color: '#cfcfcf', size: 7 + rnd() * 8,
    });
  }
}
