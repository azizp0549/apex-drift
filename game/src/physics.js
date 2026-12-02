// The race itself: one state object, the player physics, lap counting, positions,
// drift scoring, skid marks and particles. The renderer only reads this state;
// the screenshot stager only writes it.
import {
  PHYSICS, PX_PER_M, STEP, TOTAL_LAPS,
} from './config.js';
import { createRandom } from './random.js';
import { buildTracks, curvatureAt, nearestOnTrack, pointAt, wrapS } from './track.js';
import { CAR_LENGTH, createCars, placeOnGrid } from './car.js';
import { stepRival } from './rivals.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createRace(seed, trackIndex) {
  const rng = createRandom(seed);
  const tracks = buildTracks();
  const race = {
    seed,
    rng,
    tracks,
    trackIndex,
    track: tracks[trackIndex],
    cars: createCars(),
    screen: 'menu',
    countdown: 0,
    countdownShown: 4,
    time: 0,
    lapStart: 0,
    bestLap: 0,
    lastLap: 0,
    raceOver: false,
    results: null,
    banner: null,
    bannerUntil: 0,
    popups: [],
    skid: [],
    parts: [],
    driftScore: 0,
    driftCombo: 0,
    driftBest: 0,
    muted: false,
    flash: 0,
  };
  placeOnGrid(race.cars, race.track);
  return race;
}

export function playerCar(race) {
  return race.cars[0];
}

/** Centre-screen banner for `seconds`, with an optional sub-line. */
export function showBanner(race, text, sub, seconds) {
  race.banner = { text, sub: sub || '' };
  race.bannerUntil = race.time + seconds;
}

/** A floating world-space popup (+250 DRIFT, +420 ...) that rises and fades. */
export function addPopup(race, x, y, text, color) {
  race.popups.push({ x, y, text, color: color || '#ffd23e', life: 1.4 });
  if (race.popups.length > 12) race.popups.shift();
}

function addSkid(race, x1, y1, x2, y2) {
  race.skid.push({ x1, y1, x2, y2, life: 1 });
  if (race.skid.length > 420) race.skid.splice(0, race.skid.length - 420);
}

function addPart(race, x, y, vx, vy, life, kind, color) {
  race.parts.push({ x, y, vx, vy, life, max: life, kind, color });
  if (race.parts.length > 260) race.parts.shift();
}

/**
 * One physics step for one driven car. `input` is { up, down, left, right, drift, nitro }.
 * Returns nothing; the car and the race's skid/particle lists are updated in place.
 */
export function stepCar(car, input, race, dt) {
  const track = race.track;
  const P = PHYSICS;
  const prevX = car.x;
  const prevY = car.y;

  // --- longitudinal: throttle, brake, reverse, nitro ---
  const nitro = input.nitro && car.nitro > 1 && car.speed > 40;
  car.nitroOn = nitro;
  const top = nitro ? P.nitroTop : P.topSpeed;
  const accel = nitro ? P.nitroAccel : P.accel;
  if (input.up && car.speed < top) car.speed += accel * dt;
  else if (!input.down) car.speed -= car.speed * 0.35 * dt; // coast drag
  if (input.down) {
    if (car.speed > 30) car.speed -= P.brake * dt;
    else car.speed -= P.accel * 0.5 * dt; // reverse
  }
  if (car.speed > top) car.speed = Math.max(top, car.speed - 900 * dt);
  if (car.speed < -P.reverseTop) car.speed = -P.reverseTop;

  if (nitro) car.nitro = Math.max(0, car.nitro - P.nitroDrain * dt);
  else car.nitro = Math.min(100, car.nitro + P.nitroRegen * dt);

  // --- steering: sharper at low speed, and it throws the tail out while drifting ---
  const speedF = clamp(Math.abs(car.speed) / P.topSpeed, 0, 1);
  const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  car.steer = steerInput;
  const steerAuthority = P.steerRate * (1.15 - 0.55 * speedF);
  const dir = car.speed >= 0 ? 1 : -1;
  car.angle += steerInput * steerAuthority * dir * dt * (input.drift ? 1.35 : 1);

  // --- lateral slide: grip kills it on tarmac, the handbrake feeds it ---
  const grip = input.drift && Math.abs(car.speed) > 120 ? P.driftGrip : P.grip;
  car.drifting = input.drift && Math.abs(car.speed) > 120 && Math.abs(steerInput) > 0;
  if (car.drifting) {
    car.lat += steerInput * P.driftKick * dt;
    // Drift points: the longer and faster the slide, the more they bank.
    const gain = Math.abs(car.lat) * dt * 0.9;
    car.driftBank += gain;
    race.driftScore += gain;
    if (car.driftBank > 420) race.driftCombo = Math.min(9, race.driftCombo + 1);
  } else if (Math.abs(car.lat) < 12 && car.driftBank > 0) {
    // Slide ended: bank the points with a popup.
    const pts = Math.round(car.driftBank);
    if (pts >= 50) {
      addPopup(race, car.x, car.y - 40, `+${pts} DRIFT`, '#ff9f1c');
      race.driftBest = Math.max(race.driftBest, pts);
    }
    car.driftBank = 0;
    race.driftCombo = 0;
  }
  car.lat -= car.lat * Math.min(1, grip * dt);
  car.lat = clamp(car.lat, -260, 260);

  // --- integrate ---
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const lx = -fy;
  const ly = fx;
  car.x += (fx * car.speed + lx * car.lat) * dt;
  car.y += (fy * car.speed + ly * car.lat) * dt;

  // --- track limits: off-track drag, wall scrape, sparks ---
  const near = nearestOnTrack(track, car.x, car.y);
  const half = track.width / 2;
  car.offTrack = near.dist > half;
  car.scraping = false;
  if (near.dist > half + 16) {
    // Push back inside the wall and bleed speed.
    const p = pointAt(track, near.s);
    const dx = car.x - p.x;
    const dy = car.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const want = half + 14;
    car.x = p.x + (dx / d) * want;
    car.y = p.y + (dy / d) * want;
    car.speed *= P.wallBounce;
    car.lat *= 0.4;
    car.scraping = true;
    for (let i = 0; i < 3; i += 1) {
      addPart(race, car.x, car.y, (race.rng() - 0.5) * 260, (race.rng() - 0.5) * 260, 0.4, 'spark', '#ffd23e');
    }
    race.flash = 0.12;
  } else if (car.offTrack) {
    car.speed *= 1 - (1 - P.offTrackDrag) * dt * 2.2;
    if (Math.abs(car.speed) > 60 && race.rng() < 0.5) {
      addPart(race, car.x, car.y, (race.rng() - 0.5) * 60, (race.rng() - 0.5) * 60, 0.7, 'dust', 'rgba(190, 170, 120, 0.55)');
    }
  }

  // --- skid marks + smoke while sliding ---
  if (car.drifting || Math.abs(car.lat) > 90) {
    const bx = car.x - fx * CAR_LENGTH * 0.4;
    const by = car.y - fy * CAR_LENGTH * 0.4;
    const px = prevX - fx * CAR_LENGTH * 0.4;
    const py = prevY - fy * CAR_LENGTH * 0.4;
    addSkid(race, px + lx * 9, py + ly * 9, bx + lx * 9, by + ly * 9);
    addSkid(race, px - lx * 9, py - ly * 9, bx - lx * 9, by - ly * 9);
    if (race.rng() < 0.6) {
      addPart(race, bx, by, (race.rng() - 0.5) * 40, (race.rng() - 0.5) * 40, 0.9, 'smoke', 'rgba(200, 205, 215, 0.4)');
    }
  }

  // --- progress along the centreline, unwrapped across the start line ---
  const prevS = car.s;
  let ds = near.s - prevS;
  const L = track.length;
  if (ds < -L / 2) ds += L;
  else if (ds > L / 2) ds -= L;
  car.s = near.s;
  car.total += ds;
}

