// render.js — all drawing: the pre-rendered volcanic island, karts with
// drivers, particles, HUD (lap counter, position, minimap, item slot),
// menus, countdown lights and the finish podium.

import { WORLD, TRACK_WIDTH, SAMPLES, pointAt, mulberry, SHORTCUT, BANNERS } from './track.js';
import { ITEMS, speedOf } from './racers.js';

export const VIEW = { w: 1280, h: 800 };

export function formatTime(seconds) {
  if (seconds == null || !isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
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

function trackPath(ctx, track) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES; i += 2) {
    const p = track.pts[i % SAMPLES];
    if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
}

// ---------------------------------------------------------------- island art
export function prerenderWorld(track, scenery) {
  const c = document.createElement('canvas');
  c.width = WORLD.w; c.height = WORLD.h;
  const ctx = c.getContext('2d');
  const rnd = mulberry(777);

  // Sea, then the island: pale ash shore into dark basalt.
  const sea = ctx.createLinearGradient(0, 0, 0, WORLD.h);
  sea.addColorStop(0, '#1d4e5e'); sea.addColorStop(1, '#12333f');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, WORLD.w, WORLD.h);
  ctx.strokeStyle = 'rgba(190,230,235,0.16)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 90; i++) {
    const x = rnd() * WORLD.w, y = rnd() * WORLD.h, len = 26 + rnd() * 60;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y + (rnd() - 0.5) * 8); ctx.stroke();
  }
  const island = (rx, ry, fill) => {
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.08) {
      const wobble = 1 + Math.sin(a * 5 + 1.3) * 0.022 + Math.sin(a * 9) * 0.014;
      const x = WORLD.w / 2 + Math.cos(a) * rx * wobble;
      const y = WORLD.h / 2 + Math.sin(a) * ry * wobble;
      if (a === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  };
  island(1175, 775, '#c9b18c'); // ash shore
  island(1145, 748, '#6e5a44');
  island(1115, 720, '#4c3b2e');
  // Basalt mottling and glowing ember cracks.
  for (let i = 0; i < 2600; i++) {
    const x = 90 + rnd() * (WORLD.w - 180), y = 80 + rnd() * (WORLD.h - 160);
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,0.13)' : 'rgba(255,220,180,0.05)';
    ctx.beginPath(); ctx.arc(x, y, 2 + rnd() * 9, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,96,24,0.5)';
  for (let i = 0; i < 46; i++) {
    let x = 200 + rnd() * (WORLD.w - 400), y = 160 + rnd() * (WORLD.h - 320);
    ctx.lineWidth = 1.6 + rnd() * 1.8;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) { x += (rnd() - 0.5) * 90; y += (rnd() - 0.5) * 60; ctx.lineTo(x, y); }
    ctx.stroke();
  }

  // The dusty ash shortcut chord.
  ctx.beginPath();
  SHORTCUT.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = '#8a6f4d'; ctx.lineWidth = 96; ctx.stroke();
  ctx.strokeStyle = '#a1815a'; ctx.lineWidth = 78; ctx.stroke();
  ctx.setLineDash([16, 22]);
  ctx.strokeStyle = 'rgba(70,50,30,0.55)'; ctx.lineWidth = 34; ctx.stroke();
  ctx.setLineDash([]);

  // Track ribbon: cream edge, crimson kerb, asphalt, dashed centre line.
  const ribbon = (width, style, dash) => {
    trackPath(ctx, track);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  ribbon(TRACK_WIDTH + 26, '#e8dcc4');
  ribbon(TRACK_WIDTH + 14, '#b23a2e');
  ribbon(TRACK_WIDTH, '#3d4048');
  ribbon(TRACK_WIDTH - 14, '#454953');
  ribbon(5, 'rgba(255,255,255,0.5)', [26, 30]);
  // Tyre marks through the corners.
  ctx.strokeStyle = 'rgba(12,12,16,0.28)';
  for (const lat of [-34, 30]) {
    ctx.beginPath();
    for (let i = 0; i <= SAMPLES; i += 3) {
      const p = pointAt(track, i, lat + Math.sin(i * 0.02) * 10);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.lineWidth = 9;
    ctx.stroke();
  }

  drawStartLine(ctx, track);
  for (const item of scenery) drawSceneryItem(ctx, item, rnd);
  for (const b of BANNERS) drawBanner(ctx, track, b);
  return c;
}

function drawStartLine(ctx, track) {
  const rows = 3, cols = 10, cellW = TRACK_WIDTH / cols, cellH = 15;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const p = pointAt(track, r * 1.15, -TRACK_WIDTH / 2 + cellW * (col + 0.5));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.ty, p.tx));
      ctx.fillStyle = (r + col) % 2 ? '#14151a' : '#f4f1e8';
      ctx.fillRect(-cellH / 2, -cellW / 2, cellH, cellW);
      ctx.restore();
    }
  }
  // Grid slots painted behind the line.
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 2), col = i % 2;
    const p = pointAt(track, -26 - row * 17, col === 0 ? -46 : 46);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.strokeRect(-30, -27, 60, 54);
    ctx.restore();
  }
}

