// main.js — Cinder Cup Karting: game states (menu, countdown, race, pause,
// finish), keyboard + mouse input, race officiating (laps, positions, items,
// hazards) and the animation loop. Track, racers, rendering and sound live
// in their own modules.

import { buildTrack, buildScenery, pointAt, ITEM_ROWS, ITEM_LATERALS, BOOST_PADS, SAMPLES } from './track.js';
import { createRacers, stepKart, aiControl, collideKarts, rollItem, useItem, hitKart, speedOf, ITEMS } from './racers.js';
import { prerenderWorld, drawScene, drawHUD, drawMenu, drawHowTo, drawCountdown, drawPause, drawFinish, buttonRects, VIEW } from './render.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const track = buildTrack();
const worldCanvas = prerenderWorld(track, buildScenery(track));
const sound = new SoundBank();

const DIFFICULTIES = [
  { label: 'Casual 🌴', factor: 0.92 },
  { label: 'Club 🏁', factor: 1.0 },
  { label: 'Volcano 🌋', factor: 1.06 },
];

const race = {
  state: 'menu',
  track,
  racers: createRacers(track),
  boxes: [], pads: [], slicks: [], orbs: [], particles: [],
  time: 0, countdown: 0, lastCountBeep: 4,
  totalLaps: 3,
  difficultyIndex: 1,
  difficulty: 1.0,
  difficultyLabel: DIFFICULTIES[1].label,
  message: '', messageTimer: 0,
  muted: false,
  bestTotal: loadBest('cinderCupBestTotal'),
  bestLapEver: loadBest('cinderCupBestLap'),
  shake: 0,
};

const camera = { x: 700, y: 1150, shakeX: 0, shakeY: 0 };
const mouse = { x: -100, y: -100 };
const keys = new Set();
let menuClock = 0;

function loadBest(key) {
  try {
    const v = Number(localStorage.getItem(key));
    return v > 0 ? v : null;
  } catch { return null; }
}
function saveBest(key, value) {
  try { localStorage.setItem(key, String(value)); } catch { /* private mode */ }
}

function setMessage(text, seconds = 2.2) {
  race.message = text;
  race.messageTimer = seconds;
}

// Fresh grid, fresh crates, fresh clock — used by start, restart and menu.
function resetRace(nextState) {
  race.racers = createRacers(track);
  race.boxes = [];
  for (const idx of ITEM_ROWS) {
    for (const lateral of ITEM_LATERALS) {
      const p = pointAt(track, idx, lateral);
      race.boxes.push({ x: p.x, y: p.y, idx, lateral, active: true, timer: 0 });
    }
  }
  race.pads = BOOST_PADS.map((pad) => {
    const p = pointAt(track, pad.idx, pad.lateral);
    return { ...pad, x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx) };
  });
  race.slicks = [];
  race.orbs = [];
  race.particles = [];
  race.time = 0;
  race.countdown = 3.6;
  race.lastCountBeep = 4;
  race.message = '';
  race.messageTimer = 0;
  const player = race.racers[0];
  camera.x = player.x + 120;
  camera.y = player.y;
  race.state = nextState;
  updatePositions();
}

function startRace() {
  sound.ensure();
  resetRace('countdown');
}

