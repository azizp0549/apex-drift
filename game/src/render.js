// The renderer: a follow camera over a night circuit — grass, floodlights, tyre
// walls and grandstands around the asphalt, skid marks and smoke on it, the cars,
// then the HUD on top. The menu shows the whole track fitted to the screen.
import { FIELD, PALETTE } from './config.js';
import { createRandom } from './random.js';
import { drawCar } from './car.js';
import { drawHUD } from './hud.js';
import { pointAt } from './track.js';

const W = FIELD.width;
const H = FIELD.height;

/** Trackside decoration, generated once per race from its seed (never per frame). */
function buildDecor(race) {
  const rng = createRandom(race.seed * 31 + 7);
  const track = race.track;
  const trees = [];
  const lights = [];
  const stands = [];
  const tyres = [];
  for (let i = 0; i < 260; i += 1) {
    const x = track.bounds.minX - 160 + rng() * (track.bounds.maxX - track.bounds.minX + 320);
    const y = track.bounds.minY - 160 + rng() * (track.bounds.maxY - track.bounds.minY + 320);
    let near = Infinity;
    for (let j = 0; j < track.points.length; j += 12) {
      const dx = track.points[j].x - x;
      const dy = track.points[j].y - y;
      const d = dx * dx + dy * dy;
      if (d < near) near = d;
    }
    if (near < 130 * 130) continue;
    trees.push({ x, y, r: 10 + rng() * 16, shade: rng() });
  }
  for (let i = 0; i < track.points.length; i += 46) {
    const p = track.points[i];
    const nx = -Math.sin(Math.atan2(
      track.points[(i + 1) % track.points.length].y - p.y,
      track.points[(i + 1) % track.points.length].x - p.x,
    ));
    const ny = Math.cos(Math.atan2(
      track.points[(i + 1) % track.points.length].y - p.y,
      track.points[(i + 1) % track.points.length].x - p.x,
    ));
    lights.push({ x: p.x + nx * 110, y: p.y + ny * 110 });
    if (i % 92 === 0) {
      tyres.push({ x: p.x + nx * 78, y: p.y + ny * 78 });
      tyres.push({ x: p.x - nx * 78, y: p.y - ny * 78 });
    }
  }
  const start = pointAt(track, 0);
  stands.push({ x: start.x, y: start.y, angle: start.angle });
  return { trees, lights, stands, tyres };
}

function drawTrack(ctx, race) {
  const track = race.track;
  const pts = track.points;
  const path = () => {
    ctx.beginPath();
    pts.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Runoff + asphalt.
  ctx.strokeStyle = PALETTE.runoff;
  path();
  ctx.lineWidth = track.width + 26;
  ctx.stroke();
  ctx.strokeStyle = PALETTE.asphaltEdge;
  path();
  ctx.lineWidth = track.width + 6;
  ctx.stroke();
  ctx.strokeStyle = PALETTE.asphalt;
  path();
  ctx.lineWidth = track.width;
  ctx.stroke();

  // Red/white curbs: two dashed offset strokes, out of phase.
  for (const [side, color, dashOffset] of [[1, PALETTE.curbRed, 0], [1, PALETTE.curbWhite, 18], [-1, PALETTE.curbRed, 0], [-1, PALETTE.curbWhite, 18]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.setLineDash([18, 18]);
    ctx.lineDashOffset = dashOffset;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 1) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const ox = -Math.sin(ang) * side * (track.width / 2 - 2);
      const oy = Math.cos(ang) * side * (track.width / 2 - 2);
      if (i === 0) ctx.moveTo(a.x + ox, a.y + oy);
      else ctx.lineTo(a.x + ox, a.y + oy);
    }
    ctx.closePath();
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Centre dashes.
  ctx.strokeStyle = 'rgba(232, 232, 232, 0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  path();
  ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish chequer band across the track at s = 0.
  const s0 = pointAt(track, 0);
  const nx = -Math.sin(s0.angle);
  const ny = Math.cos(s0.angle);
  const fx = Math.cos(s0.angle);
  const fy = Math.sin(s0.angle);
  const cols = 8;
  const rows = 2;
  const cw = track.width / cols;
  const ch = 12;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f2f2ea' : '#111111';
      const cx = s0.x + nx * (-track.width / 2 + c * cw) + fx * (r * ch - ch);
      const cy = s0.y + ny * (-track.width / 2 + c * cw) + fy * (r * ch - ch);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(s0.angle);
      ctx.fillRect(0, 0, cw, ch);
      ctx.restore();
    }
  }
}

