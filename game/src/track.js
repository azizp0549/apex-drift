// The circuits: each track is a closed Catmull-Rom loop through its control points,
// sampled dense so the game can ask "where am I on the track" every frame. Progress
// is measured in pixels along the centreline; lap counting is a wrap of that distance.
import { TRACKS, TRACK_WIDTH } from './config.js';

/** Samples per control-point segment: dense enough that the nearest-point lookup is smooth. */
const SAMPLES_PER_SEGMENT = 28;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

/** Build the dense centreline, cumulative distances and bounds for one track definition. */
export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j += 1) {
      const t = j / SAMPLES_PER_SEGMENT;
      points.push({
        x: catmull(p0[0], p1[0], p2[0], p3[0], t),
        y: catmull(p0[1], p1[1], p2[1], p3[1], t),
      });
    }
  }
  const cum = [0];
  for (let i = 1; i <= points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i % points.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const length = cum[points.length];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    def,
    points,
    cum,
    length,
    width: TRACK_WIDTH,
    bounds: { minX, minY, maxX, maxY },
  };
}

export function buildTracks() {
  return TRACKS.map(buildTrack);
}

/** Wrap a distance onto [0, length). */
export function wrapS(track, s) {
  const l = track.length;
  return ((s % l) + l) % l;
}

/** Centreline point + heading at distance `s` along the track. */
export function pointAt(track, s) {
  const w = wrapS(track, s);
  const pts = track.points;
  const cum = track.cum;
  let lo = 0;
  let hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= w) lo = mid;
    else hi = mid - 1;
  }
  const i = lo;
  const j = (i + 1) % pts.length;
  const segLen = cum[i + 1] - cum[i] || 1;
  const t = (w - cum[i]) / segLen;
  const a = pts[i];
  const b = pts[j];
  const x = a.x + (b.x - a.x) * t;
  const y = a.y + (b.y - a.y) * t;
  return { x, y, angle: Math.atan2(b.y - a.y, b.x - a.x) };
}

/** Signed curvature at distance `s`: how sharply the track turns, for AI braking. */
export function curvatureAt(track, s) {
  const a1 = pointAt(track, s).angle;
  const a2 = pointAt(track, s + 90).angle;
  let d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return Math.abs(d);
}

/**
 * Nearest centreline point to (x, y): the distance along the track, the sideways
 * distance from the centreline, and the sample index. Brute force over the dense
 * samples is cheap at this size and never misses a hairpin.
 */
export function nearestOnTrack(track, x, y) {
  const pts = track.points;
  let best = 0;
  let bestD2 = Infinity;
  for (let i = 0; i < pts.length; i += 1) {
    const dx = pts[i].x - x;
    const dy = pts[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  return { s: track.cum[best], dist: Math.sqrt(bestD2), index: best };
}

/** Start/finish line: the centreline point at s = 0 and its heading. */
export function startLine(track) {
  return pointAt(track, 0);
}