// Finished karts rank by finish time; the rest by race progress.
function updatePositions() {
  const ordered = [...race.racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ordered.forEach((k, i) => { k.position = i + 1; });
}

function playerControl() {
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  return {
    throttle: up ? 1 : down ? -1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyK'),
  };
}

function spawnParticles(k, dt) {
  const sp = speedOf(k);
  const emit = (x, y, vx, vy, r, color, life) => {
    if (race.particles.length > 420) return;
    race.particles.push({ x, y, vx, vy, r, color, life, maxLife: life });
  };
  if (k.drifting && sp > 180 && Math.random() < dt * 46) {
    emit(k.x - Math.cos(k.angle) * 18, k.y - Math.sin(k.angle) * 18,
      -k.vx * 0.14 + (Math.random() - 0.5) * 40, -k.vy * 0.14 + (Math.random() - 0.5) * 40,
      6 + Math.random() * 8, k.driftCharge > 0.55 ? '#ffd23d' : '#e8e2d4', 0.55);
  }
  if ((k.offTrack || k.onShortcut) && sp > 120 && Math.random() < dt * 34) {
    emit(k.x, k.y + 8, -k.vx * 0.2 + (Math.random() - 0.5) * 60, -k.vy * 0.2 - 20,
      5 + Math.random() * 9, k.onShortcut ? '#c9a86a' : '#8a7a66', 0.7);
  }
  if (k.boostTimer > 0 && Math.random() < dt * 60) {
    emit(k.x - Math.cos(k.angle) * 30, k.y - Math.sin(k.angle) * 30,
      -Math.cos(k.angle) * 190 + (Math.random() - 0.5) * 50,
      -Math.sin(k.angle) * 190 + (Math.random() - 0.5) * 50,
      4 + Math.random() * 6, Math.random() < 0.5 ? '#ff9a2a' : '#ffd23d', 0.34);
  }
  if (k.spinTimer > 0 && Math.random() < dt * 40) {
    emit(k.x, k.y - 16, (Math.random() - 0.5) * 90, -50 - Math.random() * 50,
      3.5, '#fff3b0', 0.5);
  }
}

// Turn physics/item events into sound, messages and camera shake.
function handleEvents(events) {
  for (const e of events) {
    const mine = e.kart && e.kart.isPlayer;
    if (e.type === 'boost' || e.type === 'driftBoost' || e.type === 'magnet') {
      if (mine) sound.boost();
    } else if (e.type === 'shield') {
      if (mine) sound.shieldUp();
    } else if (e.type === 'soap') {
      if (mine) sound.slickDrop();
    } else if (e.type === 'orb') {
      if (mine) sound.orbLaunch();
    } else if (e.type === 'shieldPop') {
      if (mine) { sound.shieldPop(); setMessage('Bubble shield saved you!'); }
    } else if (e.type === 'spin') {
      if (mine) { sound.hit(); race.shake = 9; setMessage('You spun out!'); }
      else if (e.source === 'playerOrb') setMessage(e.kart.name + ' got sparked! ⚡');
    }
  }
}

function updateRace(dt) {
  race.time += dt;
  const events = [];
  const control = playerControl();

  for (const k of race.racers) {
    const ctrl = k.isPlayer ? control : aiControl(k, dt, track, race);
    stepKart(k, ctrl, dt, track, events);
    spawnParticles(k, dt);

    // Rivals fire their items after a human-ish delay.
    if (!k.isPlayer && k.item && !k.finished) {
      k.aiItemDelay -= dt;
      if (k.aiItemDelay <= 0) useItem(k, race, events);
    }

    // Item crates.
    if (!k.item && !k.finished) {
      for (const box of race.boxes) {
        if (!box.active) continue;
        const dx = k.x - box.x, dy = k.y - box.y;
        if (dx * dx + dy * dy < 44 * 44) {
          box.active = false;
          box.timer = 6;
          k.item = rollItem(k.position);
          k.aiItemDelay = 1.2 + Math.random() * 2.6;
          if (k.isPlayer) {
            sound.pickup();
            setMessage(ITEMS[k.item].icon + ' ' + ITEMS[k.item].label + ' — SPACE to use!');
          }
          break;
        }
      }
    }

    // Lava-vent boost pads.
    k.padCooldown = Math.max(0, (k.padCooldown || 0) - dt);
    if (k.padCooldown === 0 && k.spinTimer <= 0) {
      for (const pad of race.pads) {
        const dx = k.x - pad.x, dy = k.y - pad.y;
        if (dx * dx + dy * dy < 50 * 50) {
          k.boostTimer = Math.max(k.boostTimer, 1.25);
          k.padCooldown = 1.6;
          if (k.isPlayer) { sound.boost(); setMessage('Lava vent boost! 🌋'); }
          break;
        }
      }
    }

    // Lap counting from unwrapped progress; the finish is 3 full loops.
    const newLap = Math.floor(k.progress / SAMPLES) + 1;
    if (newLap > k.lap && !k.finished) {
      const lapTime = race.time - k.lapStart;
      if (k.lap >= 1 && lapTime > 8) {
        k.lapTimes.push(lapTime);
        if (!k.bestLap || lapTime < k.bestLap) k.bestLap = lapTime;
      }
      k.lapStart = race.time;
      k.lap = newLap;
      if (k.isPlayer && newLap <= race.totalLaps) {
        if (newLap === race.totalLaps) { sound.finalLap(); setMessage('🔔 FINAL LAP!'); }
        else { sound.lap(); setMessage('Lap ' + newLap + ' of ' + race.totalLaps); }
      }
    }
    if (!k.finished && k.progress >= race.totalLaps * SAMPLES) {
      k.finished = true;
      k.finishTime = race.time;
      if (k.isPlayer) finishRace();
      else setMessage(k.name + ' finished ' + ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][k.position - 1] + '!');
    }

    // Wrong-way flag: heading against the centreline tangent at speed.
    const tangent = track.pts[k.idx];
    const headingDot = Math.cos(k.angle) * tangent.tx + Math.sin(k.angle) * tangent.ty;
    k.wrongWay = headingDot < -0.45 && speedOf(k) > 70 && !k.finished;
  }

  collideKarts(race.racers);

  for (const box of race.boxes) {
    if (!box.active) {
      box.timer -= dt;
      if (box.timer <= 0) box.active = true;
    }
  }

  // Soap slicks.
  for (const s of race.slicks) {
    s.age += dt;
    for (const k of race.racers) {
      if (k.finished || k.spinTimer > 0) continue;
      if (s.owner === k.id && s.age < 1.1) continue;
      const dx = k.x - s.x, dy = k.y - s.y;
      if (dx * dx + dy * dy < 32 * 32) hitKart(k, events, 'soap');
    }
  }
  race.slicks = race.slicks.filter((s) => s.age < s.life);

  // Spark orbs home in on their target.
  for (const orb of race.orbs) {
    orb.life -= dt;
    const target = race.racers[orb.targetId];
    if (target && !target.finished) {
      const desired = Math.atan2(target.y - orb.y, target.x - orb.x);
      const current = Math.atan2(orb.vy, orb.vx);
      let diff = desired - current;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const turn = Math.max(-3.4 * dt, Math.min(3.4 * dt, diff));
      const speed = 580;
      orb.vx = Math.cos(current + turn) * speed;
      orb.vy = Math.sin(current + turn) * speed;
      const dx = target.x - orb.x, dy = target.y - orb.y;
      if (dx * dx + dy * dy < 40 * 40) {
        hitKart(target, events, orb.owner === 0 ? 'playerOrb' : 'orb');
        orb.life = 0;
      }
    }
    orb.x += orb.vx * dt;
    orb.y += orb.vy * dt;
    if (Math.random() < dt * 50 && race.particles.length < 420) {
      race.particles.push({
        x: orb.x, y: orb.y, vx: 0, vy: 0, r: 4, color: '#ffe14d', life: 0.3, maxLife: 0.3,
      });
    }
  }
  race.orbs = race.orbs.filter((o) => o.life > 0);

  handleEvents(events);
  const before = race.racers[0].position;
  updatePositions();
  if (before !== 1 && race.racers[0].position === 1 && race.time > 4 && race.state === 'race') {
    setMessage('You take the lead! 👑');
  }
}

