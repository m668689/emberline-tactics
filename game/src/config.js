// Emberline Tactics — board, terrain and unit definitions.
// One map: Ashen Meadow, a 12x9 field split by a river with a single bridge.
// Terrain: '.' plain, 'F' forest (+1 defence, -10% to be hit), 'R' river
// (impassable), 'B' bridge (passable), 'X' rubble (blocks movement).

export const TILE = 60;
export const COLS = 12;
export const ROWS = 9;
export const BOARD_X = 20;
export const BOARD_Y = 104;
export const CANVAS_W = 1280;
export const CANVAS_H = 720;

export const MAP_ROWS = [
  '..F...R.....',
  '..F..XR.F...',
  '......R.....',
  '...FF.R..F..',
  '......B.....',
  '..FF..R...F.',
  '.....XR.F...',
  '..F...R..F..',
  '......R.....',
];

export const FOREST_DEFENCE = 1;
export const FOREST_HIT_PENALTY = 10;
export const DISTANCE_HIT_PENALTY = 5;

/** Unit kinds: the three Emberline wardens and the five ash-spawn.
 * Numbers are the pre-registration roster, tuned after playtesting
 * (2026-12-14): the first build's 5v3 damage race ran 15 vs 9 a round
 * and the autopilot lost 10/10 — the wardens need the extra staying
 * power below, and the ash-spawn one less point of bite, for a competent
 * player to win through the bridge funnel. A second round (same day):
 * the bridge-holding Vanguard still fell in round 3 — two Spitters
 * plinking it from across the river for 2 each out-damaged the mend
 * (9 in, 3 out a round) — so the Spitter's cinders chip for 1 and the
 * mend rises to 4. Roles are unchanged. */
export const UNIT_DEFS = {
  vanguard: {
    kind: 'vanguard', side: 'player', name: 'Vanguard', title: 'Blade of the Emberline',
    move: 4, range: 1, maxHp: 12, dmg: 4, heal: 0,
    color: '#e8b34b', dark: '#8a6420', glyph: 'sword',
    blurb: 'A sword-warden. Holds the line; hits hard up close.',
  },
  ranger: {
    kind: 'ranger', side: 'player', name: 'Ranger', title: 'Ashen Bow',
    move: 3, range: 3, maxHp: 10, dmg: 3, heal: 0,
    color: '#7ec850', dark: '#3f6b2a', glyph: 'bow',
    blurb: 'A longbow scout. Shoots over the river from three tiles away.',
  },
  mendicant: {
    kind: 'mendicant', side: 'player', name: 'Mendicant', title: 'Ember Mendicant',
    move: 3, range: 1, maxHp: 10, dmg: 2, heal: 4,
    color: '#6fb7ff', dark: '#2f5d8f', glyph: 'staff',
    blurb: 'A wandering healer. Weak strike, but mends an adjacent ally for 4.',
  },
  husk: {
    kind: 'husk', side: 'enemy', name: 'Husk', title: 'Ash Husk',
    move: 3, range: 1, maxHp: 7, dmg: 2, heal: 0,
    color: '#9aa3ad', dark: '#565e68', glyph: 'husk',
    blurb: 'A hollowed soldier. Shambles forward and claws.',
  },
  spitter: {
    kind: 'spitter', side: 'enemy', name: 'Spitter', title: 'Cinder Spitter',
    move: 2, range: 3, maxHp: 5, dmg: 1, heal: 0,
    color: '#b678e0', dark: '#6b3a8f', glyph: 'spit',
    blurb: 'A spitting horror. Lobs burning cinders from three tiles away.',
  },
  brute: {
    kind: 'brute', side: 'enemy', name: 'Brute', title: 'Ash Brute',
    move: 2, range: 1, maxHp: 14, dmg: 4, heal: 0,
    color: '#d2544a', dark: '#7c2a24', glyph: 'brute',
    blurb: 'A hulking mass of ash and bone. Slow, huge, hits like a landslide.',
  },
};

/** Rally posts for the autopilot's defensive line: the Vanguard holds the
 * bridge itself (only one melee foe can reach it there), the Ranger covers
 * the bridge mouth from the forest, the Mendicant stands right behind the
 * Vanguard, in reach of both. */
export const RALLY_POSTS = {
  vanguard: { x: 6, y: 4 },
  ranger: { x: 4, y: 4 },
  mendicant: { x: 5, y: 4 },
};

/** Starting tiles: wardens on the west bank, ash-spawn on the east. */
export const DEPLOYMENT = [
  { kind: 'vanguard', x: 1, y: 4 },
  { kind: 'ranger', x: 1, y: 2 },
  { kind: 'mendicant', x: 1, y: 6 },
  { kind: 'husk', x: 10, y: 2 },
  { kind: 'husk', x: 10, y: 6 },
  { kind: 'spitter', x: 9, y: 3 },
  { kind: 'spitter', x: 9, y: 5 },
  { kind: 'brute', x: 10, y: 4 },
];

/** Terrain letter at (x, y); out of bounds reads as rubble (blocked). */
export function terrainAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return 'X';
  return MAP_ROWS[y][x];
}

/** Key of a tile, for Maps and Sets. */
export function tileKey(x, y) {
  return `${x},${y}`;
}

export function manhattan(ax, ay, bx, by) {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}
