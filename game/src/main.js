// main.js — bootstrap + game loop for DUSTLINE GP. Owns the race state
// (title → countdown → racing → finished), the camera, particles and skid
// marks, and wires track + physics + AI + render + HUD + audio together.
// Staged screenshot mode (?shot=...) renders a frozen scene instead of
// simulating, so the screenshots are exactly what the game draws.

import { TRACK, CARS, RIVALS, SHOTS } from './config.js';
import { buildTrack, totalProgress } from './track.js';
import { makeCar, stepCar, collideCars, updateSlipstream } from './physics.js';
import { makeAiDriver, driveAi } from './ai.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { createRenderer } from './render.js';
import { makeHud } from './hud.js';
import { parseShot, stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = SHOTS.width;
canvas.height = SHOTS.height;
const ctx = canvas.getContext('2d');

const track = buildTrack(1);
const renderer = createRenderer(track);
const hud = makeHud(track);
const input = makeInput();
const audio = makeAudio();

const race = {
  phase: 'title', // title | countdown | racing | finished
  track,
  cars: [],
  player: null,
  raceMs: 0,
  countdownMs: 0,
  camera: { x: 1200, y: 1350, zoom: SHOTS.cameraZoom, shake: 0 },
  cameraTarget: null,
  particles: [],
  skids: [],
  staged: false,
  finishStaged: false,
  lapTimes: [],
  paused: false,
  lastTs: 0,
};

function buildGrid() {
  const spec = CARS[hud.selectedCar()];
  const playerSpec = { ...spec, name: 'YOU' };
  const player = makeCar(track, playerSpec, { isPlayer: true, gridRow: 3, gridLane: -1 });
  const cars = [player];
  RIVALS.forEach((rival, i) => {
    const rivalCar = makeCar(track, {
      name: rival.name, color: rival.color, body: rival.body, topSpeed: rival.topSpeed,
      accel: 430, brake: 760, grip: 1, steer: 2.75,
    }, { gridRow: i, gridLane: i % 2 === 0 ? 1 : -1 });
    rivalCar.ai = makeAiDriver(rival);
    cars.push(rivalCar);
  });
  race.cars = cars;
  race.player = player;
  race.particles = [];
  race.skids = [];
  race.lapTimes = [];
  race.raceMs = 0;
  race.cameraTarget = player;
  // Camera starts on the grid.
  race.camera.x = player.x;
  race.camera.y = player.y;
}

function startCountdown() {
  buildGrid();
  race.phase = 'countdown';
  race.countdownMs = 3000;
  hud.hideTitle();
  hud.hideResults();
  hud.setCountdown('3');
  audio.init();
  audio.resume();
  audio.beep(440, 0.15);
}

function startRace() {
  race.phase = 'racing';
  race.raceMs = 0;
  for (const car of race.cars) {
    car.lapStart = 0;
    car.lap = 0;
    car.nextCheckpoint = 0;
  }
  hud.setCountdown('GO!', true);
  setTimeout(() => hud.setCountdown(''), 900);
  audio.beep(880, 0.35);
}

function positionOf(car) {
  const key = (c) => (c.finished ? 1e12 - (c.finishMs || 0) : totalProgress(track, c));
  const sorted = [...race.cars].sort((a, b) => key(b) - key(a));
  return sorted.indexOf(car) + 1;
}

function finishRace() {
  race.phase = 'finished';
  const player = race.player;
  if (!player.finished) {
    player.finished = true;
    player.finishMs = race.raceMs;
  }
  const pos = positionOf(player);
  const laps = race.lapTimes.length > 0 ? race.lapTimes : [player.lastLapMs || 0, player.bestLapMs || 0].filter(Boolean);
  const best = player.bestLapMs;
  try {
    const prev = Number(window.localStorage.getItem('dustline-best-lap') || 0);
    if (best && (!prev || best < prev)) window.localStorage.setItem('dustline-best-lap', String(best));
  } catch (e) { /* hosted site blocks storage; best lap just stays in memory */ }
  hud.showResults(pos, race.cars.length, laps, best);
  audio.beep(660, 0.2);
  audio.beep(880, 0.4, 0.2);
}

function addSkid(car, prevX, prevY) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const px = -fy;
  const py = fx;
  for (const side of [-9, 9]) {
    race.skids.push({
      x1: prevX + px * side, y1: prevY + py * side,
      x2: car.x + px * side, y2: car.y + py * side,
      alpha: 0.55,
    });
  }
  if (race.skids.length > 500) race.skids.splice(0, race.skids.length - 500);
}

function spawnParticles(type, x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 20 + Math.random() * 50;
    race.particles.push({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.5 + Math.random() * 0.7, maxLife: 1.2,
      color: type === 'sparks' ? '#ffd23f' : type === 'smoke' ? '#cfcfcf' : '#d9b380',
      size: type === 'sparks' ? 3 : 6 + Math.random() * 7,
    });
  }
  if (race.particles.length > 400) race.particles.splice(0, race.particles.length - 400);
}

