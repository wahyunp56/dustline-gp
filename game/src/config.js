// config.js — every tuning number for DUSTLINE GP lives here, so a balance
// change is one edit in one place. Speeds are world units per second;
// 1 world unit = 1 screen pixel at zoom 1. The track is ~4,800 units a lap,
// so top speed ~540 u/s gives ~30 s laps with the corners.

export const WORLD = { width: 2400, height: 2000 };

export const TRACK = {
  // Closed-loop control points (Catmull-Rom) for Sunset Coast Circuit.
  // Main straight along the south edge, hairpin east, S-curves centre,
  // carousel north-west, chicane before the final straight.
  points: [
    [400, 1420], [1500, 1400], [1900, 1320], [2080, 1050],
    [1920, 780], [1600, 720], [1400, 900], [1150, 720],
    [850, 820], [700, 600], [420, 680], [330, 1000],
    [300, 1250],
  ],
  samples: 720, // centreline samples around the loop
  halfWidth: 58, // asphalt half-width (world units)
  curbWidth: 12,
  laps: 3,
};

export const CARS = {
  // Three selectable cars that play differently. accel/brake in u/s^2,
  // topSpeed in u/s, grip scales lateral friction, steer scales turn rate.
  vortex: {
    name: 'Vortex GT', tag: 'GRIP · FORGIVING', color: '#f5a623',
    accel: 400, brake: 760, topSpeed: 500, grip: 1.15, steer: 2.55,
    body: 'gt', blurb: 'Planted. Forgiving in the hairpin.',
  },
  comet: {
    name: 'Comet S', tag: 'BALANCED', color: '#f5a623',
    accel: 440, brake: 760, topSpeed: 530, grip: 1.0, steer: 2.75,
    body: 'comet', blurb: 'The all-rounder. Quick everywhere.',
  },
  falcon: {
    name: 'Falcon R', tag: 'TOP SPEED · TWITCHY', color: '#f5a623',
    accel: 470, brake: 720, topSpeed: 565, grip: 0.88, steer: 3.0,
    body: 'falcon', blurb: 'Fastest on the straight. Wild in corners.',
  },
};

export const RIVALS = [
  { name: 'TEAL', color: '#19c2b8', body: 'comet', skill: 0.97, aggression: 0.55, topSpeed: 512 },
  { name: 'CRIMSON', color: '#e63b4e', body: 'gt', skill: 0.93, aggression: 0.8, topSpeed: 500 },
  { name: 'VIOLET', color: '#8b5cf6', body: 'falcon', skill: 0.99, aggression: 0.4, topSpeed: 522 },
];

export const PHYSICS = {
  reverseMax: 150,
  steerSpeedFactor: 0.55, // steering authority falls as speed rises
  lateralGrip: 6.5, // per second, how fast sideways velocity is killed
  driftGrip: 2.2, // lateral grip while the handbrake is held
  driftTurnBoost: 1.45, // extra turn rate while drifting
  driftExitBoost: 26, // u/s bonus on a clean drift exit
  offTrackDrag: 2.6, // extra decel per second on grass/sand
  offTrackTop: 0.55, // top-speed fraction off the asphalt
  carBounce: 0.45, // how much speed survives a car-car bump
  rubberBand: 420, // progress gap (units) before AI speed adjusts
  rubberBandFactor: 0.06,
  slipstreamRange: 150, // px behind a rival to catch the tow
  slipstreamBoost: 1.09, // top-speed multiplier in the tow
};

export const SHOTS = {
  width: 1280,
  height: 720,
  cameraZoom: 0.92,
};
