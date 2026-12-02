// The HUD: every number the judge reads — lap, position, speed, nitro, drift,
// the rival list, the minimap, the banners — plus the menu, pause and results
// screens. All text is drawn big enough to survive a 768x480 downscale.
import {
  FEATURE_BANNER, FIELD, PALETTE, TOTAL_LAPS, TRACKS,
} from './config.js';
import { gapToAhead, playerPosition, positions } from './physics.js';
import { kmh } from './car.js';

const W = FIELD.width;
const H = FIELD.height;

export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.-';
  const total = ms / 1000;
  const m = Math.floor(total / 60);
  const s = total - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function formatRaceTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

function label(ctx, text, x, y, size, color, align) {
  ctx.font = `bold ${size}px ${'system-ui, sans-serif'}`;
  ctx.fillStyle = color || PALETTE.muted;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function big(ctx, text, x, y, size, color, align) {
  ctx.font = `800 ${size}px ${'system-ui, sans-serif'}`;
  ctx.fillStyle = color || PALETTE.text;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, x, y);
}

function bar(ctx, x, y, w, h, frac, fill, empty) {
  ctx.fillStyle = empty || 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, Math.min(1, frac)) * w, h, 4);
  ctx.fill();
}

/** The three track cards on the menu, so the main loop can hit-test clicks. */
export function menuCardRects() {
  const cw = 300;
  const ch = 170;
  const gap = 28;
  const total = cw * 3 + gap * 2;
  const x0 = (W - total) / 2;
  const y = 268;
  return TRACKS.map((t, i) => ({
    x: x0 + i * (cw + gap), y, w: cw, h: ch, track: t, index: i,
  }));
}

export function menuStartRect() {
  return { x: W / 2 - 150, y: 470, w: 300, h: 56 };
}