function handleEvents(events) {
  for (const ev of events) {
    if (ev.type === 'lap' && ev.car.isPlayer) {
      race.lapTimes.push(ev.lapMs);
      if (ev.car.lap >= TRACK.laps) {
        finishRace();
      } else if (ev.car.lap === TRACK.laps - 1) {
        hud.flashMessage('FINAL LAP!');
        audio.beep(1040, 0.2);
      } else {
        hud.flashMessage(`LAP ${ev.car.lap + 1}/${TRACK.laps}`);
        audio.beep(880, 0.15);
      }
    } else if (ev.type === 'lap' && !ev.car.finished && ev.car.lap >= TRACK.laps) {
      ev.car.finished = true;
      ev.car.finishMs = race.raceMs;
    } else if (ev.type === 'dust') {
      spawnParticles('dust', ev.x, ev.y, ev.n);
    } else if (ev.type === 'sparks') {
      spawnParticles('sparks', ev.x, ev.y, ev.n);
    } else if (ev.type === 'scrape') {
      audio.scrape();
    } else if (ev.type === 'driftBoost') {
      hud.flashMessage('CLEAN EXIT +BOOST', 900);
    }
  }
}

function update(dt) {
  if (race.paused || race.staged) return;
  const nowMs = race.raceMs;

  if (race.phase === 'countdown') {
    race.countdownMs -= dt * 1000;
    const left = Math.ceil(race.countdownMs / 1000);
    if (race.countdownMs <= 0) {
      startRace();
    } else {
      const label = String(Math.max(1, left));
      hud.setCountdown(label);
      if (label !== update._lastCount) {
        update._lastCount = label;
        audio.beep(440, 0.15);
      }
    }
    return;
  }
  if (race.phase !== 'racing') return;

  race.raceMs += dt * 1000;
  const events = [];

  // Player.
  const player = race.player;
  const prevX = player.x;
  const prevY = player.y;
  stepCar(track, player, input, dt, race.raceMs, events);
  if (player.drifting && player.speed > 150) {
    addSkid(player, prevX, prevY);
    if (Math.random() < 0.6) spawnParticles('smoke', player.x - Math.cos(player.angle) * 20, player.y - Math.sin(player.angle) * 20, 1);
  }

  // Rivals.
  for (const car of race.cars) {
    if (car.isPlayer) continue;
    const cPrevX = car.x;
    const cPrevY = car.y;
    const aiInput = driveAi(track, car, player, dt);
    stepCar(track, car, aiInput, dt, race.raceMs, events);
    if (car.drifting && car.speed > 150) addSkid(car, cPrevX, cPrevY);
  }

  collideCars(race.cars, events);
  updateSlipstream(race.cars);
  handleEvents(events);

  // Particles age.
  for (const p of race.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  race.particles = race.particles.filter((p) => p.life > 0);
  for (const s of race.skids) s.alpha = Math.max(0.12, s.alpha - dt * 0.008);

  // Camera follows the player with a velocity lead; shake on a scrape.
  const t = race.cameraTarget || player;
  const lead = 0.22;
  const tx = t.x + t.vx * lead;
  const ty = t.y + t.vy * lead;
  race.camera.x += (tx - race.camera.x) * Math.min(1, dt * 5);
  race.camera.y += (ty - race.camera.y) * Math.min(1, dt * 5);
  race.camera.shake = Math.max(0, (player.scrape > 0 ? 7 : 0));
  if (player.scrape > 0) player.scrape -= 1;

  // HUD + engine sound.
  const pos = positionOf(player);
  hud.update(player, pos, race.cars.length, race.raceMs, race.cars);
  audio.update(player.speed, player.topSpeed, player.drifting, true);
}

function frame(ts) {
  const dt = Math.min(0.033, Math.max(0.001, (ts - race.lastTs) / 1000 || 0.016));
  race.lastTs = ts;

  if (input.restartPressed) {
    input.restartPressed = false;
    if (race.phase !== 'title') startCountdown();
  }
  if (input.pausePressed) {
    input.pausePressed = false;
    if (race.phase === 'racing' || race.phase === 'countdown') {
      race.paused = !race.paused;
      hud.showPause(race.paused);
    }
  }

  update(dt);

  renderer.render(ctx, {
    camera: race.camera,
    cars: race.cars,
    particles: race.particles,
    skids: race.skids,
    w: SHOTS.width,
    h: SHOTS.height,
    playerSpeed: race.player ? race.player.speed : 0,
    playerTop: race.player ? race.player.topSpeed : 540,
  });
  requestAnimationFrame(frame);
}

// ---- boot ----
const shot = parseShot();
if (shot) {
  // Staged screenshot mode: build the grid, stage the scene, freeze it.
  buildGrid();
  race.staged = true;
  hud.hideTitle();
  stageShot(race, shot.shot, shot.seed);
  // Staged scenes never simulate, so snap the camera onto the scene's
  // subject instead of leaving it on the grid.
  if (race.cameraTarget) {
    race.camera.x = race.cameraTarget.x;
    race.camera.y = race.cameraTarget.y;
  }
  if (shot.shot === 'start') {
    hud.setCountdown('2');
  } else if (shot.shot === 'finish') {
    const laps = [30120, 29880, 29540];
    race.player.lapTimes = laps;
    hud.showResults(1, 4, laps, 29540);
    hud.setCountdown('');
  } else {
    hud.setCountdown('');
  }
  if (race.player) {
    hud.update(race.player, shot.shot === 'race' ? 2 : shot.shot === 'finish' ? 1 : 4,
      race.cars.length, race.raceMs, race.cars);
  }
} else {
  buildGrid();
  hud.showTitle();
}
hud.onStart = () => {
  audio.init();
  audio.resume();
  startCountdown();
};
hud.onAgain = () => startCountdown();
requestAnimationFrame(frame);