// Player crossed the line: project the rivals' remaining times for the
// standings table, save bests, and show the podium.
function finishRace() {
  const player = race.racers[0];
  for (const k of race.racers) {
    if (!k.finished) {
      const remaining = race.totalLaps * SAMPLES - k.progress;
      k.finishTime = race.time + Math.max(0.4, remaining / SAMPLES) * 14.5;
      k.finished = true;
      if (!k.bestLap && k.lapTimes.length) k.bestLap = Math.min(...k.lapTimes);
    }
  }
  updatePositions();
  if (!race.bestTotal || player.finishTime < race.bestTotal) {
    race.bestTotal = player.finishTime;
    saveBest('cinderCupBestTotal', race.bestTotal);
  }
  if (player.bestLap && (!race.bestLapEver || player.bestLap < race.bestLapEver)) {
    race.bestLapEver = player.bestLap;
    saveBest('cinderCupBestLap', race.bestLapEver);
  }
  sound.fanfare();
  race.state = 'finish';
}

function updateCamera(dt) {
  let tx, ty;
  if (race.state === 'menu' || race.state === 'howto') {
    const p = pointAt(track, (menuClock * 16) % SAMPLES, 0);
    tx = p.x; ty = p.y;
  } else {
    const player = race.racers[0];
    tx = player.x + player.vx * 0.34;
    ty = player.y + player.vy * 0.34;
  }
  const ease = Math.min(1, dt * (race.state === 'menu' ? 1.6 : 5.2));
  camera.x += (tx - camera.x) * ease;
  camera.y += (ty - camera.y) * ease;
  camera.x = Math.max(VIEW.w / 2 - 60, Math.min(2400 - VIEW.w / 2 + 60, camera.x));
  camera.y = Math.max(VIEW.h / 2 - 60, Math.min(1600 - VIEW.h / 2 + 60, camera.y));
  race.shake = Math.max(0, race.shake - dt * 26);
  camera.shakeX = (Math.random() - 0.5) * race.shake;
  camera.shakeY = (Math.random() - 0.5) * race.shake;
}

