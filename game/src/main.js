// Emberfall Vale — game loop, survival rules, crafting, wolves and the
// screenshot presets. The loop is a plain requestAnimationFrame game: move,
// gather, eat, build, fight, and the day/night clock that drives it all.
// Shot mode (?shot=1..4) stages a fixed, frozen moment of the real game
// for screenshots — same renderer, same HUD, no edited images.
import { CONFIG, RECIPES } from './config.js';
import { generateWorld, nodeYield, nodeLabel } from './world.js';
import { createInput, axis, consumePress, endFrame } from './input.js';
import { createAudio } from './audio.js';
import { drawWorld, drawHUD, timeOfDay, dayNumber, isNight, nightFactor } from './render.js';
import { clamp, dist } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 1280; canvas.height = 720;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const audio = createAudio();
const input = createInput(canvas);

export function newGame() {
  return {
    world: generateWorld(),
    player: {
      x: 1200, y: 800, facing: 1, health: CONFIG.maxHealth, hunger: CONFIG.maxHunger,
      inv: { ...CONFIG.startInventory }, swing: 0,
    },
    elapsed: 0, phase: shot ? 'playing' : 'title',
    selected: 0, swing: 0, gatherTarget: null, gatherProgress: 0,
    particles: [], floaters: [], wolvesSlain: 0,
    message: 'Gather wood and stone before dark.',
    objective: 'Survive 5 days in the vale',
    objectiveSub: 'Gather by day · build by dusk · fight by night',
    showHelp: false, titleBlink: true, blinkTimer: 0,
    wolfSpawnTimer: 4, nightHowled: false, lastDay: 1,
  };
}

let game = newGame();
let cam = { x: 0, y: 0 };

function applyShot(n) {
  const p = game.player;
  if (n === '1') {
    // Bright day: gathering a pine at the pond's edge, full health.
    game.elapsed = 12; p.x = 1150; p.y = 760; p.inv = { wood: 4, stone: 2, berry: 3, fiber: 2 };
    game.message = 'Chop pines for wood — the axe is ready.';
  } else if (n === '2') {
    // Dusk: campfire lit, walls going up, a wolf circling at the edge.
    game.elapsed = 54; p.x = 1200; p.y = 820; p.inv = { wood: 9, stone: 6, berry: 4, fiber: 3 };
    game.world.structures.push(
      { kind: 'campfire', x: 1200, y: 760 },
      { kind: 'wall', x: 1140, y: 760 }, { kind: 'wall', x: 1260, y: 760 },
    );
    spawnWolf(1000, 700); spawnWolf(1440, 920);
    game.message = 'Dusk — light the fire, raise the walls.';
  } else if (n === '3') {
    // Deep night: camp, shelter and torch, two wolves closing in.
    game.elapsed = 72; p.x = 1200; p.y = 830; p.health = 60; p.hunger = 41;
    p.inv = { wood: 12, stone: 8, berry: 2, fiber: 5 };
    game.world.structures.push(
      { kind: 'campfire', x: 1200, y: 760 },
      { kind: 'wall', x: 1130, y: 760 }, { kind: 'wall', x: 1270, y: 760 },
      { kind: 'shelter', x: 1290, y: 900 }, { kind: 'torch', x: 1170, y: 870 },
    );
    spawnWolf(1030, 700); spawnWolf(1370, 920);
    game.message = 'NIGHT — wolves! Keep the fire between you and them.';
    game.objective = 'Hold the camp until dawn';
    game.objectiveSub = 'Axe ready · fire lit · shelter built';
  } else if (n === '4') {
    // Morning after: berry harvest by the pond, camp intact, wolf driven off.
    game.elapsed = 102; p.x = 560; p.y = 520; p.health = 92; p.hunger = 64;
    p.inv = { wood: 14, stone: 9, berry: 6, fiber: 6 };
    game.wolvesSlain = 3;
    game.world.structures.push(
      { kind: 'campfire', x: 1200, y: 760 },
      { kind: 'shelter', x: 1290, y: 900 },
    );
    game.message = 'Day 2 dawn — berries by the pond, camp held.';
    game.objective = 'Day 2 — restock and fortify';
    game.objectiveSub = '3 wolves slain · camp held through the night';
  }
}

