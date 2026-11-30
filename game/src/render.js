// Rendering for Emberfall Vale: one canvas, all art drawn in code — no
// image files. The camera follows the player, day and night are a sky
// tint plus sun/moon and fire glow, and the HUD is drawn in the same
// palette as the world so it reads at a glance even when shrunk.
import { CONFIG, ITEM_NAMES, ITEM_COLORS, RECIPES } from './config.js';
import { clamp, lerp } from './random.js';

export function drawWorld(ctx, game, cam) {
  const { world, time } = game;
  const t = timeOfDay(game); // 0..1, 0 = dawn
  const night = nightFactor(t);
  // Sky-tinted ground: draw visible tiles only.
  const x0 = Math.max(0, Math.floor(cam.x / world.tileSize));
  const x1 = Math.min(Math.ceil((cam.x + 1280) / world.tileSize), Math.ceil(CONFIG.worldWidth / world.tileSize));
  const y0 = Math.max(0, Math.floor(cam.y / world.tileSize));
  const y1 = Math.min(Math.ceil((cam.y + 720) / world.tileSize), Math.ceil(CONFIG.worldHeight / world.tileSize));
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const tile = world.tiles[y * Math.ceil(CONFIG.worldWidth / world.tileSize) + x];
      if (!tile) continue;
      ctx.fillStyle = shade(tile.tone, 1 - night * 0.55);
      ctx.fillRect(tile.x - cam.x, tile.y - cam.y, world.tileSize, world.tileSize);
      if (tile.tuft > 0.6) {
        ctx.strokeStyle = shade('#4a7038', 1 - night * 0.55);
        ctx.lineWidth = 2;
        const gx = tile.x - cam.x + 20 + tile.tuft * 30, gy = tile.y - cam.y + 30;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 4, gy - 12); ctx.moveTo(gx + 6, gy); ctx.lineTo(gx + 10, gy - 11); ctx.stroke();
      }
    }
  }
  // Pond.
  ctx.fillStyle = shade('#4d8fb5', 1 - night * 0.5);
  ctx.beginPath(); ctx.ellipse(world.pond.x - cam.x, world.pond.y - cam.y, world.pond.rx, world.pond.ry, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = shade('#7db8d6', 1 - night * 0.5); ctx.lineWidth = 3; ctx.stroke();
  // Structures first (under the player), then nodes, sorted by y.
  const drawables = [];
  for (const s of world.structures) drawables.push({ y: s.y, kind: 'struct', s });
  for (const n of world.nodes) drawables.push({ y: n.y, kind: 'node', n });
  for (const w of world.wolves) drawables.push({ y: w.y, kind: 'wolf', w });
  drawables.push({ y: game.player.y, kind: 'player' });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) {
    if (d.kind === 'struct') drawStructure(ctx, d.s, cam, night, game);
    else if (d.kind === 'node') drawNode(ctx, d.n, cam, night, game);
    else if (d.kind === 'wolf') drawWolf(ctx, d.w, cam, night);
    else drawPlayer(ctx, game, cam, night);
  }
  drawParticles(ctx, game, cam);
  drawNightOverlay(ctx, night, t, game);
  drawFireGlow(ctx, game, cam, night);
}