function update(dt) {
  menuClock += dt;
  if (race.messageTimer > 0) race.messageTimer -= dt;
  for (const p of race.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.pow(0.4, dt);
    p.vy *= Math.pow(0.4, dt);
  }
  race.particles = race.particles.filter((p) => p.life > 0);

  if (race.state === 'countdown') {
    race.countdown -= dt;
    const beepAt = Math.ceil(race.countdown);
    if (beepAt !== race.lastCountBeep && beepAt >= 1 && beepAt <= 3) {
      race.lastCountBeep = beepAt;
      sound.countBeep(false);
    }
    if (race.countdown <= 0) {
      race.state = 'race';
      race.time = 0;
      for (const k of race.racers) k.lapStart = 0;
      sound.countBeep(true);
      setMessage('GO! GO! GO! 🏁', 1.4);
    }
  } else if (race.state === 'race') {
    // Two physics substeps keep collisions and drift stable at low fps.
    updateRace(dt / 2);
    if (race.state === 'race') updateRace(dt / 2);
  }
  updateCamera(dt);
  const player = race.racers[0];
  sound.update(dt, race.state === 'race' || race.state === 'countdown',
    Math.min(1, speedOf(player) / 640), player.drifting);
}

function draw(time) {
  drawScene(ctx, race, camera, worldCanvas, time);
  if (race.state === 'menu') drawMenu(ctx, race, mouse, time);
  else if (race.state === 'howto') drawHowTo(ctx, race, mouse);
  else {
    drawHUD(ctx, race, time);
    if (race.state === 'countdown') drawCountdown(ctx, race);
    if (race.state === 'pause') drawPause(ctx, race, mouse);
    if (race.state === 'finish') drawFinish(ctx, race, mouse, time);
  }
}

let lastStamp = performance.now();
function frame(stamp) {
  const dt = Math.min(0.05, (stamp - lastStamp) / 1000);
  lastStamp = stamp;
  if (race.state !== 'pause') update(dt);
  draw(stamp / 1000);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------- input
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (VIEW.w / rect.width),
    y: (event.clientY - rect.top) * (VIEW.h / rect.height),
  };
}

