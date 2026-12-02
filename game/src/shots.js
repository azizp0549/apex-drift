// The screenshot scenes behind ?shot=cover|action|drift|over. Each one places the
// real cars on a real track in a fixed, seeded state — a late-race duel, a mid-race
// pack fight, a hairpin drift, the results table — so the frame is what the game
// really looks like and the same seed always gives the same frame. No title screen.
import { TOTAL_LAPS } from './config.js';
import { curvatureAt, pointAt, wrapS } from './track.js';
import { addPopup, showBanner } from './physics.js';

/** The distance along the track with the sharpest corner, for the duel/drift shots. */
function sharpestCorner(track) {
  let bestS = 0;
  let bestC = -1;
  for (let s = 0; s < track.length; s += 40) {
    const c = curvatureAt(track, s);
    if (c > bestC) {
      bestC = c;
      bestS = s;
    }
  }
  return bestS;
}

/** The flattest stretch, for the pack-fight shot. */
function flattestStretch(track) {
  let bestS = 0;
  let bestC = Infinity;
  for (let s = 0; s < track.length; s += 40) {
    const c = curvatureAt(track, s);
    if (c < bestC) {
      bestC = c;
      bestS = s;
    }
  }
  return bestS;
}

function setTrack(race, index) {
  race.trackIndex = index;
  race.track = race.tracks[index];
}

/** Put a car at distance `s` on lap `lap`, in its lane, at `speed` px/s. */
function placeCar(race, car, lap, s, lane, speed) {
  const track = race.track;
  const p = pointAt(track, s);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  car.x = p.x + nx * lane;
  car.y = p.y + ny * lane;
  car.angle = p.angle;
  car.s = wrapS(track, s);
  car.total = (lap - 1) * track.length + car.s;
  car.lap = lap;
  car.speed = speed;
  car.lat = 0;
  car.lane = lane;
  car.nitro = 62;
  car.nitroOn = false;
  car.drifting = false;
  car.offTrack = false;
  car.finished = false;
}

/** A skid trail behind a car, following the centreline it just travelled. */
function skidTrail(race, car, count) {
  const track = race.track;
  for (let i = 1; i <= count; i += 1) {
    const s1 = car.s - (i - 1) * 13;
    const s2 = car.s - i * 13;
    const p1 = pointAt(track, s1);
    const p2 = pointAt(track, s2);
    const a1 = Math.atan2(p2.y - p1.y, p2.x - p1.x);
    const nx = -Math.sin(a1);
    const ny = Math.cos(a1);
    const off = car.lane || 0;
    race.skid.push({
      x1: p1.x + nx * (off + 9), y1: p1.y + ny * (off + 9),
      x2: p2.x + nx * (off + 9), y2: p2.y + ny * (off + 9),
      life: 1,
    });
    race.skid.push({
      x1: p1.x + nx * (off - 9), y1: p1.y + ny * (off - 9),
      x2: p2.x + nx * (off - 9), y2: p2.y + ny * (off - 9),
      life: 1,
    });
  }
}

function puff(race, x, y, kind, color, life) {
  race.parts.push({
    x, y,
    vx: (race.rng() - 0.5) * 50, vy: (race.rng() - 0.5) * 50,
    life, max: life, kind, color,
  });
}

/**
 * Set `race` to the named scene (cover, action, drift or over; any other name is
 * cover) and return the screen to draw over it and the best lap to show.
 */
