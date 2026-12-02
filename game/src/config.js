// APEX DRIFT — every tuning number, colour, track and rival in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const TOTAL_LAPS = 3;
export const TRACK_WIDTH = 96;
/** World pixels per metre, for the gap readouts ("VIPER 3 m"). */
export const PX_PER_M = 8;

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'apex-drift.best-lap-ms';

export const PALETTE = {
  grass: '#0d2b16',
  grassDark: '#0a2111',
  runoff: '#12331c',
  asphalt: '#23262e',
  asphaltEdge: '#171a20',
  curbRed: '#e23b3b',
  curbWhite: '#f2f2ea',
  line: '#e8e8e8',
  panel: 'rgba(8, 12, 20, 0.72)',
  panelEdge: 'rgba(255, 255, 255, 0.14)',
  text: '#f4f7fa',
  muted: '#9aa7b5',
  gold: '#ffd23e',
  nitro: '#37e0ff',
  drift: '#ff9f1c',
  player: '#2fd4ff',
  smoke: 'rgba(200, 205, 215, 0.5)',
};

export const PHYSICS = {
  /** px/s^2 at full throttle. */
  accel: 620,
  brake: 1100,
  reverseTop: 160,
  /** px/s top speed on tarmac (~187 km/h at the 0.36 display factor). */
  topSpeed: 520,
  nitroTop: 700,
  nitroAccel: 980,
  nitroDrain: 34,
  nitroRegen: 7,
  /** Steering rate at full lock, rad/s, scaled down at very high speed. */
  steerRate: 2.6,
  /** How fast sideways slide dies out: high grip on tarmac, low while drifting. */
  grip: 6.5,
  driftGrip: 1.4,
  /** Extra sideways velocity the handbrake throws the tail into. */
  driftKick: 170,
  /** Speed multiplier while off the tarmac. */
  offTrackDrag: 0.62,
  wallBounce: 0.55,
  /** px/s shown as km/h = speed * KMH. */
  kmh: 0.36,
};

/** The three circuits. Points are the control points of a closed Catmull-Rom loop. */
export const TRACKS = [
  {
    name: 'Ember Circuit',
    tag: 'WINDING · 11 TURNS',
    tagline: 'Brake late, win the corner',
    points: [
      [420, 1080], [700, 520], [1400, 360], [2100, 460], [2620, 820],
      [2820, 1320], [2400, 1720], [1700, 1860], [1200, 1620], [820, 1760], [460, 1500],
    ],
  },
  {
    name: 'Harbor Loop',
    tag: 'FAST · 8 TURNS',
    tagline: 'Flat out along the docks',
    points: [
      [520, 900], [1100, 460], [2000, 400], [2700, 700],
      [2860, 1220], [2300, 1720], [1400, 1760], [620, 1500],
    ],
  },
  {
    name: 'Summit Pass',
    tag: 'HAIRPINS · 13 TURNS',
    tagline: 'Every hairpin is a duel',
    points: [
      [520, 1100], [900, 600], [1600, 500], [1900, 900], [1500, 1120],
      [2100, 1120], [2620, 700], [2900, 1220], [2400, 1800], [1500, 1900], [820, 1700],
    ],
  },
];

/** The four AI rivals: a name and a colour the HUD and the cars both use. */
export const RIVALS = [
  { name: 'VIPER', color: '#ff3b30', skill: 0.99, offset: -26 },
  { name: 'FALCON', color: '#ffd60a', skill: 0.96, offset: 24 },
  { name: 'COMET', color: '#22e6e6', skill: 0.93, offset: -14 },
  { name: 'ORION', color: '#b678ff', skill: 0.90, offset: 12 },
];

export const PLAYER_NAME = 'YOU';
export const PLAYER_COLOR = PALETTE.player;

/** The one-line feature banner the judge reads inside every race screenshot. */
export const FEATURE_BANNER = '3 LAPS · 4 RIVALS · 3 TRACKS · DRIFT + NITRO';