function activateButton(id) {
  sound.ensure();
  sound.click();
  if (id === 'start' || id === 'again' || id === 'restart') startRace();
  else if (id === 'difficulty') {
    race.difficultyIndex = (race.difficultyIndex + 1) % DIFFICULTIES.length;
    race.difficulty = DIFFICULTIES[race.difficultyIndex].factor;
    race.difficultyLabel = DIFFICULTIES[race.difficultyIndex].label;
  } else if (id === 'howto') race.state = 'howto';
  else if (id === 'back') race.state = 'menu';
  else if (id === 'mute') race.muted = sound.toggleMute();
  else if (id === 'resume') race.state = 'race';
  else if (id === 'quit') resetRace('menu');
}

canvas.addEventListener('mousemove', (event) => {
  const p = canvasPos(event);
  mouse.x = p.x; mouse.y = p.y;
});

canvas.addEventListener('mousedown', (event) => {
  sound.ensure();
  const p = canvasPos(event);
  mouse.x = p.x; mouse.y = p.y;
  for (const b of buttonRects(race)) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      activateButton(b.id);
      return;
    }
  }
  if (race.state === 'race') {
    const events = [];
    if (useItem(race.racers[0], race, events)) handleEvents(events);
  }
});

window.addEventListener('keydown', (event) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
    event.preventDefault();
  }
  if (event.repeat) return;
  keys.add(event.code);
  sound.ensure();
  if (event.code === 'Space' && race.state === 'race') {
    const events = [];
    if (useItem(race.racers[0], race, events)) handleEvents(events);
  }
  if (event.code === 'Enter' && (race.state === 'menu' || race.state === 'finish')) startRace();
  if ((event.code === 'KeyP' || event.code === 'Escape')) {
    if (race.state === 'race') race.state = 'pause';
    else if (race.state === 'pause') race.state = 'race';
    else if (event.code === 'Escape' && race.state === 'howto') race.state = 'menu';
  }
  if (event.code === 'KeyR' && (race.state === 'race' || race.state === 'pause' || race.state === 'finish')) startRace();
  if (event.code === 'KeyM') race.muted = sound.toggleMute();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

resetRace('menu');
requestAnimationFrame(frame);

// A small, harmless staging hook for automated playtests and screenshots:
// it can read state, start a race, hand the player an item, or move the
// player kart along the circuit. It cannot change standings or times, and
// normal play never touches it.
window.__cinder = {
  snapshot() {
    const p = race.racers[0];
    const aim = pointAt(track, p.idx + 30, 0);
    return {
      state: race.state, time: race.time, countdown: race.countdown,
      lap: p.lap, position: p.position, progress: p.progress, idx: p.idx,
      lateral: p.lateral, angle: p.angle, x: p.x, y: p.y, drifting: p.drifting,
      aimAngle: Math.atan2(aim.y - p.y, aim.x - p.x),
      driftCharge: p.driftCharge, boost: p.boostTimer, offTrack: p.offTrack,
      speed: speedOf(p), item: p.item, finished: p.finished,
      finishTime: p.finishTime, bestLap: p.bestLap,
      racers: race.racers.map((k) => ({ name: k.name, position: k.position, progress: k.progress, item: k.item })),
      slicks: race.slicks.length, orbs: race.orbs.length,
    };
  },
  start() { startRace(); },
  grant(item) { race.racers[0].item = item; },
  warp(progressSamples, lateral = 0) {
    const p = race.racers[0];
    const at = pointAt(track, progressSamples, lateral);
    p.x = at.x; p.y = at.y;
    p.angle = Math.atan2(at.ty, at.tx);
    p.vx = at.tx * 330; p.vy = at.ty * 330;
    p.progress = progressSamples;
    p.idx = ((Math.round(progressSamples) % SAMPLES) + SAMPLES) % SAMPLES;
    p.lap = Math.floor(progressSamples / SAMPLES) + 1;
    p.lapStart = race.time;
    camera.x = p.x; camera.y = p.y;
    updatePositions();
  },
};
