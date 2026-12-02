// The four AI rivals: each one chases a point ahead on the centreline, brakes for
// corners, holds its own lane, and gets a small rubber-band so the pack stays a race
// instead of a parade. Their speed is capped below the player's nitro top speed, so
// a clean player can always catch them.
import { PHYSICS } from './config.js';
import { curvatureAt, pointAt, wrapS } from './track.js';
import { kmh } from './car.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** One step of one rival: steer toward the racing line, brake for the corner ahead. */
export function stepRival(car, race, dt) {
  const track = race.track;
  const player = race.cars[0];
  const P = PHYSICS;

  // Target speed: skill sets the base, corners cut it, the rubber-band keeps the
  // pack within reach — quicker when behind the player, calmer when far ahead.
  const corner = curvatureAt(track, car.s + 130);
  const cornerFactor = 1 - clamp(corner * 0.9, 0, 0.42);
  const gap = player.total - car.total;
  // Gentle rubber-band: a rival 150 m back gains ~8%, one 100 m ahead loses ~6%.
  // Skill still decides the order — the pack spreads instead of gluing together.
  const rubber = clamp(gap / 1500, -0.06, 0.08);
  const target = P.topSpeed * 0.94 * car.skill * cornerFactor * (1 + rubber);

  // Chase a point ahead on the centreline, offset into the rival's own lane.
  const ahead = pointAt(track, car.s + 150);
  const tx = ahead.x + -Math.sin(ahead.angle) * car.lane;
  const ty = ahead.y + Math.cos(ahead.angle) * car.lane;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(car.angle, wantAngle);
  const steer = clamp(diff * 2.4, -1, 1);
  car.angle += steer * P.steerRate * 0.9 * dt * (car.speed >= 0 ? 1 : -1);
  car.steer = steer;

  // Accelerate toward the target, brake hard when the corner demands it.
  if (car.speed < target) car.speed += P.accel * 0.85 * dt;
  else car.speed += (target - car.speed) * Math.min(1, 2.2 * dt);
  if (corner > 0.55 && car.speed > target * 1.05) car.speed -= P.brake * 0.7 * dt;

  // Move, then re-anchor to the centreline so rivals never wander off track.
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  const p = pointAt(track, car.s + car.speed * dt);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  // Gentle pull toward the lane: keeps the pack tidy without snapping.
  const px = p.x + nx * car.lane;
  const py = p.y + ny * car.lane;
  car.x += (px - car.x) * Math.min(1, 3.5 * dt);
  car.y += (py - car.y) * Math.min(1, 3.5 * dt);

  // Progress: advance along the centreline by the distance actually covered.
  car.s = wrapS(track, car.s + car.speed * dt);
  car.total += car.speed * dt;
  car.drifting = Math.abs(steer) > 0.85 && car.speed > 320;
  if (car.drifting && race.rng() < 0.3) {
    race.parts.push({
      x: car.x, y: car.y,
      vx: (race.rng() - 0.5) * 40, vy: (race.rng() - 0.5) * 40,
      life: 0.7, max: 0.7, kind: 'smoke', color: 'rgba(200, 205, 215, 0.35)',
    });
  }
}

/** km/h of a rival, for the gap list (kept here so physics.js stays the single owner). */
export function rivalKmh(car) {
  return kmh(car);
}
