// render.js — every pixel of the race: grass, sand runoff, asphalt, curbs,
// the checkered finish line, gantry, palms, tyre stacks, grandstands,
// skid marks, particles, the four cars (each with its own silhouette),
// speed lines and screen shake. Camera is a follow-cam on the player.

import { makeRng, rangeRng } from './random.js';
import { TRACK } from './config.js';

export function createRenderer(track) {
  // Deterministic grass patches so the infield is not a flat green slab.
  const rng = makeRng(99);
  const patches = [];
  for (let i = 0; i < 90; i++) {
    patches.push({
      x: rangeRng(rng, 0, 2400), y: rangeRng(rng, 0, 2000),
      rx: rangeRng(rng, 60, 220), ry: rangeRng(rng, 40, 140),
      c: rng() < 0.5 ? '#5c8a3c' : '#6f9c46',
    });
  }
  const speckles = [];
  for (let i = 0; i < 500; i++) {
    speckles.push({ x: rangeRng(rng, 0, 2400), y: rangeRng(rng, 0, 2000), r: rangeRng(rng, 1, 2.5) });
  }

  function edgePoints(side) {
    const pts = [];
    for (let i = 0; i < track.count; i++) {
      const [x, y] = track.samples[i];
      const [nx, ny] = track.normals[i];
      pts.push([x + nx * side * track.halfWidth, y + ny * side * track.halfWidth]);
    }
    return pts;
  }

  function strokePolyline(ctx, pts, close) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (close) ctx.closePath();
    ctx.stroke();
  }

  function drawTrack(ctx) {
    const s = track.samples;
    // Grass base + patches + speckles (oversized so the camera never
    // sees past the edge of the world).
    ctx.fillStyle = '#67984a';
    ctx.fillRect(-600, -600, 3600, 3200);
    for (const p of patches) {
      ctx.fillStyle = p.c;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#4e7a35';
    for (const sp of speckles) {
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Sand runoff ring, then asphalt.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#d9b380';
    ctx.lineWidth = (track.halfWidth + 20) * 2;
    strokePolyline(ctx, s, true);
    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = track.halfWidth * 2;
    strokePolyline(ctx, s, true);
    // Subtle asphalt tone variation: a lighter inner stroke.
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = track.halfWidth * 2 - 18;
    strokePolyline(ctx, s, true);

    // White edge lines.
    ctx.strokeStyle = '#f2f2f2';
    ctx.lineWidth = 3;
    strokePolyline(ctx, edgePoints(1), true);
    strokePolyline(ctx, edgePoints(-1), true);

    // Red/white curbs on the corners: each corner's edge is stroked as a
    // continuous polyline in alternating colour blocks. Only the OUTSIDE
    // edge gets curbs — on a tight bend the inside edge folds back on
    // itself and the blocks pile into a triangle. The outside edge is the
    // longer of the two edge polylines over the corner.
    let i = 0;
    while (i < track.count) {
      if (track.curvature[i] < 0.10) { i++; continue; }
      const runStart = i;
      while (i < track.count && track.curvature[i] >= 0.10) i++;
      const runEnd = i;
      const edgeLen = (side) => {
        let len = 0;
        let prev = edgePointsAt(side, runStart);
        for (let k = runStart + 1; k <= runEnd; k++) {
          const p = edgePointsAt(side, k % track.count);
          len += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
          prev = p;
        }
        return len;
      };
      const side = edgeLen(1) >= edgeLen(-1) ? 1 : -1;
      for (let b = runStart; b < runEnd; b += 6) {
        const blockEnd = Math.min(runEnd, b + 6);
        const pts = [];
        for (let k = b; k <= blockEnd; k++) pts.push(edgePointsAt(side, k % track.count));
        ctx.strokeStyle = (Math.floor(b / 6) % 2 === 0) ? '#e63b4e' : '#f5f5f5';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.stroke();
      }
    }

    drawFinishLine(ctx);
    drawGantry(ctx);
    drawDressing(ctx);
  }

  function edgePointsAt(side, i) {
    const [x, y] = track.samples[i];
    const [nx, ny] = track.normals[i];
    return [x + nx * side * (track.halfWidth - 2), y + ny * side * (track.halfWidth - 2)];
  }

  function drawFinishLine(ctx) {
    const i = track.startIndex;
    const [x, y] = track.samples[i];
    const [tx, ty] = track.tangents[i];
    const [nx, ny] = track.normals[i];
    const cols = 8;
    const rows = 2;
    const cellW = (track.halfWidth * 2) / cols;
    const cellH = 14;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(ty, tx));
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        ctx.fillStyle = (c + r) % 2 === 0 ? '#111111' : '#ffffff';
        ctx.fillRect(-track.halfWidth + c * cellW, -cellH + r * cellH, cellW, cellH);
      }
    }
    ctx.restore();
  }

  function drawGantry(ctx) {
    const i = track.startIndex;
    const [x, y] = track.samples[i];
    const [tx, ty] = track.tangents[i];
    const [nx, ny] = track.normals[i];
    const hw = track.halfWidth + 14;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.atan2(ty, tx));
    // Posts + beam across the track, start lights in the middle.
    ctx.fillStyle = '#222831';
    ctx.fillRect(-4, -hw - 10, 8, 14);
    ctx.fillRect(-4, hw - 4, 8, 14);
    ctx.fillStyle = '#2a2e36';
    ctx.fillRect(-5, -hw - 10, 10, hw * 2 + 20);
    ctx.fillStyle = '#f5a623';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('DUSTLINE GP', 0, -hw - 22);
    ctx.restore();
  }

  function drawDressing(ctx) {
    // Grandstands + banners along the main straight.
    for (const b of track.dressing.banners) {
      ctx.fillStyle = '#2b2f38';
      ctx.fillRect(b.x - 110, b.y - 26, 220, 52);
      ctx.fillStyle = '#f5a623';
      ctx.fillRect(b.x - 110, b.y - 26, 220, 8);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(b.text, b.x, b.y + 6);
    }
    // Tyre stacks guarding the corners.
    for (const t of track.dressing.tyres) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(t.s, t.s);
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = k % 2 === 0 ? '#1c1e22' : '#e63b4e';
        ctx.beginPath();
        ctx.arc(k * 4 - 4, k * 3 - 3, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#f5f5f5';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();
    }
    // Palm trees.
    for (const p of track.dressing.palms) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.lean);
      ctx.scale(p.s, p.s);
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -22);
      ctx.stroke();
      ctx.fillStyle = '#2f7d32';
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(Math.cos(a) * 12, -22 + Math.sin(a) * 7, 13, 5, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#8d5a2b';
      ctx.beginPath();
      ctx.arc(0, -20, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawSkids(ctx, skids) {
    ctx.lineCap = 'round';
    for (const s of skids) {
      ctx.strokeStyle = `rgba(20,20,22,${s.alpha})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  }

  function drawParticles(ctx, particles) {
    for (const p of particles) {
      const a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a * 0.8;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 + (1 - a) * 1.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // One car, drawn top-down, facing +x before rotation. Silhouette differs
  // by body type: GT wide with a low wing, Comet sleek long nose, Falcon
  // tall wing + side pods. Colour + silhouette tell the cars apart.
  function drawCar(ctx, car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Soft shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.30)';
    ctx.beginPath();
    ctx.ellipse(2, 3, 24, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wheels.
    ctx.fillStyle = '#141414';
    const wheelY = car.body === 'gt' ? 13 : 12;
    for (const [wx, wy] of [[-14, -wheelY], [14, -wheelY], [-14, wheelY], [14, wheelY]]) {
      ctx.fillRect(wx - 6, wy - 4, 12, 8);
    }
    // Body.
    ctx.fillStyle = car.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (car.body === 'falcon') {
      // Tall rear wing + side pods.
      ctx.moveTo(-22, -11);
      ctx.lineTo(8, -13);
      ctx.lineTo(22, -8);
      ctx.lineTo(24, 0);
      ctx.lineTo(22, 8);
      ctx.lineTo(8, 13);
      ctx.lineTo(-22, 11);
      ctx.closePath();
    } else if (car.body === 'gt') {
      // Wide, blunt nose.
      ctx.moveTo(-20, -13);
      ctx.lineTo(16, -13);
      ctx.quadraticCurveTo(24, -8, 24, 0);
      ctx.quadraticCurveTo(24, 8, 16, 13);
      ctx.lineTo(-20, 13);
      ctx.closePath();
    } else {
      // Comet: sleek, long nose.
      ctx.moveTo(-20, -10);
      ctx.lineTo(10, -12);
      ctx.quadraticCurveTo(26, -5, 27, 0);
      ctx.quadraticCurveTo(26, 5, 10, 12);
      ctx.lineTo(-20, 10);
      ctx.closePath();
    }
    ctx.fill();
    ctx.stroke();
    // Nose stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(14, -3, 8, 6);
    // Cockpit.
    ctx.fillStyle = '#101418';
    ctx.beginPath();
    ctx.ellipse(-2, 0, 9, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Rear wing.
    ctx.fillStyle = car.body === 'falcon' ? '#111111' : 'rgba(0,0,0,0.55)';
    if (car.body === 'falcon') ctx.fillRect(-26, -16, 5, 32);
    else ctx.fillRect(-24, -13, 5, 26);
    // Player marker: a white ring so the player's car is findable at once.
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 30, 19, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Slipstream glow when the car is in the tow.
    if (car.slipstream) {
      ctx.strokeStyle = 'rgba(120,220,255,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 34, 22, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSpeedLines(ctx, speed, topSpeed, w, h) {
    if (speed < topSpeed * 0.72) return;
    const f = (speed / topSpeed - 0.72) / 0.28;
    ctx.strokeStyle = `rgba(255,255,255,${0.35 * f})`;
    ctx.lineWidth = 2;
    const cx = w / 2;
    const cy = h / 2;
    const rngLines = makeRng(1234);
    for (let i = 0; i < 14; i++) {
      const a = rngLines() * Math.PI * 2;
      const r0 = Math.min(w, h) * 0.42;
      const r1 = r0 + 40 + rngLines() * 90 * f;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }
  }

  function render(ctx, view) {
    const { camera, cars, particles, skids, w, h } = view;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    // Sky/sand backdrop beyond the world edge: grass, so the frame never
    // shows a bare band at the circuit's edge.
    ctx.fillStyle = '#67984a';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    ctx.scale(camera.zoom, camera.zoom);
    const shake = camera.shake > 0 ? camera.shake : 0;
    const shx = shake ? (Math.random() - 0.5) * shake : 0;
    const shy = shake ? (Math.random() - 0.5) * shake : 0;
    ctx.translate(-camera.x + shx, -camera.y + shy);
    drawTrack(ctx);
    drawSkids(ctx, skids);
    drawParticles(ctx, particles);
    // Draw rivals first, player last so the player is never hidden.
    const sorted = [...cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of sorted) drawCar(ctx, car);
    ctx.restore();
    drawSpeedLines(ctx, view.playerSpeed || 0, view.playerTop || 540, w, h);
  }

  return { render, drawCar };
}
