// The track: a closed Catmull-Rom loop sampled into a dense polyline, with the
// distance-along-track queries the race logic and the AI both need.
import { TRACK_POINTS } from './config.js';

const SAMPLES_PER_SEGMENT = 24;

/** Catmull-Rom interpolation of four control points at t in [0, 1]. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled track from the control points. */
export function buildTrack() {
  const pts = [];
  const n = TRACK_POINTS.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      pts.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  const cum = [0];
  for (let i = 1; i <= pts.length; i += 1) {
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[pts.length];
  // Tangent angle at each sample, for drawing cars and the racing line.
  const angle = pts.map((_, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length];
    const b = pts[(i + 1) % pts.length];
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  return { pts, cum, angle, length, count: pts.length };
}

/** Wrap a distance along the track into [0, length). */
export function wrapDistance(track, s) {
  let v = s % track.length;
  if (v < 0) v += track.length;
  return v;
}

/** Point and tangent angle at distance s along the track. */
export function pointAt(track, s) {
  const d = wrapDistance(track, s);
  // Binary search the cumulative table.
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid + 1] < d) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, track.count - 1);
  const segLen = track.cum[i + 1] - track.cum[i] || 1;
  const t = (d - track.cum[i]) / segLen;
  const a = track.pts[i];
  const b = track.pts[(i + 1) % track.count];
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, angle: track.angle[i], index: i };
}

/**
 * Nearest sample to (x, y), searching a window around a hint index (the caller's
 * last known index), so it stays cheap and never jumps across the track.
 */
export function nearestOnTrack(track, x, y, hint) {
  const window = 48;
  let best = hint;
  let bestD2 = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (hint + k + track.count) % track.count;
    const p = track.pts[i];
    const dx = p[0] - x;
    const dy = p[1] - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  }
  const p = track.pts[best];
  const dx = x - p[0];
  const dy = y - p[1];
  const nx = Math.cos(track.angle[best] + Math.PI / 2);
  const ny = Math.sin(track.angle[best] + Math.PI / 2);
  return { index: best, distance: Math.sqrt(bestD2), lateral: dx * nx + dy * ny, s: track.cum[best] };
}

/** Signed curvature (rad per unit) a distance ahead: positive bends left. */
export function curvatureAhead(track, s, ahead) {
  const a1 = pointAt(track, s + ahead * 0.4).angle;
  const a2 = pointAt(track, s + ahead).angle;
  let d = a2 - a1;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d / (ahead * 0.6 || 1);
}