function spawnWolf(x, y) {
  game.world.wolves.push({ x, y, hp: CONFIG.wolfHealth, facing: -1, attackCd: 0, howled: false });
}

function nearestNode() {
  const p = game.player;
  let best = null, bestD = CONFIG.gatherRange;
  for (const n of game.world.nodes) {
    if (n.kind === 'flower') continue;
    const d = dist(p.x, p.y, n.x, n.y);
    if (d < bestD) { best = n; bestD = d; }
  }
  return best;
}

function nearestWolf() {
  const p = game.player;
  let best = null, bestD = CONFIG.axeRange + 20;
  for (const w of game.world.wolves) {
    const d = dist(p.x, p.y, w.x, w.y);
    if (d < bestD) { best = w; bestD = d; }
  }
  return best;
}

function addFloater(x, y, text) {
  game.floaters.push({ x, y, text, life: 1.6 });
}
function burst(x, y, color, n = 10) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, s = 30 + Math.random() * 70;
    game.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6, max: 0.6, size: 3 + Math.random() * 3, color });
  }
}

function tryGather(dt) {
  const node = nearestNode();
  if (!node) { game.gatherTarget = null; return; }
  game.gatherTarget = node;
  game.gatherProgress += dt;
  if (game.gatherProgress >= CONFIG.gatherTimeSec) {
    game.gatherProgress = 0;
    const gain = nodeYield(node.kind);
    node.hp -= 1;
    if (node.kind === 'tree') audio.chop(); else audio.gather();
    for (const [k, v] of Object.entries(gain)) game.player.inv[k] += v;
    burst(node.x, node.y - 10, node.kind === 'bush' ? '#e5484d' : '#b07a3a');
    addFloater(node.x, node.y - 40, '+' + Object.entries(gain).map(([k, v]) => `${v} ${k}`).join(' '));
    game.message = `${nodeLabel(node.kind)} — ${node.hp > 0 ? `${node.hp} hit${node.hp > 1 ? 's' : ''} left` : 'cleared!'}`;
    if (node.hp <= 0) game.world.nodes = game.world.nodes.filter((x) => x !== node);
  }
}

function tryCraft(kind) {
  const recipe = RECIPES.find((r) => r.key === kind);
  if (!recipe) return;
  const p = game.player;
  const afford = Object.entries(recipe.cost).every(([k, v]) => p.inv[k] >= v);
  if (!afford) { game.message = `Need ${Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ')} for a ${recipe.name}.`; return; }
  for (const [k, v] of Object.entries(recipe.cost)) p.inv[k] -= v;
  const spots = { campfire: [0, -70], wall: [60, 0], shelter: [90, 90], torch: [-50, 50] };
  const [dx, dy] = spots[kind] || [0, -70];
  game.world.structures.push({ kind, x: clamp(p.x + dx, 60, CONFIG.worldWidth - 60), y: clamp(p.y + dy, 60, CONFIG.worldHeight - 60) });
  audio.craft();
  burst(p.x + dx, p.y + dy, '#ffd23e', 16);
  game.message = `Built a ${recipe.name}! ${recipe.blurb}`;
  if (kind === 'campfire') game.objectiveSub = 'Fire lit — wolves keep their distance';
}

function eatBerry() {
  const p = game.player;
  if (p.inv.berry <= 0) { game.message = 'No berries — gather from a berry bush.'; return; }
  p.inv.berry -= 1;
  p.hunger = clamp(p.hunger + CONFIG.berryHunger, 0, CONFIG.maxHunger);
  p.health = clamp(p.health + CONFIG.berryHeal, 0, CONFIG.maxHealth);
  audio.eat();
  addFloater(p.x, p.y - 50, '+berry  •  hunger up');
  game.message = 'Ate a berry. Sweet, and it keeps you going.';
}