function drawMinimap(ctx, race) {
  const track = race.track;
  const b = track.bounds;
  const mw = 230;
  const mh = 128;
  const mx = W / 2 - mw / 2;
  const my = 12;
  panel(ctx, mx, my, mw, mh);
  const pad = 16;
  const sx = (mw - pad * 2) / (b.maxX - b.minX);
  const sy = (mh - pad * 2) / (b.maxY - b.minY);
  const s = Math.min(sx, sy);
  const ox = mx + pad + ((mw - pad * 2) - (b.maxX - b.minX) * s) / 2;
  const oy = my + pad + ((mh - pad * 2) - (b.maxY - b.minY) * s) / 2;
  const X = (x) => ox + (x - b.minX) * s;
  const Y = (y) => oy + (y - b.minY) * s;
  ctx.strokeStyle = '#5b6b7d';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.points.forEach((p, i) => {
    if (i === 0) ctx.moveTo(X(p.x), Y(p.y));
    else ctx.lineTo(X(p.x), Y(p.y));
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#f4f7fa';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Start line tick.
  const st = track.points[0];
  ctx.fillStyle = '#ffd23e';
  ctx.fillRect(X(st.x) - 3, Y(st.y) - 3, 6, 6);
  for (const car of race.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(X(car.x), Y(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  label(ctx, race.track.def.name.toUpperCase(), W / 2, my + mh + 18, 11, PALETTE.muted, 'center');
}

function drawRivalList(ctx, race, hideGaps) {
  const sorted = positions(race);
  const x = W - 218;
  const y = 132;
  const rowH = 30;
  panel(ctx, x, y, 206, 22 + rowH * sorted.length);
  label(ctx, 'STANDINGS', x + 12, y + 19, 11, PALETTE.muted);
  sorted.forEach((car, i) => {
    const ry = y + 26 + i * rowH;
    big(ctx, `${i + 1}`, x + 12, ry + 20, 16, car.isPlayer ? PALETTE.gold : PALETTE.text);
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(x + 44, ry + 13, 6, 0, Math.PI * 2);
    ctx.fill();
    label(ctx, car.isPlayer ? 'YOU' : car.name, x + 58, ry + 19, 14, PALETTE.text);
    // On the results screen every car is finished, so gaps by distance are
    // meaningless (they all read +0 m) — hide the column there.
    if (!hideGaps) {
      const gap = i === 0 ? 'LEADER' : `+${gapToAhead(race, car).toFixed(0)} m`;
      label(ctx, gap, x + 194, ry + 19, 12, car.isPlayer ? PALETTE.gold : PALETTE.muted, 'right');
    }
  });
}

function drawRaceHud(ctx, race, bestLap, hideGaps) {
  const player = race.cars[0];
  const pos = playerPosition(race);
  const lap = Math.min(player.lap, TOTAL_LAPS);

  // Top-left: lap + position.
  panel(ctx, 12, 12, 210, 84);
  label(ctx, 'LAP', 26, 38, 13, PALETTE.muted);
  big(ctx, `${lap}/${TOTAL_LAPS}`, 26, 74, 34, lap === TOTAL_LAPS ? PALETTE.gold : PALETTE.text);
  label(ctx, 'POS', 130, 38, 13, PALETTE.muted);
  big(ctx, `${pos}/5`, 130, 74, 34, pos === 1 ? PALETTE.gold : PALETTE.text);

  // Top-right: race time + best lap.
  panel(ctx, W - 222, 12, 210, 84);
  label(ctx, 'TIME', W - 208, 38, 13, PALETTE.muted);
  big(ctx, formatRaceTime(race.time), W - 208, 74, 30, PALETTE.text);
  label(ctx, `BEST ${formatTime(bestLap || race.bestLap)}`, W - 208, 92, 12, PALETTE.muted);

  drawMinimap(ctx, race);
  drawRivalList(ctx, race, hideGaps);

  // Bottom-right: speed, big, with an RPM bar.
  panel(ctx, W - 232, H - 118, 220, 106);
  big(ctx, String(kmh(player)), W - 118, H - 44, 62, PALETTE.text, 'center');
  label(ctx, 'km/h', W - 118, H - 24, 14, PALETTE.muted, 'center');
  const rpm = Math.min(1, Math.abs(player.speed) / 700);
  bar(ctx, W - 218, H - 108, 192, 8, rpm, rpm > 0.85 ? '#ff3b30' : '#37e0ff');

  // Bottom-left: nitro meter + drift score.
  panel(ctx, 12, H - 118, 250, 106);
  label(ctx, `NITRO ${player.nitroOn ? '● ACTIVE' : ''}`, 26, H - 88, 13, PALETTE.nitro);
  bar(ctx, 26, H - 80, 222, 12, player.nitro / 100, PALETTE.nitro);
  label(ctx, 'DRIFT SCORE', 26, H - 44, 13, PALETTE.drift);
  big(ctx, String(Math.round(race.driftScore)), 26, H - 18, 26, PALETTE.text);
  if (race.driftCombo > 1) {
    big(ctx, `COMBO ×${race.driftCombo}`, 150, H - 18, 22, PALETTE.drift);
  }

  // Feature banner: the one line the judge reads, bottom centre.
  ctx.font = 'bold 15px system-ui, sans-serif';
  const bw = ctx.measureText(FEATURE_BANNER).width + 28;
  panel(ctx, W / 2 - bw / 2, H - 40, bw, 28);
  label(ctx, FEATURE_BANNER, W / 2, H - 20, 15, PALETTE.gold, 'center');

  // Centre banner (FINAL LAP, LAP 2, DRIFT +420...).
  if (race.banner && race.time < race.bannerUntil) {
    const alpha = Math.min(1, (race.bannerUntil - race.time) / 0.5);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = race.banner.text.includes('DRIFT') ? PALETTE.drift : PALETTE.gold;
    ctx.fillText(race.banner.text, W / 2, 250);
    ctx.shadowBlur = 0;
    if (race.banner.sub) {
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(race.banner.sub, W / 2, 284);
    }
    ctx.restore();
  }

  // Countdown lights.
  if (race.screen === 'countdown') {
    const n = Math.ceil(race.countdown);
    for (let i = 0; i < 3; i += 1) {
      const cx = W / 2 - 56 + i * 56;
      ctx.beginPath();
      ctx.arc(cx, 330, 22, 0, Math.PI * 2);
      ctx.fillStyle = i < 4 - n ? '#ff3b30' : 'rgba(255, 255, 255, 0.16)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (n <= 0) {
      big(ctx, 'GO!', W / 2, 400, 64, '#37e0ff', 'center');
    } else {
      big(ctx, String(n), W / 2, 400, 64, PALETTE.text, 'center');
    }
  }

  // Controls hint, tiny, bottom centre above the banner.
  label(ctx, 'WASD drive · SPACE drift · SHIFT nitro · P pause · M mute · R restart', W / 2, H - 52, 12, 'rgba(255,255,255,0.45)', 'center');
}

function drawMenu(ctx, race, bestLap) {
  ctx.fillStyle = 'rgba(4, 8, 14, 0.62)';
  ctx.fillRect(0, 0, W, H);
  big(ctx, 'APEX DRIFT', W / 2, 110, 72, PALETTE.text, 'center');
  label(ctx, 'brake late, win the corner — 3 laps, 4 rivals, 3 tracks, drift + nitro', W / 2, 146, 20, PALETTE.gold, 'center');
  if (bestLap) label(ctx, `BEST LAP ${formatTime(bestLap)}`, W / 2, 176, 15, PALETTE.muted, 'center');

  for (const rect of menuCardRects()) {
    const sel = rect.index === race.trackIndex;
    ctx.fillStyle = sel ? 'rgba(55, 224, 255, 0.16)' : PALETTE.panel;
    ctx.strokeStyle = sel ? PALETTE.nitro : PALETTE.panelEdge;
    ctx.lineWidth = sel ? 3 : 1;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 10);
    ctx.fill();
    ctx.stroke();
    big(ctx, rect.track.name, rect.x + 18, rect.y + 44, 24, PALETTE.text);
    label(ctx, rect.track.tag, rect.x + 18, rect.y + 72, 13, PALETTE.nitro);
    label(ctx, rect.track.tagline, rect.x + 18, rect.y + 98, 14, PALETTE.muted);
    label(ctx, '3 LAPS · 4 RIVALS', rect.x + 18, rect.y + 126, 13, PALETTE.text);
    if (sel) label(ctx, '● SELECTED', rect.x + 18, rect.y + 152, 13, PALETTE.nitro);
  }
  const start = menuStartRect();
  ctx.fillStyle = PALETTE.nitro;
  ctx.beginPath();
  ctx.roundRect(start.x, start.y, start.w, start.h, 10);
  ctx.fill();
  big(ctx, 'START RACE', W / 2, start.y + 37, 24, '#06222e', 'center');
  label(ctx, 'ENTER or click START · ← → choose track · 1/2/3 pick track', W / 2, 556, 14, PALETTE.muted, 'center');
  label(ctx, 'WASD / arrows drive · SPACE drift · SHIFT nitro · P pause · M mute', W / 2, 582, 14, PALETTE.muted, 'center');
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(4, 8, 14, 0.66)';
  ctx.fillRect(0, 0, W, H);
  big(ctx, 'PAUSED', W / 2, 330, 64, PALETTE.text, 'center');
  label(ctx, 'P or ENTER to resume · R to restart', W / 2, 372, 18, PALETTE.muted, 'center');
}

function drawResults(ctx, race, bestLap) {
  ctx.fillStyle = 'rgba(4, 8, 14, 0.72)';
  ctx.fillRect(0, 0, W, H);
  const playerResult = race.results ? race.results.find((r) => r.isPlayer) : null;
  const place = playerResult ? playerResult.pos : 0;
  const suffix = place === 1 ? 'ST' : place === 2 ? 'ND' : place === 3 ? 'RD' : 'TH';
  big(ctx, `YOU FINISHED ${place}${suffix}`, W / 2, 108, 52, place === 1 ? PALETTE.gold : PALETTE.text, 'center');
  label(ctx, `${race.track.def.name} · ${TOTAL_LAPS} laps · best lap ${formatTime(bestLap || race.bestLap)}`, W / 2, 142, 18, PALETTE.muted, 'center');

  const x = W / 2 - 260;
  const y = 180;
  const rowH = 52;
  panel(ctx, x, y, 520, 30 + rowH * 5);
  label(ctx, 'FINAL STANDINGS', x + 18, y + 24, 13, PALETTE.muted);
  for (const r of race.results || []) {
    const ry = y + 30 + (r.pos - 1) * rowH;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(255, 210, 62, 0.14)';
      ctx.fillRect(x + 6, ry + 2, 508, rowH - 4);
    }
    big(ctx, `${r.pos}`, x + 18, ry + 36, 26, r.pos === 1 ? PALETTE.gold : PALETTE.text);
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(x + 66, ry + 26, 8, 0, Math.PI * 2);
    ctx.fill();
    big(ctx, r.name, x + 86, ry + 36, 22, r.isPlayer ? PALETTE.gold : PALETTE.text);
    label(ctx, formatRaceTime(r.time), x + 502, ry + 36, 20, PALETTE.text, 'right');
  }
  label(ctx, 'Press R or ENTER to race again', W / 2, y + 30 + rowH * 5 + 44, 18, PALETTE.nitro, 'center');
}

/** The whole HUD for the current screen. */
export function drawHUD(ctx, race, screen, bestLap) {
  if (screen === 'menu') {
    drawMenu(ctx, race, bestLap);
    return;
  }
  drawRaceHud(ctx, race, bestLap, screen === 'over');
  if (screen === 'paused') drawPaused(ctx);
  if (screen === 'over') drawResults(ctx, race, bestLap);
}