function drawDecor(ctx, race, decor) {
  // Floodlight glow.
  for (const l of decor.lights) {
    const g = ctx.createRadialGradient(l.x, l.y, 4, l.x, l.y, 150);
    g.addColorStop(0, 'rgba(255, 244, 200, 0.20)');
    g.addColorStop(1, 'rgba(255, 244, 200, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(l.x, l.y, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a4152';
    ctx.fillRect(l.x - 2, l.y - 2, 4, 4);
    ctx.fillStyle = '#fff4c8';
    ctx.beginPath();
    ctx.arc(l.x, l.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grandstand block beside the start line.
  for (const s of decor.stands) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillStyle = '#1d2735';
    ctx.fillRect(-150, 150, 300, 46);
    ctx.fillStyle = '#2c3a4f';
    for (let i = 0; i < 10; i += 1) ctx.fillRect(-140 + i * 29, 158, 20, 30);
    ctx.fillStyle = '#ffd23e';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('APEX DRIFT', 0, 140);
    ctx.restore();
  }
  // Tyre stacks.
  for (const t of decor.tyres) {
    ctx.fillStyle = '#0c0e12';
    ctx.beginPath();
    ctx.arc(t.x, t.y, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a2f3a';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  // Trees.
  for (const t of decor.trees) {
    ctx.fillStyle = t.shade > 0.5 ? '#0f3a1e' : '#0c2f18';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function createRenderer(canvas) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  let decorRace = null;
  let decor = null;

  function cameraFor(race, screen) {
    if (screen === 'menu') {
      const b = race.track.bounds;
      const s = Math.min(W / (b.maxX - b.minX + 260), H / (b.maxY - b.minY + 260));
      const cx = (b.minX + b.maxX) / 2;
      const cy = (b.minY + b.maxY) / 2;
      return { x: cx, y: cy, scale: s };
    }
    const p = race.cars[0];
    const b = race.track.bounds;
    const cx = Math.max(b.minX + W * 0.32, Math.min(b.maxX - W * 0.32, p.x));
    const cy = Math.max(b.minY + H * 0.32, Math.min(b.maxY - H * 0.32, p.y));
    return { x: cx, y: cy, scale: 1 };
  }

  function draw(race, screen, bestLap) {
    if (decorRace !== race) {
      decorRace = race;
      decor = buildDecor(race);
    }
    const cam = cameraFor(race, screen);
    ctx.save();
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(0, 0, W, H);
    // Subtle mow stripes across the whole world.
    ctx.fillStyle = PALETTE.grassDark;
    const stripe = 140;
    const startY = Math.floor((cam.y - H / 2) / stripe) * stripe;
    for (let y = startY; y < cam.y + H / 2 + stripe; y += stripe * 2) {
      ctx.save();
      ctx.translate(W / 2 - cam.x, H / 2 - cam.y);
      ctx.fillRect(cam.x - W, y, W * 2, stripe);
      ctx.restore();
    }
    ctx.translate(W / 2 - cam.x * cam.scale, H / 2 - cam.y * cam.scale);
    ctx.scale(cam.scale, cam.scale);

    drawDecor(ctx, race, decor);
    drawTrack(ctx, race);

    // Skid marks.
    ctx.lineCap = 'round';
    for (const s of race.skid) {
      ctx.strokeStyle = `rgba(8, 8, 10, ${0.55 * s.life})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    // Particles: smoke, dust, sparks.
    for (const p of race.parts) {
      const a = Math.max(0, p.life / p.max);
      if (p.kind === 'spark') {
        ctx.fillStyle = `rgba(255, 210, 62, ${a})`;
        ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
      } else {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = a * 0.7;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.kind === 'smoke' ? 14 * (1.6 - a) : 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    // Floating popups (+250 DRIFT ...).
    for (const p of race.popups) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.font = '800 26px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.8)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
    // Cars: rivals first, player on top.
    const sorted = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of sorted) drawCar(ctx, car);

    ctx.restore();

    // Wall-scrape flash.
    if (race.flash > 0) {
      ctx.fillStyle = `rgba(255, 220, 120, ${race.flash * 1.2})`;
      ctx.fillRect(0, 0, W, H);
    }

    drawHUD(ctx, race, screen, bestLap);
  }

  return { draw };
}
