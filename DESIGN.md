# DUSTLINE GP — Sunset Coast Grand Prix

## Concept
A complete top-down 2D arcade racing game, original art, names and sounds,
built from scratch for the make.fun "best racing game" bounty. One memorable
closed circuit, four cars, three laps, and a race that stays close to the end.

## The track — Sunset Coast Circuit
A closed loop built from a Catmull-Rom spline through 13 control points
(~4,800 world units a lap). One screenshot must read as a racetrack, so the
shape is deliberately memorable:
- **Main straight** along the south edge with a checkered finish line and a
  start gantry with lights.
- **Turn 1 hairpin** — tight 180° at the east end; rewards braking early,
  punishes late braking with a run wide onto grass.
- **S-curves** — a flowing left-right-left sequence mid-circuit.
- **Carousel** — a fast, long sweeping bend in the north-west.
- **Chicane** — a quick left-right flick just before the final straight.

Rendered: dark asphalt with white edge lines, red/white curbs on the
corners, grass and sand runoff, palm trees, tyre stacks, grandstands along
the main straight, trackside banners. A minimap in the HUD corner shows the
track outline and the four car dots.

## The cars — told apart by silhouette AND colour
Player (amber) + 3 AI rivals (teal, crimson, violet). Car select on the title
screen — three cars that play differently, with stats shown:
- **Vortex GT** — grip, forgiving, lower top speed.
- **Comet S** — balanced all-rounder.
- **Falcon R** — highest top speed, twitchy steering, hardest to hold.

Each car is drawn with its own silhouette: GT wide with a low wing, Comet
sleek with a long nose, Falcon with a tall rear wing and side pods.

## The race
3 laps, 4 cars. HUD: LAP n/3 big, SPEED km/h big with a bar, POS n/4,
race timer, best lap, last lap, minimap. Countdown 3-2-1-GO with start
lights on the gantry. Finish: results screen with final position, lap
times, best lap, restart prompt.

## Depth (criterion 2)
- **Braking zones:** corners reward braking early; late braking runs wide
  onto grass and costs seconds.
- **Drift:** Space handbrake slides the car — smoke + persistent skid
  marks, and a small boost on a clean drift exit.
- **Off-track:** grass and sand slow the car hard and kick up dust puffs.
- **Slipstream:** tuck behind a rival for a speed boost, with a
  "SLIPSTREAM" indicator on screen.
- **AI:** rivals follow the racing line with lookahead, per-driver skill
  and aggression, and gentle rubber-banding so the field stays close for
  the whole race. Car-car bumps trade paint with scrape sparks.
- **Lap integrity:** four checkpoints per lap in order, so cutting the
  track cannot skip a lap. Position comes from total track progress.

## Feel (criterion 3)
Speed lines at high speed, screen shake on a scrape, skid marks that
persist, dust/smoke/spark particles, engine sound via WebAudio synth
(pitch follows speed), countdown beeps + GO. The start feels like a start:
lights on the gantry, revving, then GO.

## Controls
- Up / W — accelerate · Down / S — brake / reverse · Left / Right — steer
- Space — handbrake / drift · R — restart · P / Esc — pause
- Mouse — clickable menu buttons (car select, start, restart).

## Sound
WebAudio-synthesised only — engine hum, skid, scrape, beeps. No audio
files, no network, everything under game/.

## Structure (criterion 5)
One clear job per file, named for what it does:
- `game/src/config.js` — tuning (cars, track, physics numbers)
- `game/src/random.js` — seeded RNG (deterministic dressing + shots)
- `game/src/track.js` — centreline spline, geometry, checkpoints, lap logic
- `game/src/physics.js` — car movement, collisions, off-track
- `game/src/ai.js` — rival drivers (racing line, skill, rubber-banding)
- `game/src/audio.js` — WebAudio synth engine
- `game/src/input.js` — keyboard + mouse
- `game/src/render.js` — canvas: track, cars, particles, speed lines
- `game/src/hud.js` — HUD, title screen, results, minimap
- `game/src/shots.js` — `?shot=` staging for screenshots
- `game/src/main.js` — bootstrap + game loop
- `main.ts` (repo root) — copies game/ + screenshots/ to the output dir
  and writes dossier.json with the vendored make.fun library.

## Screenshots (first by name is the cover)
1. `1-race.jpg` — cover: pack racing through the hairpin, full HUD.
2. `2-start.jpg` — grid + countdown lights on the gantry.
3. `3-drift.jpg` — drifting through the S-curves, skid marks + smoke.
4. `4-finish.jpg` — crossing the finish line / results screen.
