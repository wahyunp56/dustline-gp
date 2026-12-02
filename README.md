# DUSTLINE GP — Sunset Coast Grand Prix

A complete top-down 2D arcade racing game for the make.fun "best racing
game" bounty. Original track, cars, art and sounds — nothing copied.

## Play

Serve `game/` with any static server, then open it in a desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

Or: `python3 -m http.server --directory game 8080`.

## The race

3 laps, 4 cars, on the Sunset Coast Circuit: a main straight with a
checkered finish line and start gantry, a tight Turn 1 hairpin, flowing
S-curves, a fast carousel and a chicane before the final straight.

Pick your car on the title screen — Vortex GT (grip), Comet S (balanced),
Falcon R (top speed) — then race 3 AI rivals. Brake early for the
hairpin, drift the S-curves with Space, tuck behind a rival for
slipstream, and mind the grass: it slows you hard.

## Controls

- **Up / W** — accelerate · **Down / S** — brake / reverse
- **Left / Right** — steer · **Space** — handbrake / drift
- **R** — restart · **P / Esc** — pause
- Mouse — car select, start, restart buttons.

## Files

- `game/index.html` + `game/style.css` — the page and its HUD styling
- `game/src/config.js` — tuning (cars, track, physics numbers)
- `game/src/random.js` — seeded RNG (deterministic dressing + shots)
- `game/src/track.js` — centreline spline, checkpoints, lap logic
- `game/src/physics.js` — car movement, collisions, off-track
- `game/src/ai.js` — rival drivers (racing line, skill, rubber-banding)
- `game/src/audio.js` — WebAudio synth engine (no audio files)
- `game/src/input.js` — keyboard + mouse
- `game/src/render.js` — canvas: track, cars, particles
- `game/src/hud.js` — HUD, title screen, results, minimap
- `game/src/shots.js` — `?shot=` staging for screenshots
- `game/src/main.js` — bootstrap + game loop
- `main.ts` — the entry program (copies game/ + screenshots/ to the
  output dir and writes dossier.json)

No network requests, no build step, no files outside `game/`.

## License

MIT — see `LICENSE`.
