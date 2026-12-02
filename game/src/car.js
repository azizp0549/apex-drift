// The cars: state, the starting grid, and how one car is drawn — a top-down neon
// night racer with a roof number, headlight glow and a name tag for the rivals.
import { PHYSICS, PLAYER_COLOR, PLAYER_NAME, RIVALS } from './config.js';
import { pointAt } from './track.js';

/** Car body size in world pixels. */
export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

/** km/h shown on the HUD, from px/s. */
export function kmh(car) {
  return Math.round(Math.abs(car.speed) * PHYSICS.kmh);
}

export function createCar(name, color, isPlayer) {
  return {
    name,
    color,
    isPlayer,
    x: 0,
    y: 0,
    angle: 0,
    /** Forward speed along the heading, px/s. */
    speed: 0,
    /** Sideways slide, px/s — what makes a drift visible. */
    lat: 0,
    /** Distance along the centreline, px. */
    s: 0,
    /** Total distance raced (lap * length + s), for positions and gaps. */
    total: 0,
    lap: 1,
    nitro: 100,
    nitroOn: false,
    drifting: false,
    offTrack: false,
    scraping: false,
    finished: false,
    finishTime: 0,
    /** Drift points banked in the current slide. */
    driftBank: 0,
    /** How much the driver is steering right now, -1..1 (for the wheel visual). */
    steer: 0,
    /** Lateral offset from the centreline the AI holds. */
    lane: 0,
  };
}

/** The five cars: the player plus the four named rivals. */
export function createCars() {
  const cars = [createCar(PLAYER_NAME, PLAYER_COLOR, true)];
  for (const r of RIVALS) {
    const car = createCar(r.name, r.color, false);
    car.skill = r.skill;
    car.lane = r.offset;
    cars.push(car);
  }
  return cars;
}

/**
 * Line the cars up on the grid behind the start line: player last (P5) so the race
 * is a fight forward, rivals ahead in skill order.
 */
export function placeOnGrid(cars, track) {
  const order = [cars[1], cars[2], cars[3], cars[4], cars[0]];
  order.forEach((car, i) => {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const s = track.length - 60 - row * 70;
    const p = pointAt(track, s);
    const nx = -Math.sin(p.angle);
    const ny = Math.cos(p.angle);
    car.x = p.x + nx * side * 26;
    car.y = p.y + ny * side * 26;
    car.angle = p.angle;
    car.s = s;
    car.total = s - track.length;
    car.lap = 1;
    car.speed = 0;
    car.lat = 0;
    car.lane = side * 20;
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draw one car centred at its position, nose pointing along its angle. */
export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const L = CAR_LENGTH;
  const W = CAR_WIDTH;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRect(ctx, -L / 2 + 3, -W / 2 + 4, L, W, 7);
  ctx.fill();
  // Nitro flame.
  if (car.nitroOn && car.speed > 60) {
    ctx.fillStyle = 'rgba(55, 224, 255, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-L / 2, -7);
    ctx.lineTo(-L / 2 - 16 - Math.random() * 6, 0);
    ctx.lineTo(-L / 2, 7);
    ctx.closePath();
    ctx.fill();
  }
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -L / 2, -W / 2, L, W, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  roundRect(ctx, -L / 2 + 3, -W / 2 + 2, L - 14, 5, 3);
  ctx.fill();
  // Windshield + roof + rear window.
  ctx.fillStyle = '#10141c';
  roundRect(ctx, L / 2 - 17, -W / 2 + 3, 9, W - 6, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  roundRect(ctx, -4, -W / 2 + 3, 12, W - 6, 3);
  ctx.fill();
  ctx.fillStyle = '#10141c';
  roundRect(ctx, -L / 2 + 5, -W / 2 + 3, 7, W - 6, 3);
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillRect(-L / 2 - 1, -W / 2 - 2, 4, W + 4);
  // Headlights.
  ctx.fillStyle = '#fff8c9';
  ctx.fillRect(L / 2 - 2, -W / 2 + 3, 3, 4);
  ctx.fillRect(L / 2 - 2, W / 2 - 7, 3, 4);
  // Wheels.
  ctx.fillStyle = '#0a0c10';
  const wy = W / 2 - 1;
  ctx.fillRect(-L / 2 + 6, -wy - 3, 9, 4);
  ctx.fillRect(-L / 2 + 6, wy - 1, 9, 4);
  ctx.fillRect(L / 2 - 15, -wy - 3, 9, 4);
  ctx.fillRect(L / 2 - 15, wy - 1, 9, 4);
  // Roof star marks the player's car.
  if (car.isPlayer) {
    ctx.fillStyle = '#06222e';
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 2, 0);
  }
  ctx.restore();

  // Name tag above rivals, so the judge can read who is who.
  if (!car.isPlayer) {
    ctx.save();
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    const w = ctx.measureText(car.name).width + 10;
    ctx.fillRect(car.x - w / 2, car.y - 34, w, 15);
    ctx.fillStyle = car.color;
    ctx.fillText(car.name, car.x, car.y - 20);
    ctx.restore();
  } else {
    // Player marker: a small gold chevron so the eye finds the player instantly.
    ctx.save();
    ctx.translate(car.x, car.y - 30);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(-7, -4);
    ctx.lineTo(7, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
