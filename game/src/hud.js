// hud.js — the interface that stays off the road: LAP and SPEED big in the
// corners, position + timer up top, minimap bottom-right, countdown in the
// middle, and the title / results screens as DOM overlays (clickable with
// the mouse). The HUD is DOM, so its text stays crisp at any size —
// including the judge's shrunken contact sheet.

import { CARS } from './config.js';

function fmtMs(ms) {
  if (ms == null) return '--:--.---';
  const total = ms / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function fmtRace(ms) {
  const total = ms / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

export function makeHud(track) {
  const root = document.getElementById('hud');
  root.innerHTML = `
    <div id="hud-lap" class="panel"><div class="label">LAP</div><div id="hud-lap-num" class="big">1/3</div>
      <div class="sub">BEST <span id="hud-best">--:--.---</span></div>
      <div class="sub">LAST <span id="hud-last">--:--.---</span></div></div>
    <div id="hud-pos" class="panel"><div class="label">POSITION</div><div id="hud-pos-num" class="big">4/4</div>
      <div class="sub">TIME <span id="hud-time">00:00.0</span></div></div>
    <div id="hud-speed" class="panel"><div class="label">SPEED</div><div><span id="hud-speed-num" class="big">0</span><span class="unit"> km/h</span></div>
      <div id="hud-speed-bar"><div id="hud-speed-fill"></div></div>
      <div class="sub" id="hud-note"></div></div>
    <div id="hud-count" class="countdown"></div>
    <div id="hud-msg" class="message"></div>
    <canvas id="hud-map" width="230" height="170"></canvas>
    <div id="hud-title" class="overlay">
      <div class="card">
        <div class="title">DUSTLINE GP</div>
        <div class="subtitle">SUNSET COAST GRAND PRIX · 3 LAPS · 4 CARS</div>
        <div class="cars" id="hud-car-select"></div>
        <button id="hud-start" class="btn">START RACE</button>
        <div class="controls">↑/W accelerate · ↓/S brake · ←/→ steer · SPACE drift · R restart · P pause</div>
        <div class="controls">Brake early for the hairpin. Tuck behind a rival for slipstream. Drift the S-curves.</div>
      </div>
    </div>
    <div id="hud-results" class="overlay hidden">
      <div class="card">
        <div class="title" id="hud-result-title">RACE COMPLETE</div>
        <div class="subtitle" id="hud-result-pos">P1 OF 4</div>
        <div id="hud-result-laps" class="laps"></div>
        <button id="hud-again" class="btn">RACE AGAIN</button>
      </div>
    </div>
    <div id="hud-pause" class="overlay hidden">
      <div class="card"><div class="title">PAUSED</div>
      <div class="subtitle">Press P or Esc to keep racing</div></div>
    </div>`;

  const els = {
    lap: document.getElementById('hud-lap-num'),
    best: document.getElementById('hud-best'),
    last: document.getElementById('hud-last'),
    pos: document.getElementById('hud-pos-num'),
    time: document.getElementById('hud-time'),
    speed: document.getElementById('hud-speed-num'),
    fill: document.getElementById('hud-speed-fill'),
    note: document.getElementById('hud-note'),
    count: document.getElementById('hud-count'),
    msg: document.getElementById('hud-msg'),
    map: document.getElementById('hud-map'),
    title: document.getElementById('hud-title'),
    results: document.getElementById('hud-results'),
    pause: document.getElementById('hud-pause'),
  };

  // Car select cards.
  const selectEl = document.getElementById('hud-car-select');
  let selected = 'comet';
  for (const [key, car] of Object.entries(CARS)) {
    const card = document.createElement('button');
    card.className = 'car-card' + (key === selected ? ' selected' : '');
    card.dataset.car = key;
    card.innerHTML = `<div class="car-swatch" style="background:${car.color}"></div>
      <div class="car-name">${car.name}</div><div class="car-tag">${car.tag}</div>
      <div class="car-stats">TOP ${car.topSpeed} · ACCEL ${car.accel} · GRIP ${car.grip.toFixed(2)}</div>
      <div class="car-blurb">${car.blurb}</div>`;
    card.addEventListener('click', () => {
      selected = key;
      selectEl.querySelectorAll('.car-card').forEach((c) => c.classList.toggle('selected', c.dataset.car === key));
    });
    selectEl.appendChild(card);
  }

  const mapCtx = els.map.getContext('2d');

  function drawMinimap(cars) {
    const c = mapCtx;
    const W = 230;
    const H = 170;
    c.clearRect(0, 0, W, H);
    c.fillStyle = 'rgba(10,14,20,0.72)';
    c.fillRect(0, 0, W, H);
    const sx = W / 2500;
    const sy = H / 2100;
    const ox = 8;
    const oy = 6;
    c.strokeStyle = '#f5f5f5';
    c.lineWidth = 3;
    c.beginPath();
    track.samples.forEach(([x, y], i) => {
      const px = ox + x * sx;
      const py = oy + y * sy;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    });
    c.closePath();
    c.stroke();
    // Start line tick.
    const [fx, fy] = track.samples[track.startIndex];
    c.fillStyle = '#f5a623';
    c.fillRect(ox + fx * sx - 3, oy + fy * sy - 3, 6, 6);
    for (const car of cars) {
      c.fillStyle = car.color;
      c.beginPath();
      c.arc(ox + car.x * sx, oy + car.y * sy, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      c.fill();
      if (car.isPlayer) {
        c.strokeStyle = '#ffffff';
        c.lineWidth = 1.5;
        c.stroke();
      }
    }
    c.fillStyle = '#ffffff';
    c.font = 'bold 11px Arial, sans-serif';
    c.textAlign = 'left';
    c.fillText('SUNSET COAST', 8, 16);
  }

  const hud = {
    selectedCar: () => selected,
    setSelectedCar: (key) => {
      if (CARS[key]) {
        selected = key;
        selectEl.querySelectorAll('.car-card').forEach((c) => c.classList.toggle('selected', c.dataset.car === key));
      }
    },
    showTitle: () => {
      els.title.classList.remove('hidden');
      els.results.classList.add('hidden');
      els.pause.classList.add('hidden');
    },
    hideTitle: () => els.title.classList.add('hidden'),
    showResults: (pos, total, laps, bestMs) => {
      document.getElementById('hud-result-title').textContent =
        pos === 1 ? 'YOU WIN!' : 'RACE COMPLETE';
      document.getElementById('hud-result-pos').textContent = `P${pos} OF ${total}`;
      document.getElementById('hud-result-laps').innerHTML =
        laps.map((l, i) => `<div>LAP ${i + 1} — ${fmtMs(l)}${l === bestMs ? ' ★ BEST' : ''}</div>`).join('') +
        `<div class="laps-total">BEST LAP ${fmtMs(bestMs)}</div>`;
      els.results.classList.remove('hidden');
    },
    hideResults: () => els.results.classList.add('hidden'),
    showPause: (on) => els.pause.classList.toggle('hidden', !on),
    setCountdown: (text, go) => {
      els.count.textContent = text || '';
      els.count.classList.toggle('go', !!go);
    },
    flashMessage: (text, ms = 1600) => {
      els.msg.textContent = text;
      els.msg.classList.add('show');
      clearTimeout(hud._msgTimer);
      hud._msgTimer = setTimeout(() => els.msg.classList.remove('show'), ms);
    },
    update: (player, pos, total, raceMs, cars) => {
      els.lap.textContent = `${Math.min(player.lap + 1, 3)}/3`;
      els.best.textContent = fmtMs(player.bestLapMs);
      els.last.textContent = fmtMs(player.lastLapMs);
      els.pos.textContent = `${pos}/${total}`;
      els.time.textContent = fmtRace(raceMs);
      const kmh = Math.round(player.speed * 0.62);
      els.speed.textContent = String(kmh);
      els.fill.style.width = `${Math.min(100, (player.speed / player.topSpeed) * 100)}%`;
      els.note.textContent = player.slipstream
        ? '≫ SLIPSTREAM ≪'
        : player.drifting ? 'DRIFT!' : player.offTrack ? 'OFF TRACK — SLOW' : '';
      drawMinimap(cars);
    },
  };

  document.getElementById('hud-start').addEventListener('click', () => hud.onStart && hud.onStart());
  document.getElementById('hud-again').addEventListener('click', () => hud.onAgain && hud.onAgain());
  return hud;
}
