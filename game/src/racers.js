// racers.js — the eight drivers, kart physics (drift, boost, surfaces),
// rival AI with rubber-banding, and the four original pickup items.

import { pointAt, nearestOnTrack, idxDelta, distToShortcut, TRACK_WIDTH } from './track.js';

export const RACER_DEFS = [
  { name: 'YOU', color: '#ff7a28', dark: '#b34a10', helmet: '#fff3e0', skill: 1.0 },
  { name: 'PIPPA', color: '#e63b5f', dark: '#9c1f3c', helmet: '#ffe3ec', skill: 0.985 },
  { name: 'BRUNO', color: '#2f9e6e', dark: '#1c6445', helmet: '#e2f5ea', skill: 0.975 },
  { name: 'YUKI', color: '#3a7bd5', dark: '#24548f', helmet: '#e6f0ff', skill: 0.99 },
  { name: 'OMAR', color: '#f2c230', dark: '#a97f14', helmet: '#fff7da', skill: 0.965 },
  { name: 'LENA', color: '#8a5fd6', dark: '#5b3a99', helmet: '#efe7ff', skill: 0.98 },
  { name: 'TITO', color: '#25b8b0', dark: '#147a74', helmet: '#e0faf8', skill: 0.955 },
  { name: 'GRETA', color: '#e8e4da', dark: '#8f887a', helmet: '#3a342c', skill: 0.97 },
];

export const ITEMS = {
  flask: { label: 'Ember Flask', icon: '🔥', hint: 'a burst of volcanic boost' },
  bubble: { label: 'Bubble Shield', icon: '🫧', hint: 'blocks one hit' },
  soap: { label: 'Soap Slick', icon: '🧼', hint: 'dropped behind you' },
  orb: { label: 'Spark Orb', icon: '✦', hint: 'hunts the kart ahead' },
  magnet: { label: 'Magnet Charm', icon: '🧲', hint: 'pulls you to the pack' },
};

const BASE_TOP = 468;          // px/s on tarmac
export const BOOST_TOP = 640;

export function createRacers(track) {
  // Two-by-four starting grid just behind the start line (sample 0).
  return RACER_DEFS.map((def, i) => {
    const row = Math.floor(i / 2), col = i % 2;
    const idx = -26 - row * 17;
    const lateral = col === 0 ? -46 : 46;
    const p = pointAt(track, idx, lateral);
    return {
      ...def, id: i, isPlayer: i === 0,
      x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx),
      vx: 0, vy: 0, speed: 0,
      idx: ((idx % 720) + 720) % 720, lateral,
      progress: idx, lap: 1, lapStart: 0, lapTimes: [], bestLap: null,
      position: i + 1, finished: false, finishTime: null,
      item: null, itemTimer: 0,
      boostTimer: 0, shieldTimer: 0, spinTimer: 0, magnetTimer: 0,
      drifting: false, driftDir: 0, driftCharge: 0,
      offTrack: false, onShortcut: false, wrongWay: false,
      aiOffset: (i % 3 - 1) * 34, aiWobble: i * 1.7, aiItemDelay: 0,
      steerVis: 0, hitFlash: 0,
    };
  });
}

export function speedOf(k) { return Math.hypot(k.vx, k.vy); }

function angleLerpTurn(current, target, maxStep) {
  let d = target - current;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return current + Math.max(-maxStep, Math.min(maxStep, d));
}