/** Lap bookkeeping after every car moved: wrap detection, lap times, finish. */
function updateLaps(race) {
  const L = race.track.length;
  for (const car of race.cars) {
    const lap = Math.floor(car.total / L) + 1;
    if (lap > car.lap) {
      car.lap = lap;
      if (car.isPlayer) {
        const lapMs = (race.time - race.lapStart) * 1000;
        race.lastLap = lapMs;
        if (race.bestLap === 0 || lapMs < race.bestLap) race.bestLap = lapMs;
        race.lapStart = race.time;
        if (lap === TOTAL_LAPS) showBanner(race, 'FINAL LAP', 'One more — make it count', 2.6);
        else if (lap <= TOTAL_LAPS) showBanner(race, `LAP ${lap}`, '', 1.4);
        if (lap > TOTAL_LAPS && !car.finished) {
          car.finished = true;
          car.finishTime = race.time;
        }
      } else if (lap > TOTAL_LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = race.time;
      }
    }
  }
}

/** Positions: finished cars by finish time, the rest by total progress. */
export function positions(race) {
  const sorted = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.total - a.total;
  });
  return sorted;
}

export function playerPosition(race) {
  return positions(race).indexOf(playerCar(race)) + 1;
}

/** Gap in metres from the car ahead, for the rival list. */
export function gapToAhead(race, car) {
  const sorted = positions(race);
  const i = sorted.indexOf(car);
  if (i <= 0) return 0;
  return Math.max(0, (sorted[i - 1].total - car.total) / PX_PER_M);
}

/** Advance one fixed step of a live race. `input` is the player's control state. */
export function stepRace(race, input, dt) {
  race.time += dt;
  const player = playerCar(race);
  if (!player.finished) stepCar(player, input, race, dt);
  for (let i = 1; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    if (!car.finished) stepRival(car, race, dt);
  }
  updateLaps(race);

  // Player finished: build the results table once. Rivals still on track get an
  // estimated time from the distance they still have to cover.
  if (player.finished && !race.results) {
    const sorted = positions(race);
    const leaderTotal = sorted[0].total;
    race.results = sorted.map((car, i) => {
      let time = car.finishTime;
      if (!car.finished) time = race.time + Math.max(0, (leaderTotal - car.total) / 480);
      return {
        pos: i + 1,
        name: car.isPlayer ? 'YOU' : car.name,
        color: car.color,
        time,
        isPlayer: car.isPlayer,
      };
    });
    race.screen = 'over';
    race.raceOver = true;
  }

  // Fade popups, skid marks and particles.
  for (const p of race.popups) {
    p.life -= dt;
    p.y -= 26 * dt;
  }
  race.popups = race.popups.filter((p) => p.life > 0);
  for (const s of race.skid) s.life -= dt * 0.25;
  race.skid = race.skid.filter((s) => s.life > 0);
  for (const p of race.parts) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  race.parts = race.parts.filter((p) => p.life > 0);
  if (race.flash > 0) race.flash -= dt;
}

/** Reset the race to the grid for a restart on the same track. */
export function resetRace(race) {
  const trackIndex = race.trackIndex;
  const seed = race.seed;
  const fresh = createRace(seed, trackIndex);
  for (const key of Object.keys(fresh)) race[key] = fresh[key];
}

export { STEP };
