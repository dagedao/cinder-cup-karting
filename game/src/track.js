// track.js — the Cinder Cup circuit: a closed spline around a volcanic island,
// plus scenery placement, item-box / boost-pad spots and the ash shortcut.

export const WORLD = { w: 2400, h: 1600 };
export const TRACK_WIDTH = 204;
export const SAMPLES = 720;

// Control points of the circuit, clockwise from the start straight (bottom).
const CONTROL = [
  [430, 1240], [900, 1290], [1400, 1260], [1850, 1130], [2110, 880],
  [2120, 580], [1900, 360], [1560, 330], [1330, 540], [1080, 700],
  [860, 520], [700, 320], [430, 300], [260, 520], [250, 860], [300, 1110],
];

// Deterministic RNG so every visit (and every screenshot) sees the same island.
export function mulberry(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centreline with tangents, normals and curvature.
export function buildTrack() {
  const pts = [];
  const n = CONTROL.length;
  const per = SAMPLES / n;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n], p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < per; j++) {
      const [x, y] = catmull(p0, p1, p2, p3, j / per);
      pts.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, curve: 0 });
    }
  }
  let length = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const a = pts[i], b = pts[(i + 1) % SAMPLES], c = pts[(i - 1 + SAMPLES) % SAMPLES];
    let dx = b.x - c.x, dy = b.y - c.y;
    const m = Math.hypot(dx, dy) || 1;
    a.tx = dx / m; a.ty = dy / m; a.nx = -a.ty; a.ny = a.tx;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < SAMPLES; i++) {
    const a = pts[(i - 14 + SAMPLES) % SAMPLES], b = pts[(i + 14) % SAMPLES];
    pts[i].curve = Math.abs(Math.atan2(a.tx * b.ty - a.ty * b.tx, a.tx * b.tx + a.ty * b.ty));
  }
  return { pts, length, width: TRACK_WIDTH, samples: SAMPLES };
}

export function wrapIdx(i) {
  return ((i % SAMPLES) + SAMPLES) % SAMPLES;
}

// Point on the centreline at a fractional sample index, offset sideways.
export function pointAt(track, idxFloat, lateral = 0) {
  const i0 = wrapIdx(Math.floor(idxFloat));
  const i1 = wrapIdx(i0 + 1);
  const f = idxFloat - Math.floor(idxFloat);
  const a = track.pts[i0], b = track.pts[i1];
  return {
    x: a.x + (b.x - a.x) * f + a.nx * lateral,
    y: a.y + (b.y - a.y) * f + a.ny * lateral,
    tx: a.tx, ty: a.ty, nx: a.nx, ny: a.ny, curve: a.curve,
  };
}

// Nearest centreline sample near a hint index (keeps progress honest: a kart
// cannot teleport its race progress by cutting across the island).
export function nearestOnTrack(track, x, y, hint, window = 80) {
  let best = hint, bestD2 = Infinity;
  for (let d = -window; d <= window; d++) {
    const i = wrapIdx(hint + d);
    const p = track.pts[i];
    const dx = x - p.x, dy = y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  }
  const p = track.pts[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { idx: best, dist: Math.sqrt(bestD2), lateral };
}

// Signed smallest delta between two sample indices, in samples.
export function idxDelta(from, to) {
  let d = wrapIdx(to) - wrapIdx(from);
  if (d > SAMPLES / 2) d -= SAMPLES;
  if (d < -SAMPLES / 2) d += SAMPLES;
  return d;
}

// The ash shortcut: a dusty chord cutting the inside of the north-east bend.
// It is shorter but the surface is loose, so it only pays off driven cleanly.
export const SHORTCUT = [
  [1985, 470], [1860, 430], [1720, 400], [1580, 385], [1450, 400],
];

export function distToShortcut(x, y) {
  let best = Infinity;
  for (let i = 0; i < SHORTCUT.length - 1; i++) {
    const [ax, ay] = SHORTCUT[i], [bx, by] = SHORTCUT[i + 1];
    const vx = bx - ax, vy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)));
    const dx = x - (ax + vx * t), dy = y - (ay + vy * t);
    best = Math.min(best, Math.hypot(dx, dy));
  }
  return best;
}

// Item boxes: rows of three across the track at these sample indices.
export const ITEM_ROWS = [120, 300, 470, 640];
export const ITEM_LATERALS = [-58, 0, 58];

// Lava-vent boost pads sit on the racing line out of slow corners.
export const BOOST_PADS = [
  { idx: 196, lateral: 18 }, { idx: 392, lateral: -24 },
  { idx: 548, lateral: 10 }, { idx: 688, lateral: -16 },
];

// Scenery: cinder cones, obsidian rocks, palms and lava pools, kept off track.
export function buildScenery(track) {
  const rnd = mulberry(20261222);
  const items = [];
  const clearOf = (x, y, pad) => {
    for (let i = 0; i < SAMPLES; i += 6) {
      const p = track.pts[i];
      if (Math.hypot(x - p.x, y - p.y) < TRACK_WIDTH / 2 + pad) return false;
    }
    return distToShortcut(x, y) > 70;
  };
  const scatter = (kind, count, pad, rMin, rMax) => {
    let placed = 0, guard = 0;
    while (placed < count && guard++ < count * 60) {
      const x = 70 + rnd() * (WORLD.w - 140);
      const y = 70 + rnd() * (WORLD.h - 140);
      if (!clearOf(x, y, pad)) continue;
      items.push({ kind, x, y, r: rMin + rnd() * (rMax - rMin), rot: rnd() * Math.PI * 2, shade: rnd() });
      placed++;
    }
  };
  scatter('cone', 9, 90, 70, 150);      // cinder cones
  scatter('lava', 7, 60, 46, 96);       // lava pools
  scatter('rock', 46, 26, 12, 34);      // obsidian rocks
  scatter('palm', 34, 30, 20, 30);      // scorched palms
  scatter('tuft', 90, 8, 7, 14);        // ash grass tufts
  // The great cone inside the loop, the island's landmark.
  items.push({ kind: 'greatcone', x: 1180, y: 1010, r: 215, rot: 0.4, shade: 0.5 });
  items.push({ kind: 'lava', x: 1180, y: 1010, r: 62, rot: 0, shade: 0.2 });
  return items;
}

// Sponsor banners along the start straight and the big corners (original names).
export const BANNERS = [
  { idx: 8, side: -1, text: 'CINDER CUP' },
  { idx: 40, side: 1, text: 'EMBER COLA' },
  { idx: 205, side: -1, text: 'ASH & SONS TYRES' },
  { idx: 360, side: 1, text: 'MAGMA MOTORS' },
  { idx: 520, side: -1, text: 'PUMICE AIR' },
  { idx: 665, side: 1, text: 'BASALT BANK' },
];