// One physics step. control = {throttle -1..1, steer -1..1, drift bool}.
// events collects strings the caller turns into sound/particles.
export function stepKart(k, control, dt, track, events) {
  const near = nearestOnTrack(track, k.x, k.y, k.idx);
  const delta = idxDelta(k.idx, near.idx);
  k.progress += delta;
  k.idx = near.idx;
  k.lateral = near.lateral;
  k.onShortcut = near.dist > TRACK_WIDTH / 2 && distToShortcut(k.x, k.y) < 56;
  k.offTrack = near.dist > TRACK_WIDTH / 2 + 6 && !k.onShortcut;

  const fx = Math.cos(k.angle), fy = Math.sin(k.angle);
  const fwdSpeed = k.vx * fx + k.vy * fy;
  k.speed = fwdSpeed;

  if (k.spinTimer > 0) {
    k.spinTimer -= dt;
    k.angle += dt * 11 * (k.spinDir || 1);
    k.vx *= Math.pow(0.12, dt);
    k.vy *= Math.pow(0.12, dt);
    k.drifting = false; k.driftCharge = 0;
    integrate(k, dt);
    return;
  }

  // Surface caps: tarmac fast, ash shortcut loose, deep ash slow.
  let top = BASE_TOP * (k.isPlayer ? 1 : k.skill);
  if (k.boostTimer > 0) { top = BOOST_TOP; k.boostTimer -= dt; }
  if (k.onShortcut) top = Math.min(top, 372);
  if (k.offTrack) top = Math.min(top, 215);

  const steering = control.steer;
  k.steerVis += (steering - k.steerVis) * Math.min(1, dt * 10);

  // Drift: hold drift while steering at speed; charge, then release for boost.
  const wantDrift = control.drift && Math.abs(steering) > 0.25 && fwdSpeed > 210;
  if (wantDrift && !k.drifting) { k.drifting = true; k.driftDir = Math.sign(steering); k.driftCharge = 0; }
  if (k.drifting) {
    if (!control.drift || fwdSpeed < 130) {
      if (k.driftCharge > 0.55) {
        k.boostTimer = Math.max(k.boostTimer, 0.55 + Math.min(0.9, k.driftCharge * 0.45));
        events.push({ type: 'driftBoost', kart: k });
      }
      k.drifting = false; k.driftCharge = 0;
    } else {
      k.driftCharge = Math.min(2.2, k.driftCharge + dt);
    }
  }

  const speedFactor = Math.max(0, Math.min(1, Math.abs(fwdSpeed) / 240));
  const turnRate = (k.drifting ? 2.55 : 1.95) * speedFactor;
  const steerInput = k.drifting ? k.driftDir * (0.55 + 0.45 * Math.abs(steering)) : steering;
  k.angle += steerInput * turnRate * dt * (fwdSpeed < 0 ? -1 : 1);

  // Engine / brake / reverse.
  let accel = 0;
  if (control.throttle > 0) accel = 340 * control.throttle * (fwdSpeed < top ? 1 : 0);
  else if (control.throttle < 0) accel = fwdSpeed > 30 ? -520 : -190;
  if (k.boostTimer > 0) accel += 620;
  if (k.magnetTimer > 0) { accel += 260; k.magnetTimer -= dt; }

  const nfx = Math.cos(k.angle), nfy = Math.sin(k.angle);
  k.vx += nfx * accel * dt;
  k.vy += nfy * accel * dt;

  // Grip: kill sideways velocity, less of it while drifting (that is the slide).
  const latX = -nfy, latY = nfx;
  const latSpeed = k.vx * latX + k.vy * latY;
  const grip = k.drifting ? 2.1 : 9.5;
  const kill = latSpeed * Math.min(1, grip * dt);
  k.vx -= latX * kill;
  k.vy -= latY * kill;

  // Drag toward the surface top speed; rolling resistance when coasting.
  const sp = speedOf(k);
  const dragK = sp > top ? 2.6 : (control.throttle === 0 ? 0.55 : 0.12);
  const drag = Math.pow(Math.exp(-dragK), dt);
  k.vx *= drag; k.vy *= drag;
  if (k.offTrack) { k.vx *= Math.pow(0.55, dt); k.vy *= Math.pow(0.55, dt); }

  if (k.shieldTimer > 0) k.shieldTimer -= dt;
  if (k.hitFlash > 0) k.hitFlash -= dt;
  integrate(k, dt);
}

function integrate(k, dt) {
  k.x += k.vx * dt;
  k.y += k.vy * dt;
  k.x = Math.max(40, Math.min(2360, k.x));
  k.y = Math.max(40, Math.min(1560, k.y));
}

// Kart-to-kart bumps: soft circles, momentum shared, nobody gets launched.
export function collideKarts(racers) {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = 44;
      if (d === 0 || d >= min) continue;
      const nx = dx / d, ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -rel * 0.55;
        a.vx -= nx * impulse; a.vy -= ny * impulse;
        b.vx += nx * impulse; b.vy += ny * impulse;
      }
    }
  }
}