function swingAxe() {
  const p = game.player;
  game.swing = 0.28;
  const w = nearestWolf();
  if (w) {
    w.hp -= CONFIG.axeDamage;
    audio.chop();
    burst(w.x, w.y, '#ff6b6b', 12);
    if (w.hp <= 0) {
      game.world.wolves = game.world.wolves.filter((x) => x !== w);
      game.wolvesSlain += 1;
      p.inv.fiber += 1;
      addFloater(w.x, w.y - 30, 'Wolf driven off! +1 fiber');
      game.message = 'Wolf driven off! The vale is quieter now.';
    }
  }
}

function update(dt) {
  game.blinkTimer += dt;
  if (game.blinkTimer > 0.6) { game.blinkTimer = 0; game.titleBlink = !game.titleBlink; }
  if (game.phase === 'title') {
    if (consumePress(input, 'Enter') || input.clicked) { game.phase = 'playing'; audio.unlock(); audio.dawn(); }
    return;
  }
  if (game.phase === 'won' || game.phase === 'lost') {
    if (consumePress(input, 'KeyR')) { game = newGame(); }
    return;
  }
  // Shot mode freezes the clock so the screenshot is stable.
  if (!shot) game.elapsed += dt;
  const p = game.player;
  const mv = axis(input);
  p.x = clamp(p.x + mv.x * CONFIG.playerSpeed * dt, 30, CONFIG.worldWidth - 30);
  p.y = clamp(p.y + mv.y * CONFIG.playerSpeed * dt, 30, CONFIG.worldHeight - 30);
  if (mv.x !== 0) p.facing = mv.x > 0 ? 1 : -1;
  // World bounds + simple node collision (trees and rocks block).
  for (const n of game.world.nodes) {
    if (n.kind !== 'tree' && n.kind !== 'rock') continue;
    const d = dist(p.x, p.y, n.x, n.y + 4);
    if (d < 34 && d > 0.01) {
      p.x = n.x + ((p.x - n.x) / d) * 34;
      p.y = n.y + 4 + ((p.y - (n.y + 4)) / d) * 34;
    }
  }
  if (game.swing > 0) game.swing -= dt;
  if (input.clicked || consumePress(input, 'Space')) {
    const w = nearestWolf();
    if (w) swingAxe(); else tryGather(0.5);
  } else if (input.mouseDown) {
    tryGather(dt);
  } else {
    game.gatherProgress = 0;
  }
  if (consumePress(input, 'KeyE')) eatBerry();
  if (consumePress(input, 'KeyQ')) tryCraft('campfire');
  if (consumePress(input, 'KeyB')) tryCraft('wall');
  if (consumePress(input, 'KeyF')) tryCraft('shelter');
  if (consumePress(input, 'KeyM')) { const m = audio.toggleMute(); game.message = m ? 'Sound muted.' : 'Sound on.'; }
  if (consumePress(input, 'KeyH')) game.showHelp = !game.showHelp;
  for (let i = 0; i < 4; i++) if (consumePress(input, 'Digit' + (i + 1))) game.selected = i;
  // Hunger, starvation, fire warmth. Shot mode freezes the survival
  // clock too, so a staged screenshot keeps the health and hunger it
  // was staged with instead of draining while the frame is taken.
  if (!shot) {
    p.hunger = clamp(p.hunger - CONFIG.hungerDrainPerSec * dt, 0, CONFIG.maxHunger);
    if (p.hunger <= 0) p.health -= CONFIG.starveDamagePerSec * dt;
  }
  const nearFire = game.world.structures.some((s) => s.kind === 'campfire' && dist(p.x, p.y, s.x, s.y) < CONFIG.fireWarmRadius);
  const nearShelter = game.world.structures.some((s) => s.kind === 'shelter' && dist(p.x, p.y, s.x, s.y) < 120);
  if (nearFire && p.health < CONFIG.maxHealth) p.health = clamp(p.health + CONFIG.healthRegenNearFirePerSec * dt, 0, CONFIG.maxHealth);
  if (nearShelter && isNight(game)) p.health = clamp(p.health + 1.5 * dt, 0, CONFIG.maxHealth);
  // Wolves: spawn at night, hunt the player, flee from fire. In shot
  // mode the staged wolves hold their places and never attack, so the
  // screenshot shows the threat without the player being mauled in it.
  if (shot) {
    for (const w of game.world.wolves) w.facing = p.x >= w.x ? 1 : -1;
  } else {
    game.wolfSpawnTimer -= dt;
    if (isNight(game) && game.wolfSpawnTimer <= 0 && game.world.wolves.length < 2 + dayNumber(game)) {
      const a = Math.random() * 6.28;
      spawnWolf(clamp(p.x + Math.cos(a) * 700, 60, CONFIG.worldWidth - 60), clamp(p.y + Math.sin(a) * 500, 60, CONFIG.worldHeight - 60));
      game.wolfSpawnTimer = 9;
      if (!game.nightHowled) { audio.wolf(); game.nightHowled = true; game.message = 'Howling in the dark — wolves are hunting!'; }
    }
    if (!isNight(game)) game.nightHowled = false;
  }
  if (!shot) for (const w of [...game.world.wolves]) {
    const d = dist(w.x, w.y, p.x, p.y);
    const fireNear = game.world.structures.some((s) => s.kind === 'campfire' && dist(w.x, w.y, s.x, s.y) < 150);
    if (fireNear && d > 220) {
      // Wolves circle the firelight instead of charging through it.
      w.x += ((p.x - w.x) / (d || 1)) * CONFIG.wolfSpeed * 0.4 * dt;
      w.y += ((p.y - w.y) / (d || 1)) * CONFIG.wolfSpeed * 0.4 * dt;
    } else if (d > 30) {
      w.x += ((p.x - w.x) / d) * CONFIG.wolfSpeed * dt;
      w.y += ((p.y - w.y) / d) * CONFIG.wolfSpeed * dt;
    }
    w.facing = p.x >= w.x ? 1 : -1;
    w.attackCd -= dt;
    if (d < 44 && w.attackCd <= 0) {
      w.attackCd = CONFIG.wolfAttackCooldownSec;
      p.health -= CONFIG.wolfDamage;
      audio.hurt();
      burst(p.x, p.y - 10, '#e5484d', 8);
      game.message = 'A wolf bit you! Swing your axe — or get to the fire.';
    }
  }
  // Particles and floaters.
  for (const pt of game.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; }
  game.particles = game.particles.filter((pt) => pt.life > 0);
  for (const f of game.floaters) { f.y -= 24 * dt; f.life -= dt; }
  game.floaters = game.floaters.filter((f) => f.life > 0);
  // Day rollover + win / lose. Frozen in shot mode, for the same reason.
  const day = dayNumber(game);
  if (!shot && day !== game.lastDay) {
    game.lastDay = day;
    if (day > CONFIG.totalDaysToWin) { game.phase = 'won'; audio.win(); }
    else { audio.dawn(); game.message = `Day ${day} dawns. The vale is yours — for now.`; }
  }
  if (p.health <= 0) { p.health = 0; game.phase = 'lost'; }
  // Camera follows the player, clamped to the world.
  cam.x = clamp(p.x - 640, 0, CONFIG.worldWidth - 1280);
  cam.y = clamp(p.y - 360, 0, CONFIG.worldHeight - 720);
  // Aim hint: nearest gatherable node gets a ring.
  game.aimNode = nearestNode();
}

function render() {
  ctx.clearRect(0, 0, 1280, 720);
  drawWorld(ctx, game, cam);
  if (game.aimNode && game.phase === 'playing') {
    ctx.strokeStyle = 'rgba(255,210,62,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(game.aimNode.x - cam.x, game.aimNode.y - cam.y, 40, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(nodeLabel(game.aimNode.kind), game.aimNode.x - cam.x, game.aimNode.y - cam.y - 46);
    ctx.textAlign = 'left';
  }
  drawHUD(ctx, game);
}

if (shot) applyShot(shot);
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  endFrame(input);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for playtests: window.__game lets a test read state without
// changing the game, and window.__shot freezes a shot frame on demand.
window.__game = () => game;
document.getElementById('status').textContent = 'Emberfall Vale loaded. Press Enter to begin.';