function drawSceneryItem(ctx, item, rnd) {
  const { kind, x, y, r, rot, shade } = item;
  ctx.save();
  ctx.translate(x, y);
  if (kind === 'cone' || kind === 'greatcone') {
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#7a5c40'); g.addColorStop(0.55, '#57402c'); g.addColorStop(1, '#38281a');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    for (let i = 0; i < 12; i++) {
      const a = rot + (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3);
      ctx.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
      ctx.stroke();
    }
    ctx.fillStyle = '#2c1c10';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff6a1a';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffc23d';
    ctx.beginPath(); ctx.arc(-r * 0.04, -r * 0.04, r * 0.08, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'lava') {
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
    g.addColorStop(0, '#ffd23d'); g.addColorStop(0.45, '#ff7a1a'); g.addColorStop(1, '#c33d08');
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.35) {
      const rr = r * (0.78 + 0.24 * Math.sin(a * 3 + rot * 4));
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr * 0.8;
      if (a === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(60,20,8,0.8)';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc((rnd() - 0.5) * r, (rnd() - 0.5) * r * 0.7, 3 + rnd() * 7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'rock') {
    ctx.rotate(rot);
    ctx.fillStyle = shade < 0.5 ? '#2e2a33' : '#3b3644';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const rr = r * (0.7 + 0.4 * Math.sin(i * 2.7 + rot));
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.3, r * 0.32, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'palm') {
    ctx.strokeStyle = '#5d4630';
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(6, -8, 12, -16); ctx.stroke();
    ctx.strokeStyle = shade < 0.5 ? '#3f7d3a' : '#57934a';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const a = rot + (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(12, -16);
      ctx.quadraticCurveTo(12 + Math.cos(a) * r * 0.8, -16 + Math.sin(a) * r * 0.8 - 6,
        12 + Math.cos(a) * r * 1.25, -16 + Math.sin(a) * r * 1.25 + 8);
      ctx.stroke();
    }
  } else if (kind === 'tuft') {
    ctx.strokeStyle = 'rgba(146,160,92,0.85)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = rot + i * 1.05;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r - 4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawBanner(ctx, track, banner) {
  const p = pointAt(track, banner.idx, banner.side * (TRACK_WIDTH / 2 + 46));
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(p.ty, p.tx));
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, -86, -17, 172, 40, 6); ctx.fill();
  ctx.fillStyle = banner.side < 0 ? '#8c2f1d' : '#1f4d5a';
  roundRect(ctx, -88, -21, 176, 40, 6); ctx.fill();
  ctx.strokeStyle = '#f3e2c2'; ctx.lineWidth = 2.5;
  roundRect(ctx, -88, -21, 176, 40, 6); ctx.stroke();
  ctx.fillStyle = '#fff6e3';
  ctx.font = 'bold 19px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(banner.text, 0, 0);
  ctx.restore();
}

