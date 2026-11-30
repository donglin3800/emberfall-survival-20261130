// Emberfall Vale — tuning constants for the whole game.
// One place for every number a designer would tune: world size, day
// length, drain rates, costs and wolf behaviour. Nothing here reads the
// network or the environment; these are plain numbers.
export const CONFIG = {
  worldWidth: 2400,
  worldHeight: 1600,
  viewWidth: 1280,
  viewHeight: 720,
  dayLengthSec: 90,
  totalDaysToWin: 5,
  playerSpeed: 230,
  playerRadius: 18,
  gatherRange: 90,
  gatherTimeSec: 0.45,
  maxHealth: 100,
  maxHunger: 100,
  hungerDrainPerSec: 0.55,
  starveDamagePerSec: 2.0,
  healthRegenNearFirePerSec: 3.0,
  fireWarmRadius: 170,
  wolfSpeed: 132,
  wolfRadius: 20,
  wolfDamage: 9,
  wolfAttackCooldownSec: 1.1,
  wolfHealth: 30,
  axeDamage: 15,
  axeRange: 78,
  axeArc: 1.9,
  costs: {
    campfire: { wood: 5, stone: 3 },
    wall: { wood: 4 },
    shelter: { wood: 8, stone: 2 },
    torch: { wood: 2, berry: 1 },
  },
  berryHeal: 12,
  berryHunger: 26,
  startInventory: { wood: 0, stone: 0, berry: 2, fiber: 0 },
};

export const RECIPES = [
  { key: 'campfire', name: 'Campfire', cost: CONFIG.costs.campfire, blurb: 'Light + warmth. Heals nearby, keeps wolves back.' },
  { key: 'wall', name: 'Palisade wall', cost: CONFIG.costs.wall, blurb: 'Blocks wolves. Build a ring around your fire.' },
  { key: 'shelter', name: 'Lean-to shelter', cost: CONFIG.costs.shelter, blurb: 'Sleep through the night, restore health.' },
  { key: 'torch', name: 'Torch', cost: CONFIG.costs.torch, blurb: 'Carry light into the dark. Wolves hate it.' },
];

export const ITEM_NAMES = { wood: 'Wood', stone: 'Stone', berry: 'Berry', fiber: 'Fiber' };
export const ITEM_COLORS = { wood: '#b07a3a', stone: '#9aa3ad', berry: '#e5484d', fiber: '#7dc383' };