export function stageShot(name, race) {
  const player = race.cars[0];
  const [viper, falcon, comet, orion] = race.cars.slice(1);
  race.popups = [];
  race.skid = [];
  race.parts = [];
  race.banner = null;
  race.bannerUntil = 0;
  race.screen = 'race';

  if (name === 'action') {
    // Harbor Loop, not Ember: a different track, minimap and shape from the
    // cover, so no two screenshots look alike (A5). A tight pack on the
    // flattest stretch, gaps wide enough that no name tag hides under a car.
    setTrack(race, 1);
    const s = flattestStretch(race.track);
    placeCar(race, player, 2, s, -18, 492);
    placeCar(race, viper, 2, s + 140, 20, 498);
    placeCar(race, falcon, 2, s + 70, -24, 494);
    placeCar(race, comet, 2, s - 90, 22, 486);
    placeCar(race, orion, 2, s - 180, -20, 480);
    player.nitroOn = true;
    player.nitro = 58;
    player.drifting = true;
    player.lat = 90;
    race.time = 78.4;
    race.lapStart = 78.4 - 26.1;
    race.bestLap = 51200;
    race.lastLap = 52400;
    race.driftScore = 860;
    race.driftCombo = 3;
    skidTrail(race, player, 22);
    // Popup on the clear side of the track (opposite the floodlights), so it
    // never covers a rival's name tag.
    const nx = -Math.sin(player.angle);
    const ny = Math.cos(player.angle);
    addPopup(race, player.x - nx * 110, player.y - ny * 110, '+250 DRIFT', '#ff9f1c');
    return { screen: 'race', best: race.bestLap };
  }

  if (name === 'drift') {
    setTrack(race, 2);
    const s = sharpestCorner(race.track);
    // Player just before the hairpin apex, on open asphalt, so the blue car
    // reads whole; VIPER further round the exit leg so it no longer crowds it.
    placeCar(race, player, 2, s - 60, -10, 380);
    placeCar(race, viper, 2, s + 160, 18, 372);
    placeCar(race, falcon, 2, s - 180, -20, 368);
    placeCar(race, comet, 2, s - 260, 20, 360);
    placeCar(race, orion, 2, s - 340, -18, 352);
    player.angle += 0.55;
    player.lat = 210;
    player.drifting = true;
    player.driftBank = 420;
    race.time = 121.7;
    race.lapStart = 121.7 - 31.2;
    race.bestLap = 51200;
    race.lastLap = 51800;
    race.driftScore = 1980;
    race.driftCombo = 4;
    skidTrail(race, player, 48);
    for (let i = 0; i < 10; i += 1) puff(race, player.x - 30 + i * 6, player.y + 10, 'smoke', 'rgba(200, 205, 215, 0.4)', 0.9);
    for (let i = 0; i < 12; i += 1) puff(race, player.x + (race.rng() - 0.5) * 60, player.y + (race.rng() - 0.5) * 40, 'spark', '#ffd23e', 0.4);
    // One DRIFT +420 only: the banner. The small popup duplicated it, so it is gone.
    showBanner(race, 'DRIFT +420', 'HAIRPIN — KEEP IT SLIDING', 2.0);
    return { screen: 'race', best: race.bestLap };
  }

  if (name === 'over') {
    setTrack(race, 0);
    const L = race.track.length;
    const times = [164.2, 165.8, 167.1, 171.4, 174.9];
    const order = [falcon, player, viper, comet, orion];
    order.forEach((car, i) => {
      placeCar(race, car, TOTAL_LAPS + 1, 40 + i * 55, i % 2 === 0 ? -22 : 22, 0);
      car.total = TOTAL_LAPS * L + 40 + i * 55;
      car.finished = true;
      car.finishTime = times[i];
    });
    race.results = order.map((car, i) => ({
      pos: i + 1,
      name: car.isPlayer ? 'YOU' : car.name,
      color: car.color,
      time: times[i],
      isPlayer: car.isPlayer,
    }));
    race.time = 165.8;
    race.bestLap = 51200;
    race.lastLap = 50800;
    race.driftScore = 2340;
    race.screen = 'over';
    race.raceOver = true;
    return { screen: 'over', best: race.bestLap };
  }

  // cover: final lap, a 3-metre duel with VIPER across the start/finish line,
  // so the chequered line is in the frame (A3: finish line must be visible).
  // Player 48 px before the line, VIPER 24 px (3 m) ahead of the player.
  setTrack(race, 0);
  const L = race.track.length;
  const s = L - 48;
  placeCar(race, player, TOTAL_LAPS, s, -16, 520);
  placeCar(race, viper, TOTAL_LAPS, s + 24, 18, 505);
  placeCar(race, falcon, TOTAL_LAPS, s - 140, -24, 498);
  placeCar(race, comet, TOTAL_LAPS, s - 230, 22, 490);
  placeCar(race, orion, TOTAL_LAPS, s - 310, -20, 484);
  // VIPER is exactly 3 m ahead of the player (24 px at 8 px/m).
  viper.total = player.total + 24;
  player.nitroOn = true;
  player.nitro = 62;
  player.drifting = true;
  player.lat = 120;
  race.time = 161.3;
  race.lapStart = 161.3 - 52.4;
  race.bestLap = 52400;
  race.lastLap = 53400;
  race.driftScore = 1250;
  race.driftCombo = 3;
  skidTrail(race, player, 26);
  for (let i = 0; i < 6; i += 1) puff(race, player.x - 24 + i * 5, player.y + 12, 'smoke', 'rgba(200, 205, 215, 0.4)', 0.9);
  // Popup on the clear side of the track (opposite the floodlights/stand),
  // so it never covers a rival's name tag.
  const nx = -Math.sin(player.angle);
  const ny = Math.cos(player.angle);
  addPopup(race, player.x - nx * 110, player.y - ny * 110, '+250 DRIFT', '#ff9f1c');
  showBanner(race, 'FINAL LAP', 'VIPER 3 m ahead — brake late, win the corner', 2.6);
  return { screen: 'race', best: race.bestLap };
}