export function timeOfDay(game) {
  return ((game.elapsed % CONFIG.dayLengthSec) / CONFIG.dayLengthSec);
}
export function dayNumber(game) {
  return Math.floor(game.elapsed / CONFIG.dayLengthSec) + 1;
}
export function isNight(game) {
  const t = timeOfDay(game);
  return t > 0.62 || t < 0.08;
}
export function nightFactor(t) {
  if (t < 0.55) return 0;
  if (t < 0.68) return (t - 0.55) / 0.13;
  if (t < 0.92) return 1;
  return Math.max(0, 1 - (t - 0.92) / 0.08);
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(Math.round(((n >> 16) & 255) * f), 0, 255);
  const g = clamp(Math.round(((n >> 8) & 255) * f), 0, 255);
  const b = clamp(Math.round((n & 255) * f), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawNode(ctx, n, cam, night, game) {
  const x = n.x - cam.x, y = n.y - cam.y;
  if (x < -80 || x > 1360 || y < -80 || y > 800) return;
  const dim = 1 - night * 0.5;
  if (n.kind === 'tree') {
    const sway = Math.sin(game.elapsed * 0.8 + n.sway) * 3;
    ctx.fillStyle = shade('#6b4a2b', dim);
    ctx.fillRect(x - 5, y - 8, 10, 26);
    ctx.fillStyle = shade('#2f6b34', dim);
    ctx.beginPath(); ctx.moveTo(x + sway, y - 78); ctx.lineTo(x - 30 + sway, y - 12); ctx.lineTo(x + 30 + sway, y - 12); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade('#3a7d40', dim);
    ctx.beginPath(); ctx.moveTo(x + sway, y - 58); ctx.lineTo(x - 22 + sway, y - 4); ctx.lineTo(x + 22 + sway, y - 4); ctx.closePath(); ctx.fill();
    if (n.hp < 3) { ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.fillText('✕'.repeat(3 - n.hp), x - 10, y - 84); }
  } else if (n.kind === 'rock') {
    ctx.fillStyle = shade('#8b939c', dim);
    ctx.beginPath(); ctx.moveTo(x - 26, y + 8); ctx.lineTo(x - 14, y - 18); ctx.lineTo(x + 12, y - 20); ctx.lineTo(x + 26, y + 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade('#aab2bb', dim);
    ctx.beginPath(); ctx.moveTo(x - 14, y - 18); ctx.lineTo(x + 2, y - 26); ctx.lineTo(x + 12, y - 20); ctx.closePath(); ctx.fill();
  } else if (n.kind === 'bush') {
    ctx.fillStyle = shade('#2e5d33', dim);
    ctx.beginPath(); ctx.arc(x, y - 8, 22, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#e5484d';
    for (let i = 0; i < n.berries; i++) {
      const a = i * 2.1;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 13, y - 8 + Math.sin(a) * 9, 4.5, 0, 6.29); ctx.fill();
    }
  } else if (n.kind === 'flower') {
    ctx.fillStyle = n.color;
    for (let i = 0; i < 5; i++) {
      const a = i * 1.256;
      ctx.beginPath(); ctx.arc(x + Math.cos(a) * 5, y - 6 + Math.sin(a) * 5, 3.5, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = '#f2d06b'; ctx.beginPath(); ctx.arc(x, y - 6, 3, 0, 6.29); ctx.fill();
  } else if (n.kind === 'reed') {
    ctx.strokeStyle = shade('#7fae5a', dim); ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - 4, y + 4); ctx.lineTo(x - 6, y - 26); ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + 7, y - 30); ctx.stroke();
  }
}

function drawStructure(ctx, s, cam, night, game) {
  const x = s.x - cam.x, y = s.y - cam.y;
  const dim = 1 - night * 0.45;
  if (s.kind === 'campfire') {
    ctx.fillStyle = shade('#7a7d84', dim);
    ctx.beginPath(); ctx.arc(x, y + 6, 26, 0, 6.29); ctx.fill();
    ctx.fillStyle = shade('#5a4a32', dim);
    ctx.fillRect(x - 18, y - 2, 36, 7); ctx.fillRect(x - 18, y + 4, 36, 7);
    const flick = Math.sin(game.elapsed * 11 + s.x) * 4 + Math.sin(game.elapsed * 23) * 2;
    ctx.fillStyle = '#f08c1e';
    ctx.beginPath(); ctx.moveTo(x, y - 34 + flick * 0.4); ctx.quadraticCurveTo(x + 14, y - 12, x, y + 2); ctx.quadraticCurveTo(x - 14, y - 12, x, y - 34 + flick * 0.4); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.moveTo(x, y - 20); ctx.quadraticCurveTo(x + 8, y - 6, x, y + 2); ctx.quadraticCurveTo(x - 8, y - 6, x, y - 20); ctx.fill();
  } else if (s.kind === 'wall') {
    ctx.fillStyle = shade('#8a6238', dim);
    ctx.fillRect(x - 26, y - 34, 52, 40);
    ctx.fillStyle = shade('#a97a45', dim);
    for (let i = 0; i < 4; i++) ctx.fillRect(x - 24 + i * 13, y - 34, 9, 40);
    ctx.fillStyle = shade('#6b4a2b', dim);
    ctx.beginPath(); ctx.moveTo(x - 26, y - 34); ctx.lineTo(x - 20, y - 44); ctx.lineTo(x - 14, y - 34); ctx.moveTo(x, y - 34); ctx.lineTo(x + 6, y - 44); ctx.lineTo(x + 12, y - 34); ctx.fill();
  } else if (s.kind === 'shelter') {
    ctx.fillStyle = shade('#8a6238', dim);
    ctx.beginPath(); ctx.moveTo(x - 44, y + 10); ctx.lineTo(x - 40, y - 34); ctx.lineTo(x + 40, y - 34); ctx.lineTo(x + 44, y + 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade('#c9a15e', dim);
    ctx.beginPath(); ctx.moveTo(x - 40, y - 34); ctx.lineTo(x, y - 52); ctx.lineTo(x + 40, y - 34); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a2c1c'; ctx.fillRect(x - 12, y - 12, 24, 22);
  } else if (s.kind === 'torch') {
    ctx.strokeStyle = shade('#6b4a2b', dim); ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x, y - 18); ctx.stroke();
    ctx.fillStyle = '#ffd23e'; ctx.beginPath(); ctx.arc(x, y - 24, 8 + Math.sin(game.elapsed * 13) * 1.5, 0, 6.29); ctx.fill();
  }
}

function drawPlayer(ctx, game, cam, night) {
  const p = game.player;
  const x = p.x - cam.x, y = p.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + 16, 18, 6, 0, 0, 6.29); ctx.fill();
  // Cloak, head, lantern — the wanderer Ash, orange cloak, easy to spot.
  ctx.fillStyle = shade('#e07820', 1 - night * 0.35);
  ctx.beginPath(); ctx.moveTo(x, y - 26); ctx.lineTo(x - 15, y + 14); ctx.lineTo(x + 15, y + 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade('#f2c89b', 1 - night * 0.35);
  ctx.beginPath(); ctx.arc(x, y - 30, 11, 0, 6.29); ctx.fill();
  ctx.fillStyle = shade('#7a4a21', 1 - night * 0.35);
  ctx.beginPath(); ctx.arc(x, y - 33, 11, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath(); ctx.arc(x + (p.facing >= 0 ? 18 : -18), y - 6, 6, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x + (p.facing >= 0 ? 14 : -14), y - 2); ctx.lineTo(x + (p.facing >= 0 ? 18 : -18), y - 6); ctx.stroke();
  // Axe swing arc.
  if (game.swing > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y - 6, 52, -0.9 - game.swing, 0.9 - game.swing); ctx.stroke();
  }
  // Name tag + tiny health bar above the player.
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('Ash', x, y - 48);
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 20, y - 44, 40, 5);
  ctx.fillStyle = '#e5484d'; ctx.fillRect(x - 20, y - 44, 40 * clamp(p.health / 100, 0, 1), 5);
  ctx.textAlign = 'left';
}

function drawWolf(ctx, w, cam, night) {
  const x = w.x - cam.x, y = w.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 12, 20, 6, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = shade('#6d7278', 1 - night * 0.3);
  ctx.beginPath(); ctx.ellipse(x, y, 26, 14, 0, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(x + (w.facing >= 0 ? 22 : -22), y - 6, 11, 0, 6.29); ctx.fill();
  ctx.fillStyle = shade('#6d7278', 1 - night * 0.3);
  ctx.beginPath(); ctx.moveTo(x + 14, y - 14); ctx.lineTo(x + 18, y - 26); ctx.lineTo(x + 24, y - 14); ctx.fill();
  ctx.fillStyle = '#ff2d2d';
  ctx.beginPath(); ctx.arc(x + (w.facing >= 0 ? 25 : -25), y - 8, 2.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('WOLF', x, y - 32);
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(x - 18, y - 28, 36, 4);
  ctx.fillStyle = '#e5484d'; ctx.fillRect(x - 18, y - 28, 36 * clamp(w.hp / CONFIG.wolfHealth, 0, 1), 4);
  ctx.textAlign = 'left';
}

function drawParticles(ctx, game, cam) {
  for (const p of game.particles) {
    ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x - cam.x, p.y - cam.y, p.size, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floating pickup text.
  ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center';
  for (const f of game.floaters) {
    ctx.globalAlpha = clamp(f.life, 0, 1);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x - cam.x, f.y - cam.y);
    ctx.fillText(f.text, f.x - cam.x, f.y - cam.y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}

function drawNightOverlay(ctx, night, t, game) {
  if (night > 0.02) {
    ctx.fillStyle = `rgba(8,12,38,${(night * 0.42).toFixed(3)})`;
    ctx.fillRect(0, 0, 1280, 720);
    // Stars.
    if (night > 0.5) {
      ctx.fillStyle = `rgba(255,255,255,${((night - 0.5) * 1.4).toFixed(2)})`;
      for (let i = 0; i < 60; i++) {
        const sx = (i * 173) % 1280, sy = (i * 97) % 260;
        ctx.fillRect(sx, sy, 2, 2);
      }
    }
  }
  // Sun / moon dial in the sky corner is drawn in the HUD.
}

function drawFireGlow(ctx, game, cam, night) {
  for (const s of game.world.structures) {
    if (s.kind !== 'campfire' && s.kind !== 'torch') continue;
    const x = s.x - cam.x, y = s.y - cam.y;
    const r = s.kind === 'campfire' ? 150 : 90;
    const g = ctx.createRadialGradient(x, y, 10, x, y, r);
    g.addColorStop(0, `rgba(255,170,40,${(0.28 + night * 0.25).toFixed(2)})`);
    g.addColorStop(1, 'rgba(255,170,40,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.29); ctx.fill();
  }
}

export function drawHUD(ctx, game) {
  const p = game.player;
  const t = timeOfDay(game);
  const day = dayNumber(game);
  // Top bar.
  ctx.fillStyle = 'rgba(12,18,12,0.82)'; ctx.fillRect(0, 0, 1280, 64);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 22px sans-serif';
  ctx.fillText('EMBERFALL VALE', 18, 28);
  ctx.fillStyle = '#fff'; ctx.font = '16px sans-serif';
  ctx.fillText(`Day ${day} / ${CONFIG.totalDaysToWin}  •  ${isNight(game) ? '🌙 NIGHT — wolves hunt' : '☀ DAY — gather & build'}`, 18, 52);
  // Day progress arc.
  ctx.strokeStyle = '#555'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(1180, 32, 20, 0, 6.29); ctx.stroke();
  ctx.strokeStyle = isNight(game) ? '#8aa0ff' : '#ffd23e';
  ctx.beginPath(); ctx.arc(1180, 32, 20, -1.57, -1.57 + t * 6.28); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(isNight(game) ? '☾' : '☀', 1180, 37); ctx.textAlign = 'left';
  // Health + hunger bars, big and labelled.
  bar(ctx, 300, 14, 220, 16, p.health / 100, '#e5484d', `HEALTH ${Math.round(p.health)}`);
  bar(ctx, 300, 38, 220, 16, p.hunger / 100, '#f08c1e', `HUNGER ${Math.round(p.hunger)}`);
  ctx.fillStyle = '#fff'; ctx.font = '15px sans-serif';
  ctx.fillText(`Wolves slain: ${game.wolvesSlain}   Wood ${p.inv.wood}  Stone ${p.inv.stone}`, 560, 28);
  ctx.fillText(game.message, 560, 52);
  // Inventory hotbar, bottom centre.
  const items = ['wood', 'stone', 'berry', 'fiber'];
  const bw = 118, gap = 10, total = items.length * bw + (items.length - 1) * gap;
  let x = (1280 - total) / 2;
  items.forEach((key, i) => {
    const selected = game.selected === i;
    ctx.fillStyle = selected ? 'rgba(255,210,62,0.9)' : 'rgba(12,18,12,0.85)';
    ctx.fillRect(x, 648, bw, 56);
    ctx.strokeStyle = selected ? '#fff' : '#5a6b52'; ctx.lineWidth = selected ? 3 : 2;
    ctx.strokeRect(x, 648, bw, 56);
    ctx.fillStyle = ITEM_COLORS[key];
    ctx.beginPath(); ctx.arc(x + 20, 676, 11, 0, 6.29); ctx.fill();
    ctx.fillStyle = selected ? '#111' : '#fff'; ctx.font = 'bold 16px sans-serif';
    ctx.fillText(`${ITEM_NAMES[key]} ×${p.inv[key]}`, x + 38, 672);
    ctx.font = '13px sans-serif';
    ctx.fillText(`[${i + 1}]`, x + 38, 692);
    x += bw + gap;
  });
  // Build menu, bottom left.
  ctx.fillStyle = 'rgba(12,18,12,0.82)'; ctx.fillRect(14, 470, 330, 164);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 16px sans-serif';
  ctx.fillText('BUILD  (Q campfire · B wall · F shelter)', 26, 494);
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#fff';
  RECIPES.forEach((r, i) => {
    const afford = Object.entries(r.cost).every(([k, v]) => p.inv[k] >= v);
    ctx.fillStyle = afford ? '#b8f0b0' : '#9aa3ad';
    ctx.fillText(`${r.name}: ${Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' + ')}${afford ? '  ✓ can build' : ''}`, 26, 518 + i * 24);
  });
  ctx.fillStyle = '#cfe3c0';
  ctx.fillText('WASD move · Click gather / attack · E eat berry', 26, 618);
  // Objective banner.
  ctx.fillStyle = 'rgba(12,18,12,0.7)'; ctx.fillRect(940, 470, 326, 60);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif';
  ctx.fillText(game.objective, 952, 494);
  ctx.font = '13px sans-serif'; ctx.fillStyle = '#cfe3c0';
  ctx.fillText(game.objectiveSub, 952, 516);
  if (game.phase === 'title') drawTitle(ctx, game);
  if (game.phase === 'won' || game.phase === 'lost') drawEnd(ctx, game);
  if (game.showHelp) drawHelp(ctx);
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color; ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif';
  ctx.fillText(label, x + 6, y + 12);
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(8,12,20,0.72)'; ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 64px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('EMBERFALL VALE', 640, 220);
  ctx.fillStyle = '#fff'; ctx.font = '24px sans-serif';
  ctx.fillText('A survival game — gather by day, build by dusk, survive the wolves by night.', 640, 268);
  ctx.font = '20px sans-serif'; ctx.fillStyle = '#cfe3c0';
  ctx.fillText('WASD move  •  Click to gather, chop and fight  •  E eat a berry', 640, 320);
  ctx.fillText('Q campfire  •  B palisade wall  •  F lean-to shelter  •  Survive 5 days', 640, 352);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 26px sans-serif';
  ctx.fillText(game.titleBlink ? '▶  Click or press Enter to begin' : '   Click or press Enter to begin', 640, 430);
  ctx.textAlign = 'left';
}

function drawEnd(ctx, game) {
  ctx.fillStyle = 'rgba(8,12,20,0.78)'; ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = game.phase === 'won' ? '#ffd23e' : '#e5484d';
  ctx.font = 'bold 56px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(game.phase === 'won' ? 'YOU SURVIVED THE VALE' : 'THE VALE CLAIMED YOU', 640, 300);
  ctx.fillStyle = '#fff'; ctx.font = '22px sans-serif';
  ctx.fillText(`Days survived: ${dayNumber(game)}   •   Wolves slain: ${game.wolvesSlain}   •   Press R to play again`, 640, 350);
  ctx.textAlign = 'left';
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(8,12,20,0.88)'; ctx.fillRect(340, 120, 600, 420);
  ctx.fillStyle = '#ffd23e'; ctx.font = 'bold 22px sans-serif';
  ctx.fillText('How to survive', 370, 160);
  ctx.fillStyle = '#fff'; ctx.font = '17px sans-serif';
  const lines = [
    'Move: WASD or arrow keys. Gather: click a tree, rock or bush nearby.',
    'Trees give wood + fiber, rocks give stone, bushes give berries.',
    'Eat berries with E — hunger drains all day; at 0 hunger you starve.',
    'Campfire (Q): light, warmth and healing. Wolves keep their distance.',
    'Palisade wall (B) blocks wolves. Lean-to shelter (F) restores health.',
    'At night wolves hunt. Swing your axe with a click when one closes in.',
    'Torch: carry light. Survive all 5 days to win.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, 370, 196 + i * 32));
  ctx.fillStyle = '#ffd23e'; ctx.fillText('Press H to close.', 370, 196 + lines.length * 32 + 12);
}
