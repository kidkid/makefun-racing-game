// Every tuning number and colour for Meadow Ring GP, in one place. The race is drawn on a
// fixed 1280x720 logical field; the renderer scales it to the window, so no rule below depends
// on the screen size. Speeds are in field units per second; the HUD shows speed * KMH_SCALE.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** 3 laps decide the race. */
export const LAPS = 3;

/** One field unit per second reads as this many km/h on the speedometer. */
export const KMH_SCALE = 0.9;

/** Half the asphalt width; beyond it is grass, then the wall at ROAD_HALF + RUNOFF. */
export const ROAD_HALF = 30;
export const RUNOFF = 34;

/** How hard a corner shoves a car outward: lateral accel = curvature * speed^2 * PUSH. */
export const CORNER_PUSH = 0.10;
/** Lateral speed a full steering lock can add per second, scaled by speed. */
export const STEER_POWER = 430;
/** How fast lateral speed bleeds away (grip); oiled cars grip far less. */
export const GRIP = 3.4;
export const OIL_GRIP = 1.1;
/** The steepest drift angle the car body is drawn at, in radians. */
export const MAX_DRIFT = 0.55;

export const PLAYER = {
  maxSpeed: 300,
  accel: 265,
  brake: 720,
  drag: 42,
  /** Off the asphalt the car is dragged down to this share of its top speed. */
  offroadFactor: 0.55,
};

export const NITRO = {
  duration: 2.5,
  speedFactor: 1.32,
  accelFactor: 1.7,
  respawn: 6,
};

export const OIL = {
  radius: 22,
  slowFactor: 0.55,
  wobble: 170,
  effect: 1.0,
  cooldown: 2.5,
};

export const PICKUP_RADIUS = 26;

/** The six-car field. The player starts last and fights through; each rival has its own
 *  top speed, colour, silhouette and a rubber band that keeps the pack close. */
export const DRIVERS = [
  { name: 'YOU', color: '#ff5a1f', roof: '#ffd23f', number: '7', isPlayer: true, maxSpeed: 300, accel: 265, length: 27 },
  { name: 'MARA', color: '#2f7bff', roof: '#bfe0ff', number: '12', maxSpeed: 288, accel: 248, length: 27 },
  { name: 'KIP', color: '#22c55e', roof: '#d8ffd8', number: '23', maxSpeed: 283, accel: 244, length: 25 },
  { name: 'JUNO', color: '#e83e8c', roof: '#ffd6ea', number: '44', maxSpeed: 278, accel: 240, length: 27 },
  { name: 'BEX', color: '#8b5cf6', roof: '#e3d9ff', number: '5', maxSpeed: 274, accel: 238, length: 25 },
  { name: 'OTTO', color: '#f5b301', roof: '#fff3c4', number: '88', maxSpeed: 269, accel: 236, length: 29 },
];

/** Seconds a count lasts; the cars sit on the grid while the lights count down. */
export const COUNTDOWN = 3;

export const PALETTE = {
  backdrop: '#17301a',
  grassA: '#4c8a3f',
  grassB: '#458238',
  asphalt: '#3a3d42',
  asphaltEdge: '#e8e8e8',
  centreDash: '#f5c518',
  curbRed: '#d63a2f',
  curbWhite: '#f2f2f2',
  runoff: '#6b7c5e',
  tree: '#2e6b2a',
  treeDark: '#245420',
  stand: '#8a5a2b',
  standRoof: '#c94f43',
  tire: '#1c1e22',
  panel: '#101820',
  panelEdge: '#2c3e50',
  text: '#f4f7f5',
  muted: '#aebfc0',
  gold: '#f5c518',
  nitro: '#37c8ff',
  oil: '#141210',
  minimap: 'rgba(8, 14, 10, 0.72)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best race is kept between visits (this browser only). */
export const BEST_KEY = 'meadow-ring-gp.best';