// ------------------------------------------------------------------- karts
export function drawKart(ctx, k, time) {
  ctx.save();
  ctx.translate(k.x, k.y);
  // Soft shadow first, unrotated.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(3, 7, 30, 19, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(k.angle);

  // Boost flames.
  if (k.boostTimer > 0) {
    const flick = 26 + Math.sin(time * 46 + k.id * 3) * 9;
    for (const side of [-9, 9]) {
      const g = ctx.createLinearGradient(-26, side, -26 - flick, side);
      g.addColorStop(0, '#fff3b0'); g.addColorStop(0.4, '#ff9a2a'); g.addColorStop(1, 'rgba(230,60,10,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-25, side - 5); ctx.lineTo(-26 - flick, side); ctx.lineTo(-25, side + 5);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels (front pair steers).
  const wheel = (x, y, steer) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steer);
    ctx.fillStyle = '#17181c';
    roundRect(ctx, -9, -5.5, 18, 11, 4); ctx.fill();
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  };
  wheel(17, -19, k.steerVis * 0.45);
  wheel(17, 19, k.steerVis * 0.45);
  wheel(-17, -20, 0);
  wheel(-17, 20, 0);

  // Body: nose, side pods, cockpit, spoiler.
  ctx.fillStyle = k.dark;
  roundRect(ctx, -26, -17, 52, 34, 12); ctx.fill();
  ctx.fillStyle = k.color;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(28, -13, 12, -15);
  ctx.lineTo(-14, -15);
  ctx.quadraticCurveTo(-25, -14, -25, 0);
  ctx.quadraticCurveTo(-25, 14, -14, 15);
  ctx.lineTo(12, 15);
  ctx.quadraticCurveTo(28, 13, 30, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.moveTo(29, 0); ctx.quadraticCurveTo(20, -6, 6, -6); ctx.lineTo(6, 6);
  ctx.quadraticCurveTo(20, 6, 29, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = k.dark;
  roundRect(ctx, -8, -21, 24, 8, 4); ctx.fill();
  roundRect(ctx, -8, 13, 24, 8, 4); ctx.fill();
  // Spoiler.
  ctx.fillStyle = '#22242b';
  roundRect(ctx, -31, -21, 8, 42, 3); ctx.fill();
  ctx.fillStyle = k.color;
  roundRect(ctx, -31, -21, 8, 42, 3);
  ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1;
  // Seat and driver.
  ctx.fillStyle = '#26282f';
  roundRect(ctx, -17, -11, 24, 22, 7); ctx.fill();
  ctx.fillStyle = k.dark;
  ctx.beginPath(); ctx.arc(-6, 0, 9.5, 0, Math.PI * 2); ctx.fill();   // torso
  ctx.fillStyle = k.helmet;
  ctx.beginPath(); ctx.arc(-3, 0, 8.6, 0, Math.PI * 2); ctx.fill();   // helmet
  ctx.fillStyle = '#20242e';
  ctx.beginPath(); ctx.arc(1.5, 0, 5.2, -0.9, 0.9); ctx.closePath(); ctx.fill(); // visor
  ctx.strokeStyle = k.color; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-3, 0, 8.6, Math.PI * 0.65, Math.PI * 1.35); ctx.stroke();
  // Racing number on the nose.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(17, 0, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#22242b';
  ctx.font = 'bold 10px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(String(k.id + 1), 17, 0.5);

  if (k.hitFlash > 0) {
    ctx.globalAlpha = Math.min(0.7, k.hitFlash * 1.6);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(0, 0, 32, 22, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  // Shield bubble and magnet rings ride above the kart, screen-aligned.
  if (k.shieldTimer > 0) {
    const pulse = 40 + Math.sin(time * 6 + k.id) * 3;
    ctx.strokeStyle = 'rgba(140,220,255,0.9)';
    ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(140,220,255,0.16)';
    ctx.beginPath(); ctx.arc(k.x, k.y, pulse, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.arc(k.x - 14, k.y - 16, 6, 0, Math.PI * 2); ctx.fill();
  }
  if (k.magnetTimer > 0) {
    ctx.strokeStyle = 'rgba(255,90,90,0.75)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 2; i++) {
      const r = 34 + ((time * 60 + i * 22) % 44);
      ctx.globalAlpha = 1 - (r - 34) / 44;
      ctx.beginPath(); ctx.arc(k.x, k.y, r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  // Name tag so rivals read as people, not traffic.
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const label = k.isPlayer ? '▼ YOU' : k.name;
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = k.isPlayer ? 'rgba(255,122,40,0.92)' : 'rgba(18,16,20,0.68)';
  roundRect(ctx, k.x - w / 2, k.y - 52, w, 17, 8); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, k.x, k.y - 43);
}

// ------------------------------------------------------------------- scene
export function drawScene(ctx, race, camera, worldCanvas, time) {
  ctx.fillStyle = '#12333f';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.save();
  ctx.translate(VIEW.w / 2 - camera.x + (camera.shakeX || 0), VIEW.h / 2 - camera.y + (camera.shakeY || 0));
  ctx.drawImage(worldCanvas, 0, 0);

  // Lava-vent boost pads.
  for (const pad of race.pads) {
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    const glow = 0.55 + Math.sin(time * 7 + pad.idx) * 0.25;
    ctx.fillStyle = 'rgba(255,106,26,' + glow.toFixed(3) + ')';
    roundRect(ctx, -34, -30, 68, 60, 10); ctx.fill();
    ctx.strokeStyle = '#ffd23d'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for (const off of [-16, 4]) {
      ctx.beginPath();
      ctx.moveTo(off - 8, -18); ctx.lineTo(off + 10, 0); ctx.lineTo(off - 8, 18);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Soap slicks.
  for (const s of race.slicks) {
    const fade = Math.min(1, s.life - s.age);
    ctx.globalAlpha = 0.85 * fade;
    const g = ctx.createRadialGradient(s.x - 6, s.y - 6, 3, s.x, s.y, 30);
    g.addColorStop(0, '#eaf7ff'); g.addColorStop(0.5, '#a8d8f0'); g.addColorStop(1, 'rgba(120,180,220,0.25)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(s.x, s.y, 31, 24, s.x * 0.01, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(s.x + Math.sin(i * 2.4 + s.x) * 15, s.y + Math.cos(i * 1.9) * 10, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Item boxes: floating ember crates with a question mark.
  for (const box of race.boxes) {
    if (!box.active) continue;
    const bob = Math.sin(time * 3.4 + box.idx * 0.7 + box.lateral) * 5;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(box.x, box.y + 16, 17, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.rotate(Math.sin(time * 2.2 + box.idx) * 0.16);
    const g = ctx.createLinearGradient(-18, -18, 18, 18);
    g.addColorStop(0, '#ffd23d'); g.addColorStop(0.55, '#ff8a2a'); g.addColorStop(1, '#e6531a');
    ctx.fillStyle = g;
    roundRect(ctx, -18, -18, 36, 36, 8); ctx.fill();
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 3;
    roundRect(ctx, -18, -18, 36, 36, 8); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,50,10,0.65)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(18, 0); ctx.moveTo(0, -18); ctx.lineTo(0, 18); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }

  // Particles under the karts (dust, smoke), sparks above handled by order.
  for (const p of race.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife)) * 0.75;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  const sorted = [...race.racers].sort((a, b) => a.y - b.y);
  for (const k of sorted) drawKart(ctx, k, time);

  // Spark orbs hunting their target.
  for (const orb of race.orbs) {
    const g = ctx.createRadialGradient(orb.x, orb.y, 1, orb.x, orb.y, 20);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, '#ffe14d'); g.addColorStop(1, 'rgba(255,150,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(orb.x, orb.y, 20, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff7cc'; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const a = time * 14 + i * 1.26;
      ctx.beginPath();
      ctx.moveTo(orb.x + Math.cos(a) * 7, orb.y + Math.sin(a) * 7);
      ctx.lineTo(orb.x + Math.cos(a) * 15, orb.y + Math.sin(a) * 15);
      ctx.stroke();
    }
  }

  drawGantry(ctx, race.track);
  ctx.restore();

  // Gentle vignette for focus.
  const v = ctx.createRadialGradient(VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.42, VIEW.w / 2, VIEW.h / 2, VIEW.h * 0.95);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(10,5,2,0.42)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
}

function drawGantry(ctx, track) {
  const a = pointAt(track, 2, -TRACK_WIDTH / 2 - 26);
  const b = pointAt(track, 2, TRACK_WIDTH / 2 + 26);
  ctx.strokeStyle = '#2b2d34';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.fillStyle = '#1d1f26';
  for (const p of [a, b]) { ctx.beginPath(); ctx.arc(p.x, p.y, 15, 0, Math.PI * 2); ctx.fill(); }
  const mid = pointAt(track, 2, 0);
  ctx.save();
  ctx.translate(mid.x, mid.y);
  ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x));
  ctx.fillStyle = '#8c2f1d';
  roundRect(ctx, -118, -21, 236, 42, 8); ctx.fill();
  ctx.strokeStyle = '#ffd9a0'; ctx.lineWidth = 3;
  roundRect(ctx, -118, -21, 236, 42, 8); ctx.stroke();
  ctx.fillStyle = '#fff6e3';
  ctx.font = 'bold 25px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('🏁 CINDER CUP 🏁', 0, 1);
  ctx.restore();
}

// --------------------------------------------------------------------- HUD
function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = 'rgba(16,12,14,' + alpha + ')';
  roundRect(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,180,110,0.45)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, 12); ctx.stroke();
}

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export function drawHUD(ctx, race, time) {
  const player = race.racers[0];

  // Lap counter and times, top-left.
  panel(ctx, 16, 14, 238, 104);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffb26b';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.fillText('LAP', 32, 42);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px "Trebuchet MS", sans-serif';
  ctx.fillText(Math.min(player.lap, race.totalLaps) + ' / ' + race.totalLaps, 88, 56);
  ctx.font = '15px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#e8d9c4';
  ctx.fillText('Time  ' + formatTime(race.time), 32, 84);
  ctx.fillText('Best  ' + formatTime(player.bestLap), 142, 84);
  ctx.fillStyle = '#b9a58c';
  ctx.font = '13px "Trebuchet MS", sans-serif';
  ctx.fillText('Last lap  ' + formatTime(player.lapTimes[player.lapTimes.length - 1]), 32, 106);

  // Position and live standings, top-right.
  panel(ctx, VIEW.w - 218, 14, 202, 262);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffb26b';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.fillText('POSITION', VIEW.w - 117, 40);
  ctx.fillStyle = player.position === 1 ? '#ffd23d' : '#ffffff';
  ctx.font = 'bold 52px "Trebuchet MS", sans-serif';
  ctx.fillText(ORDINALS[player.position - 1], VIEW.w - 117, 92);
  const ordered = [...race.racers].sort((a, b) => a.position - b.position);
  ordered.forEach((k, i) => {
    const y = 122 + i * 19;
    ctx.fillStyle = k.color;
    roundRect(ctx, VIEW.w - 200, y - 11, 14, 14, 4); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = k.isPlayer ? '#ffd9a0' : '#e8d9c4';
    ctx.font = (k.isPlayer ? 'bold ' : '') + '14px "Trebuchet MS", sans-serif';
    ctx.fillText((i + 1) + '. ' + k.name + (k.finished ? '  🏁' : ''), VIEW.w - 180, y + 1);
  });

  drawMinimap(ctx, race);
  drawItemSlot(ctx, race, time);
  drawSpeedometer(ctx, player);

  // Centre message (lap calls, item pickups, final lap...).
  if (race.messageTimer > 0 && race.message) {
    ctx.globalAlpha = Math.min(1, race.messageTimer);
    ctx.textAlign = 'center';
    ctx.font = 'bold 40px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(20,10,4,0.85)';
    ctx.strokeText(race.message, VIEW.w / 2, 120);
    ctx.fillStyle = '#ffe9c4';
    ctx.fillText(race.message, VIEW.w / 2, 120);
    ctx.globalAlpha = 1;
  }
  if (player.wrongWay && race.state === 'race' && Math.sin(time * 8) > -0.2) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px "Trebuchet MS", sans-serif';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(60,4,4,0.9)';
    ctx.strokeText('⚠ WRONG WAY ⚠', VIEW.w / 2, 210);
    ctx.fillStyle = '#ff5a4d';
    ctx.fillText('⚠ WRONG WAY ⚠', VIEW.w / 2, 210);
  }
  // Drift charge meter above the speedometer.
  if (player.drifting || player.driftCharge > 0) {
    const x = VIEW.w - 252, y = VIEW.h - 148, w = 216;
    panel(ctx, x - 8, y - 24, w + 16, 40, 0.6);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffb26b';
    ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
    ctx.fillText(player.driftCharge > 0.55 ? 'DRIFT BOOST READY — RELEASE!' : 'DRIFT CHARGING…', x, y - 8);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    roundRect(ctx, x, y, w, 9, 5); ctx.fill();
    ctx.fillStyle = player.driftCharge > 0.55 ? '#ffd23d' : '#ff8a2a';
    roundRect(ctx, x, y, w * Math.min(1, player.driftCharge / 1.4), 9, 5); ctx.fill();
  }
}

function drawMinimap(ctx, race) {
  const x = 16, y = VIEW.h - 196, w = 252, h = 172;
  panel(ctx, x, y, w, h, 0.66);
  const sx = (wx) => x + 12 + (wx / WORLD.w) * (w - 24);
  const sy = (wy) => y + 12 + (wy / WORLD.h) * (h - 24);
  ctx.beginPath();
  for (let i = 0; i <= SAMPLES; i += 6) {
    const p = race.track.pts[i % SAMPLES];
    if (i === 0) ctx.moveTo(sx(p.x), sy(p.y)); else ctx.lineTo(sx(p.x), sy(p.y));
  }
  ctx.closePath();
  ctx.strokeStyle = '#e8dcc4'; ctx.lineWidth = 7; ctx.stroke();
  ctx.strokeStyle = '#454953'; ctx.lineWidth = 4.5; ctx.stroke();
  const start = race.track.pts[0];
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(sx(start.x) - 4, sy(start.y) - 4, 8, 8);
  for (const k of race.racers) {
    ctx.fillStyle = k.color;
    ctx.strokeStyle = k.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.6)';
    ctx.lineWidth = k.isPlayer ? 2.4 : 1.2;
    ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 6 : 4.6, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.fillStyle = '#ffb26b';
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CINDER ISLAND', x + 12, y + 20);
}

function drawItemSlot(ctx, race, time) {
  const player = race.racers[0];
  const x = 288, y = VIEW.h - 122, s = 104;
  panel(ctx, x, y, s + 118, s, 0.72);
  ctx.strokeStyle = player.item ? '#ffd23d' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2.5;
  roundRect(ctx, x + 10, y + 10, s - 20, s - 20, 12); ctx.stroke();
  ctx.textAlign = 'center';
  if (player.item) {
    const item = ITEMS[player.item];
    const bounce = Math.sin(time * 5) * 3;
    ctx.fillStyle = '#ffe14d';
    ctx.font = '44px "Trebuchet MS", sans-serif';
    ctx.fillText(item.icon, x + s / 2, y + 58 + bounce);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(item.label, x + s + 2, y + 42);
    ctx.fillStyle = '#cbb593';
    ctx.font = '13px "Trebuchet MS", sans-serif';
    ctx.fillText(item.hint, x + s + 2, y + 63);
    ctx.fillStyle = '#ffd23d';
    ctx.font = 'bold 14px "Trebuchet MS", sans-serif';
    ctx.fillText('SPACE / CLICK to use', x + s + 2, y + 86);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = 'bold 34px "Trebuchet MS", sans-serif';
    ctx.fillText('?', x + s / 2, y + 62);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbb593';
    ctx.font = '14px "Trebuchet MS", sans-serif';
    ctx.fillText('Drive through a', x + s + 2, y + 44);
    ctx.fillText('glowing crate for', x + s + 2, y + 64);
    ctx.fillText('an item.', x + s + 2, y + 84);
  }
}

function drawSpeedometer(ctx, player) {
  const cx = VIEW.w - 128, cy = VIEW.h - 96, r = 78;
  panel(ctx, cx - r - 14, cy - r - 6, (r + 14) * 2, r + 88, 0.66);
  const ratio = Math.max(0, Math.min(1.15, speedOf(player) / 640));
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.arc(cx, cy, r - 12, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
  ctx.strokeStyle = player.boostTimer > 0 ? '#ffd23d' : '#ff8a2a';
  ctx.beginPath();
  ctx.arc(cx, cy, r - 12, Math.PI * 0.85, Math.PI * 0.85 + Math.PI * 1.3 * Math.min(1, ratio));
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px "Trebuchet MS", sans-serif';
  ctx.fillText(String(Math.round(speedOf(player) * 0.32)), cx, cy + 16);
  ctx.fillStyle = '#cbb593';
  ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
  ctx.fillText('km/h' + (player.boostTimer > 0 ? '  BOOST!' : ''), cx, cy + 38);
}

// ------------------------------------------------------------------- menus
export function buttonRects(race) {
  const cx = VIEW.w / 2;
  if (race.state === 'menu') {
    return [
      { id: 'start', x: cx - 190, y: 418, w: 380, h: 66, label: '🏁  START RACE' },
      { id: 'difficulty', x: cx - 190, y: 498, w: 380, h: 52, label: 'Rivals: ' + race.difficultyLabel + '  (click to change)' },
      { id: 'howto', x: cx - 190, y: 562, w: 380, h: 52, label: 'How to play' },
      { id: 'mute', x: cx - 190, y: 626, w: 380, h: 44, label: race.muted ? '🔇 Sound: off (M)' : '🔊 Sound: on (M)' },
    ];
  }
  if (race.state === 'howto') {
    return [{ id: 'back', x: cx - 150, y: 668, w: 300, h: 54, label: 'Back' }];
  }
  if (race.state === 'pause') {
    return [
      { id: 'resume', x: cx - 170, y: 330, w: 340, h: 58, label: 'Resume (P)' },
      { id: 'restart', x: cx - 170, y: 402, w: 340, h: 58, label: 'Restart race (R)' },
      { id: 'quit', x: cx - 170, y: 474, w: 340, h: 58, label: 'Quit to menu' },
    ];
  }
  if (race.state === 'finish') {
    return [
      { id: 'again', x: cx - 330, y: 688, w: 310, h: 56, label: '🏁  Race again' },
      { id: 'quit', x: cx + 20, y: 688, w: 310, h: 56, label: 'Back to menu' },
    ];
  }
  return [];
}

function drawButtons(ctx, race, mouse) {
  for (const b of buttonRects(race)) {
    const hover = mouse.x >= b.x && mouse.x <= b.x + b.w && mouse.y >= b.y && mouse.y <= b.y + b.h;
    ctx.fillStyle = hover ? '#ff8a2a' : 'rgba(46,26,16,0.92)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 14); ctx.fill();
    ctx.strokeStyle = hover ? '#ffe1b0' : '#c97b3d';
    ctx.lineWidth = 2.5;
    roundRect(ctx, b.x, b.y, b.w, b.h, 14); ctx.stroke();
    ctx.fillStyle = hover ? '#2a1406' : '#ffe9c4';
    ctx.font = 'bold 23px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
  ctx.textBaseline = 'alphabetic';
}

export function drawMenu(ctx, race, mouse, time) {
  ctx.fillStyle = 'rgba(14,7,4,0.45)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = 'center';
  ctx.font = 'bold 92px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(40,14,2,0.9)';
  ctx.strokeText('CINDER CUP', VIEW.w / 2, 168);
  const g = ctx.createLinearGradient(0, 90, 0, 180);
  g.addColorStop(0, '#ffe9a8'); g.addColorStop(0.55, '#ff9a2a'); g.addColorStop(1, '#e6531a');
  ctx.fillStyle = g;
  ctx.fillText('CINDER CUP', VIEW.w / 2, 168);
  ctx.font = 'bold 44px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 8;
  ctx.strokeText('K A R T I N G', VIEW.w / 2, 226);
  ctx.fillStyle = '#fff3e0';
  ctx.fillText('K A R T I N G', VIEW.w / 2, 226);
  ctx.font = '20px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#f0dcc0';
  ctx.fillText('Eight karts, three laps, one very warm volcano. Drift the corners, grab the crates,', VIEW.w / 2, 272);
  ctx.fillText('mind the soap — and cross the chequered line first.', VIEW.w / 2, 300);
  if (race.bestTotal) {
    ctx.fillStyle = '#ffd23d';
    ctx.font = 'bold 19px "Trebuchet MS", sans-serif';
    ctx.fillText('★ Your best race: ' + formatTime(race.bestTotal) + ' ★', VIEW.w / 2, 342);
  }
  drawButtons(ctx, race, mouse);
  ctx.fillStyle = 'rgba(240,220,192,0.9)';
  ctx.font = '16px "Trebuchet MS", sans-serif';
  ctx.fillText('WASD / arrows drive · SHIFT drift (release for boost) · SPACE item · P pause · M mute', VIEW.w / 2, 724);
  ctx.fillText('Tip: the dusty ash chord in the north-east cuts the bend — if you dare.', VIEW.w / 2, 750);
}

export function drawHowTo(ctx, race, mouse) {
  ctx.fillStyle = 'rgba(14,7,4,0.72)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, 240, 86, 800, 560, 0.94);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd9a0';
  ctx.font = 'bold 40px "Trebuchet MS", sans-serif';
  ctx.fillText('How to play', VIEW.w / 2, 152);
  const lines = [
    ['🏁  The race', '3 laps of Cinder Island against 7 rivals. Position is live,'],
    ['', 'top right; the lap counter and your times sit top left.'],
    ['🕹  Driving', 'WASD or arrow keys. Hold SHIFT while steering at speed'],
    ['', 'to drift — charge the meter, release for a boost.'],
    ['📦  Items', 'Glowing crates grant an Ember Flask (boost), Bubble'],
    ['', 'Shield, Soap Slick, Spark Orb or Magnet Charm.'],
    ['', 'Press SPACE or click to use. Rivals use theirs too!'],
    ['🌋  The island', 'Ash off the track is slow; the dusty north-east chord is'],
    ['', 'a shortcut with loose grip. Lava vents fling you forward.'],
    ['⏸  Keys', 'P / Esc pause · R restart · M mute · Enter start'],
  ];
  ctx.textAlign = 'left';
  lines.forEach(([head, body], i) => {
    const y = 208 + i * 40;
    if (head) {
      ctx.fillStyle = '#ffb26b';
      ctx.font = 'bold 20px "Trebuchet MS", sans-serif';
      ctx.fillText(head, 300, y);
    }
    ctx.fillStyle = '#f3e7d7';
    ctx.font = '19px "Trebuchet MS", sans-serif';
    ctx.fillText(body, 470, y);
  });
  drawButtons(ctx, race, mouse);
}

export function drawCountdown(ctx, race) {
  const n = Math.ceil(race.countdown);
  ctx.textAlign = 'center';
  // Start lights.
  for (let i = 0; i < 3; i++) {
    const lit = race.countdown <= 3 - i;
    ctx.fillStyle = lit ? (race.countdown <= 0.05 ? '#39d353' : '#e63b3b') : 'rgba(255,255,255,0.22)';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(VIEW.w / 2 - 70 + i * 70, 150, 27, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  const label = race.countdown > 0.05 ? String(Math.max(1, n)) : 'GO!';
  ctx.font = 'bold 130px "Trebuchet MS", sans-serif';
  ctx.lineWidth = 14;
  ctx.strokeStyle = 'rgba(30,12,2,0.9)';
  ctx.strokeText(label, VIEW.w / 2, 330);
  ctx.fillStyle = race.countdown > 0.05 ? '#ffe9c4' : '#7be382';
  ctx.fillText(label, VIEW.w / 2, 330);
  ctx.font = 'bold 22px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#fff3e0';
  ctx.fillText('Hold W / ↑ to launch — drift with SHIFT, items with SPACE', VIEW.w / 2, 392);
}

export function drawPause(ctx, race, mouse) {
  ctx.fillStyle = 'rgba(14,7,4,0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  panel(ctx, VIEW.w / 2 - 240, 210, 480, 370, 0.95);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd9a0';
  ctx.font = 'bold 46px "Trebuchet MS", sans-serif';
  ctx.fillText('⏸ Paused', VIEW.w / 2, 292);
  drawButtons(ctx, race, mouse);
}

function drawTrophy(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const g = ctx.createLinearGradient(-30, -40, 30, 40);
  g.addColorStop(0, '#ffe98a'); g.addColorStop(1, '#d99a16');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-30, -42); ctx.lineTo(30, -42);
  ctx.quadraticCurveTo(28, 2, 8, 12); ctx.lineTo(8, 26); ctx.lineTo(-8, 26); ctx.lineTo(-8, 12);
  ctx.quadraticCurveTo(-28, 2, -30, -42);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#d99a16'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(-36, -26, 13, Math.PI * 0.4, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(36, -26, 13, -Math.PI * 0.5, Math.PI * 0.6); ctx.stroke();
  ctx.fillStyle = '#8a5f0c';
  ctx.fillRect(-20, 26, 40, 9);
  ctx.fillStyle = '#fff7d6';
  ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('★', 0, -8);
  ctx.restore();
}

export function drawFinish(ctx, race, mouse, time) {
  ctx.fillStyle = 'rgba(14,7,4,0.58)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const player = race.racers[0];
  const ordered = [...race.racers].sort((a, b) => a.position - b.position);
  panel(ctx, 190, 52, 900, 618, 0.95);
  ctx.textAlign = 'center';
  const headline = player.position === 1 ? '🏆 YOU WIN THE CINDER CUP!'
    : player.position <= 3 ? 'On the podium — ' + ORDINALS[player.position - 1] + ' place!'
      : 'Finished ' + ORDINALS[player.position - 1] + ' — the volcano wins this time';
  ctx.fillStyle = player.position === 1 ? '#ffd23d' : '#ffd9a0';
  ctx.font = 'bold 42px "Trebuchet MS", sans-serif';
  ctx.fillText(headline, VIEW.w / 2, 118);
  ctx.fillStyle = '#f0dcc0';
  ctx.font = '19px "Trebuchet MS", sans-serif';
  ctx.fillText('Your race ' + formatTime(player.finishTime) + ' · best lap ' + formatTime(player.bestLap)
    + (race.bestTotal ? ' · best ever ' + formatTime(race.bestTotal) : ''), VIEW.w / 2, 150);

  // Podium blocks for the top three.
  const podium = [ordered[1], ordered[0], ordered[2]];
  const heights = [76, 108, 60];
  const medals = ['🥈', '🥇', '🥉'];
  podium.forEach((k, i) => {
    if (!k) return;
    const x = VIEW.w / 2 - 240 + i * 170;
    const baseY = 330;
    const bob = Math.sin(time * 3 + i * 2) * 3;
    ctx.fillStyle = k.color;
    ctx.beginPath(); ctx.arc(x + 65, baseY - heights[i] - 34 + bob, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = k.helmet;
    ctx.beginPath(); ctx.arc(x + 65, baseY - heights[i] - 40 + bob, 13, 0, Math.PI * 2); ctx.fill();
    ctx.font = '30px "Trebuchet MS", sans-serif';
    ctx.fillText(medals[i], x + 65, baseY - heights[i] - 66 + bob);
    ctx.fillStyle = i === 1 ? '#8c5a1d' : '#5d4630';
    roundRect(ctx, x, baseY - heights[i], 130, heights[i], 6); ctx.fill();
    ctx.fillStyle = '#fff6e3';
    ctx.font = 'bold 19px "Trebuchet MS", sans-serif';
    ctx.fillText(k.name, x + 65, baseY - heights[i] + 27);
    ctx.font = 'bold 24px "Trebuchet MS", sans-serif';
    ctx.fillText(String([2, 1, 3][i]), x + 65, baseY - 10);
  });
  if (player.position === 1) drawTrophy(ctx, VIEW.w / 2 + 330, 250, 1.15);

  // Full standings with times.
  ordered.forEach((k, i) => {
    const y = 386 + i * 33;
    if (k.isPlayer) {
      ctx.fillStyle = 'rgba(255,138,42,0.22)';
      roundRect(ctx, 300, y - 22, 680, 30, 8); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = k.color;
    roundRect(ctx, 322, y - 16, 18, 18, 5); ctx.fill();
    ctx.fillStyle = k.isPlayer ? '#ffd9a0' : '#f3e7d7';
    ctx.font = (k.isPlayer ? 'bold ' : '') + '19px "Trebuchet MS", sans-serif';
    ctx.fillText(ORDINALS[i] + '   ' + k.name, 356, y);
    ctx.textAlign = 'right';
    ctx.fillText(k.finishTime != null ? formatTime(k.finishTime) : 'DNF', 950, y);
    ctx.fillStyle = '#b9a58c';
    ctx.font = '16px "Trebuchet MS", sans-serif';
    ctx.fillText('best ' + formatTime(k.bestLap), 830, y);
  });
  drawButtons(ctx, race, mouse);
}