// Rival brain: chase a point ahead on the centreline, brake for curvature,
// dodge slicks a little, and rubber-band gently so races stay close but fair.
export function aiControl(k, dt, track, race) {
  k.aiWobble += dt * 0.7;
  const look = 26 + speedOf(k) * 0.055;
  let offset = k.aiOffset + Math.sin(k.aiWobble) * 22;
  // Steer around soap slicks just ahead.
  for (const s of race.slicks) {
    const dx = s.x - k.x, dy = s.y - k.y;
    if (dx * dx + dy * dy < 130 * 130) offset += (k.lateral > 0 ? 46 : -46);
  }
  const target = pointAt(track, k.idx + look, Math.max(-72, Math.min(72, offset)));
  const desired = Math.atan2(target.y - k.y, target.x - k.x);
  let diff = desired - k.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  const aheadCurve = pointAt(track, k.idx + 34).curve + pointAt(track, k.idx + 58).curve;
  const player = race.racers[0];
  const gap = (player.progress - k.progress) / 720;   // in laps
  const band = Math.max(0.93, Math.min(1.07, 1 + gap * 0.16));
  const difficulty = race.difficulty;                  // 0.92 / 1 / 1.06
  let throttle = 1;
  const targetSpeed = BASE_TOP * k.skill * band * difficulty * (aheadCurve > 0.85 ? 0.62 : aheadCurve > 0.5 ? 0.8 : 1);
  if (speedOf(k) > targetSpeed + 26) throttle = 0.15;
  if (Math.abs(diff) > 1.15) throttle = 0.35;
  const drift = Math.abs(steer) > 0.72 && speedOf(k) > 300 && aheadCurve > 0.55;
  return { throttle, steer, drift };
}

// Weighted item roll: leaders get defence, tail-enders get comebacks.
export function rollItem(position, rnd = Math.random) {
  const table = position <= 2
    ? [['soap', 0.34], ['bubble', 0.34], ['flask', 0.2], ['orb', 0.12]]
    : position <= 5
      ? [['flask', 0.3], ['orb', 0.28], ['bubble', 0.2], ['soap', 0.22]]
      : [['flask', 0.34], ['magnet', 0.26], ['orb', 0.26], ['bubble', 0.14]];
  let r = rnd();
  for (const [name, w] of table) { if (r < w) return name; r -= w; }
  return 'flask';
}

// Fire the held item. race = {racers, slicks, orbs}; events for sound/fx.
export function useItem(k, race, events) {
  if (!k.item || k.finished) return false;
  const item = k.item;
  k.item = null;
  if (item === 'flask') {
    k.boostTimer = Math.max(k.boostTimer, 2.1);
    events.push({ type: 'boost', kart: k });
  } else if (item === 'bubble') {
    k.shieldTimer = 9;
    events.push({ type: 'shield', kart: k });
  } else if (item === 'soap') {
    const bx = k.x - Math.cos(k.angle) * 46, by = k.y - Math.sin(k.angle) * 46;
    race.slicks.push({ x: bx, y: by, owner: k.id, age: 0, life: 26 });
    events.push({ type: 'soap', kart: k });
  } else if (item === 'magnet') {
    k.magnetTimer = 3.2;
    k.boostTimer = Math.max(k.boostTimer, 1.1);
    events.push({ type: 'magnet', kart: k });
  } else if (item === 'orb') {
    const ahead = race.racers
      .filter((r) => r.id !== k.id && !r.finished && r.progress > k.progress - 6)
      .sort((a, b) => a.progress - b.progress)[0];
    race.orbs.push({
      x: k.x + Math.cos(k.angle) * 40, y: k.y + Math.sin(k.angle) * 40,
      vx: Math.cos(k.angle) * 520, vy: Math.sin(k.angle) * 520,
      targetId: ahead ? ahead.id : -1, owner: k.id, life: 7,
    });
    events.push({ type: 'orb', kart: k });
  }
  return true;
}

// A hit spins you exactly once — unless a bubble shield eats it.
export function hitKart(k, events, source) {
  if (k.finished || k.spinTimer > 0) return false;
  if (k.shieldTimer > 0) {
    k.shieldTimer = 0;
    k.hitFlash = 0.3;
    events.push({ type: 'shieldPop', kart: k, source });
    return true;
  }
  k.spinTimer = 1.15;
  k.spinDir = Math.random() < 0.5 ? -1 : 1;
  k.boostTimer = 0;
  k.hitFlash = 0.4;
  events.push({ type: 'spin', kart: k, source });
  return true;
}

export { angleLerpTurn };
