// track.js — Sunset Coast Circuit: a closed Catmull-Rom centreline, sampled
// into a dense polyline, plus checkpoints and lap logic. Everything else
// (physics, AI, rendering) asks this module where the road is.

import { TRACK } from './config.js';
import { makeRng, rangeRng } from './random.js';

// Catmull-Rom interpolation of one segment, t in [0, 1).
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
    (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
    (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
    (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
    (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

export function buildTrack(seed = 1) {
  const pts = TRACK.points;
  const n = pts.length;
  const per = Math.max(1, Math.floor(TRACK.samples / n));
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < per; j++) raw.push(catmullRom(p0, p1, p2, p3, j / per));
  }
  // Resample to even arc-length spacing so progress == distance.
  const samples = resampleEven(raw, TRACK.samples);
  const count = samples.length;
  const cum = new Array(count + 1).fill(0);
  for (let i = 1; i <= count; i++) {
    const a = samples[i - 1];
    const b = samples[i % count];
    cum[i] = cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[count];
  // Tangent + normal per sample.
  const tangents = samples.map((_, i) => {
    const a = samples[(i - 1 + count) % count];
    const b = samples[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const m = Math.hypot(dx, dy) || 1;
    return [dx / m, dy / m];
  });
  const normals = tangents.map(([tx, ty]) => [-ty, tx]);

  // Curvature per sample (how sharply the road turns) — used for curbs,
  // brake zones and AI speed targets.
  const curvature = samples.map((_, i) => {
    const a = tangents[(i - 6 + count) % count];
    const b = tangents[(i + 6) % count];
    const dot = Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1]));
    return Math.acos(dot); // radians of heading change over the window
  });

  const track = {
    samples, tangents, normals, curvature, cum, length, count,
    halfWidth: TRACK.halfWidth,
    // Start line sits on the main straight (south edge): the sample whose
    // point is closest to x=950 on the straight, heading east.
    startIndex: findStartIndex(samples, tangents),
    dressing: buildDressing(samples, normals, curvature, seed),
  };
  track.checkpoints = [0.25, 0.5, 0.75].map((f) => Math.floor(f * count));
  return track;
}

function findStartIndex(samples, tangents) {
  let best = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < samples.length; i++) {
    const [x, y] = samples[i];
    const [tx] = tangents[i];
    // Prefer the south straight (y large), heading east (tx near +1).
    const score = y * 0.5 + tx * 400 - Math.abs(x - 950) * 0.2;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
}

function resampleEven(raw, count) {
  // Walk the raw polyline and drop `count` evenly spaced points.
  const segLen = [];
  let total = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLen.push(d);
    total += d;
  }
  const step = total / count;
  const out = [];
  let seg = 0;
  let segStart = 0;
  for (let k = 0; k < count; k++) {
    const target = k * step;
    while (segStart + segLen[seg] < target) {
      segStart += segLen[seg];
      seg = (seg + 1) % raw.length;
    }
    const a = raw[seg];
    const b = raw[(seg + 1) % raw.length];
    const f = segLen[seg] === 0 ? 0 : (target - segStart) / segLen[seg];
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}

// Seeded trackside dressing: palms, tyre stacks, grandstands, banners.
// Every item is placed off the asphalt (offset from the centreline) so
// nothing ever sits on the road.
function buildDressing(samples, normals, curvature, seed) {
  const rng = makeRng(seed);
  const palms = [];
  const tyres = [];
  const banners = [];
  const count = samples.length;
  for (let i = 0; i < count; i += 3) {
    const r = rng();
    const [x, y] = samples[i];
    const [nx, ny] = normals[i];
    const side = rng() < 0.5 ? -1 : 1;
    if (r < 0.16) {
      const d = rangeRng(rng, 110, 260);
      palms.push({ x: x + nx * side * d, y: y + ny * side * d, s: rangeRng(rng, 0.8, 1.3), lean: rangeRng(rng, -0.2, 0.2) });
    } else if (r < 0.21 && curvature[i] > 0.12) {
      // Tyre stacks guard the outside of corners.
      const d = TRACK.halfWidth + 26;
      tyres.push({ x: x + nx * d, y: y + ny * d, s: rangeRng(rng, 0.9, 1.2) });
    }
  }
  // Grandstands along the main straight (south side, y larger).
  for (let k = 0; k < 5; k++) {
    banners.push({ x: 480 + k * 260, y: 1520, text: ['DUSTLINE', 'SUNSET GP', 'VORTEX', 'COMET', 'FALCON'][k] });
  }
  return { palms, tyres, banners };
}

// ---- queries used by physics, AI and rendering ----

// Nearest centreline sample to (x, y), searching a window around `hint`
// (the car's last known index) so it stays O(window), not O(track).
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  const window = 48;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % count) + count) % count;
    const dx = samples[i][0] - x;
    const dy = samples[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

// Signed lateral offset from the centreline (+ = left of travel direction).
export function lateralOffset(track, index, x, y) {
  const [sx, sy] = track.samples[index];
  const [nx, ny] = track.normals[index];
  return (x - sx) * nx + (y - sy) * ny;
}

// Progress of a sample index measured from the start line, in units.
export function progressAt(track, index) {
  const rel = (index - track.startIndex + track.count) % track.count;
  return (rel / track.count) * track.length;
}

// Advance the lap/checkpoint state for a car that just moved.
// Returns 'lap' when a lap is completed, 'checkpoint' when one is passed.
export function advanceLap(track, car) {
  const idx = car.sampleIndex;
  const rel = (idx - track.startIndex + track.count) % track.count;
  const prevRel = (car.prevSampleIndex - track.startIndex + track.count) % track.count;
  // Crossed the start line forward (wrapped from near-end to near-start).
  if (prevRel > track.count * 0.9 && rel < track.count * 0.1) {
    car.crossedStart = true;
    if (car.nextCheckpoint >= track.checkpoints.length) {
      car.nextCheckpoint = 0;
      car.lap += 1;
      return 'lap';
    }
    // Cut the track: crossed the line without the checkpoints.
    car.nextCheckpoint = 0;
    return null;
  }
  const cp = track.checkpoints[car.nextCheckpoint];
  if (cp !== undefined) {
    const cpRel = (cp - track.startIndex + track.count) % track.count;
    const crossed = prevRel < cpRel && rel >= cpRel;
    if (crossed) {
      car.nextCheckpoint += 1;
      return 'checkpoint';
    }
  }
  return null;
}

// Total race progress (lap * length + distance along lap) for ranking.
// A car still behind the start line at the green light counts negative
// progress, so the grid order ranks correctly instead of reading the
// backmarker as nearly a lap ahead.
export function totalProgress(track, car) {
  const along = progressAt(track, car.sampleIndex);
  if (!car.crossedStart && car.lap === 0 && along > track.length * 0.5) {
    return along - track.length;
  }
  return car.lap * track.length + along;
}

// Point on the centreline `ahead` units in front of sample `index`.
export function pointAhead(track, index, ahead) {
  const step = track.length / track.count;
  const jump = Math.round(ahead / step);
  return track.samples[(index + jump) % track.count];
}

// Sharpest curvature in the next `ahead` units — the AI brakes for it.
export function maxCurvatureAhead(track, index, ahead) {
  const step = track.length / track.count;
  const jump = Math.max(1, Math.round(ahead / step));
  let m = 0;
  for (let k = 0; k <= jump; k++) {
    m = Math.max(m, track.curvature[(index + k) % track.count]);
  }
  return m;
}
