// World generation for Emberfall Vale: terrain tiles, trees, rocks, berry
// bushes, flowers, a pond, and the structures the player builds. The vale
// is one fixed seeded layout; gathering removes a node and structures are
// added by crafting, so the world visibly changes as you survive in it.
import { CONFIG } from './config.js';
import { mulberry32, range, pick } from './random.js';

export const WORLD_SEED = 20261130;

export function generateWorld() {
  const rand = mulberry32(WORLD_SEED);
  const tiles = [];
  const tileSize = 80;
  const cols = Math.ceil(CONFIG.worldWidth / tileSize);
  const rows = Math.ceil(CONFIG.worldHeight / tileSize);
  const grassTones = ['#5d8a4a', '#668f4e', '#577f45', '#6b9455'];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      tiles.push({ x: x * tileSize, y: y * tileSize, tone: pick(rand, grassTones), tuft: rand() });
    }
  }
  const nodes = [];
  const addNode = (kind, x, y, extra = {}) => nodes.push({ id: nodes.length, kind, x, y, hp: kind === 'tree' ? 3 : kind === 'rock' ? 3 : 1, ...extra });
  // Keep the spawn clearing open around the centre.
  const clear = (x, y) => Math.hypot(x - 1200, y - 800) > 260;
  for (let i = 0; i < 46; i++) {
    const x = range(rand, 90, CONFIG.worldWidth - 90);
    const y = range(rand, 90, CONFIG.worldHeight - 90);
    if (clear(x, y)) addNode('tree', x, y, { sway: rand() * 6.28 });
  }
  for (let i = 0; i < 26; i++) {
    const x = range(rand, 90, CONFIG.worldWidth - 90);
    const y = range(rand, 90, CONFIG.worldHeight - 90);
    if (clear(x, y)) addNode('rock', x, y);
  }
  for (let i = 0; i < 22; i++) {
    const x = range(rand, 90, CONFIG.worldWidth - 90);
    const y = range(rand, 90, CONFIG.worldHeight - 90);
    if (clear(x, y)) addNode('bush', x, y, { berries: 3 });
  }
  for (let i = 0; i < 30; i++) {
    const x = range(rand, 60, CONFIG.worldWidth - 60);
    const y = range(rand, 60, CONFIG.worldHeight - 60);
    if (clear(x, y)) addNode('flower', x, y, { color: pick(rand, ['#e8a0b4', '#f2d06b', '#c9a7e8', '#f6f6f6']) });
  }
  // One pond in the north-west, with reeds at its edge.
  const pond = { x: 420, y: 330, rx: 210, ry: 130 };
  for (let i = 0; i < 10; i++) {
    const a = rand() * 6.28;
    addNode('reed', pond.x + Math.cos(a) * pond.rx * 0.95, pond.y + Math.sin(a) * pond.ry * 0.95);
  }
  return { tiles, tileSize, nodes, pond, structures: [], wolves: [] };
}

export function nodeYield(kind) {
  if (kind === 'tree') return { wood: 2, fiber: 1 };
  if (kind === 'rock') return { stone: 2 };
  if (kind === 'bush') return { berry: 2 };
  if (kind === 'reed') return { fiber: 1 };
  return {};
}

export function nodeLabel(kind) {
  return { tree: 'Pine — chop for wood', rock: 'Rock — mine for stone', bush: 'Berry bush — gather berries', reed: 'Reeds — gather fiber', flower: 'Wildflowers' }[kind] || kind;
}
