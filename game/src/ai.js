// Emberline Tactics — the enemy mind and the autopilot.
// The enemy AI is a fixed, deterministic heuristic: walk toward the nearest
// warden (breadth-first, through passable ground), then strike the weakest
// warden in range. Ties break on the world's seeded stream, never on
// Math.random, so the same seed always plays the same battle. The autopilot
// plays the wardens with a defensive line — rally posts by the bridge,
// retreats when badly hurt, a Mendicant that stays near the line — so the
// screenshots and the self-test stage real games played forward from a
// fixed seed.

import { RALLY_POSTS, manhattan, terrainAt } from './config.js';

/**
 * The tile `unit` should walk to: among its reachable tiles, one it can
 * strike from (staying as far back as its range allows — a bowman holds
 * at range 3, a swordsman closes to 1), or, when none is in range, the
 * closest tile to the nearest of `targets`. Forest ground breaks ties.
 * Returns null when the unit has nowhere to go.
 */
function approachTile(world, unit, targets, range = unit.range) {
  if (targets.length === 0) return null;
  const tiles = [...world.moveRange(unit).values()];
  if (tiles.length === 0) return null;
  let best = null;
  let bestScore = -Infinity;
  for (const tile of tiles) {
    let nearest = Infinity;
    for (const t of targets) nearest = Math.min(nearest, manhattan(tile.x, tile.y, t.x, t.y));
    const forest = terrainAt(tile.x, tile.y) === 'F' ? 0.5 : 0;
    const score = (nearest <= range ? 1000 + nearest : -nearest) + forest;
    if (score > bestScore || (score === bestScore && world.state.rng.next() < 0.5)) {
      bestScore = score;
      best = tile;
    }
  }
  return best;
}

/** The weakest living foe in `unit`'s range (ties: the seeded stream picks). */
function weakestInRange(world, unit) {
  const targets = world.targetsInRange(unit);
  if (targets.length === 0) return null;
  let best = targets[0];
  for (const t of targets.slice(1)) {
    if (t.hp < best.hp || (t.hp === best.hp && world.state.rng.next() < 0.5)) best = t;
  }
  return best;
}

/** Walk `unit` to `tile` (a tile from its move range) and log the step. */
function stepTo(world, unit, tile) {
  unit.x = tile.x;
  unit.y = tile.y;
  unit.moved = true;
  world.log(`${unit.name} moves.`);
}

/** The reachable tile farthest from the nearest living foe — a fighting retreat. */
function fleeTile(world, unit) {
  const foes = world.aliveUnits('enemy');
  if (foes.length === 0) return null;
  const tiles = [...world.moveRange(unit).values()];
  if (tiles.length === 0) return null;
  let best = null;
  let bestScore = -Infinity;
  for (const tile of tiles) {
    let nearest = Infinity;
    for (const foe of foes) nearest = Math.min(nearest, manhattan(tile.x, tile.y, foe.x, foe.y));
    const forest = terrainAt(tile.x, tile.y) === 'F' ? 0.5 : 0;
    const score = nearest + forest;
    if (score > bestScore || (score === bestScore && world.state.rng.next() < 0.5)) {
      bestScore = score;
      best = tile;
    }
  }
  return best;
}

/** One enemy unit takes its turn: strike if it can, else close in and strike. */
export function enemyAct(world, enemy) {
  if (!enemy.alive) return;
  let target = weakestInRange(world, enemy);
  if (target === null) {
    const tile = approachTile(world, enemy, world.aliveUnits('player'));
    if (tile !== null) {
      enemy.x = tile.x;
      enemy.y = tile.y;
      world.log(`${enemy.name} advances.`);
    }
    target = weakestInRange(world, enemy);
  }
  if (target !== null) world.attack(enemy, target);
}

/**
 * What `enemy` will do on its next phase, computed by running the REAL
 * decision above as a dry run: strike the weakest warden already in
 * range, else walk to its approach tile and strike from there. The
 * world's seeded stream is snapshotted and restored around the run, so
 * the preview consumes no rolls and the battle plays out identically
 * with or without it — the panel may call this every frame.
 * Returns the intended target unit, or null when the enemy cannot reach
 * anyone even after moving (it is just advancing).
 */
export function enemyIntent(world, enemy) {
  if (!enemy.alive) return null;
  const { rng } = world.state;
  const saved = rng.snapshot();
  try {
    let target = weakestInRange(world, enemy);
    if (target !== null) return target;
    const tile = approachTile(world, enemy, world.aliveUnits('player'));
    if (tile === null) return null;
    const sx = enemy.x;
    const sy = enemy.y;
    enemy.x = tile.x;
    enemy.y = tile.y;
    try {
      target = weakestInRange(world, enemy);
    } finally {
      enemy.x = sx;
      enemy.y = sy;
    }
    return target;
  } finally {
    rng.restore(saved);
  }
}

/**
 * One warden's autopilot turn: mend, retreat when badly hurt, strike the
 * weakest foe in range, otherwise take up the rally post by the bridge
 * and hold it — the ash-spawn must funnel over the bridge to reach the
 * line, and a warden at its post with nothing in range advances to meet
 * them rather than stall the battle.
 */
export function autopilotUnit(world, unit) {
  if (!unit.alive || unit.acted) return null;
  let sound = null;
  const hurt = (u) => u.hp < u.maxHp;
  if (unit.heal > 0) {
    const hurtAdjacent = world.alliesAdjacent(unit).filter(hurt);
    if (hurtAdjacent.length > 0) {
      hurtAdjacent.sort((a, b) => a.hp - b.hp);
      const done = world.healUnit(unit, hurtAdjacent[0]);
      if (done !== null) return done.sound;
    }
    // Walk to a hurt ally — but only a nearby one; chasing across the map
    // is how mendicants get themselves killed.
    const hurtAllies = world.aliveUnits('player')
      .filter((a) => a.id !== unit.id && hurt(a));
    if (hurtAllies.length > 0) {
      hurtAllies.sort((a, b) => (a.hp - b.hp)
        || (manhattan(unit.x, unit.y, a.x, a.y) - manhattan(unit.x, unit.y, b.x, b.y)));
      const ally = hurtAllies[0];
      if (manhattan(unit.x, unit.y, ally.x, ally.y) <= 4) {
        const tile = approachTile(world, unit, [ally], 1);
        if (tile !== null) stepTo(world, unit, tile);
        const nowAdjacent = world.alliesAdjacent(unit).filter(hurt);
        if (nowAdjacent.length > 0) {
          nowAdjacent.sort((a, b) => a.hp - b.hp);
          const done = world.healUnit(unit, nowAdjacent[0]);
          if (done !== null) return done.sound;
        }
        return sound;
      }
    }
  }
  // Badly hurt and a foe breathing down your neck: fall back to the
  // Mendicant instead of standing there to be finished.
  const nearestFoe = world.aliveUnits('enemy').reduce(
    (best, foe) => {
      const d = manhattan(unit.x, unit.y, foe.x, foe.y);
      return d < best.d ? { foe, d } : best;
    },
    { foe: null, d: Infinity },
  );
  // Badly hurt and a foe breathing down your neck: fall back — unless the
  // Mendicant stands beside you, in which case hold: the mend comes this
  // same round, after your strike. (The Mendicant cannot mend itself, so
  // it always falls back when hurt.)
  const mendicantNear = world.aliveUnits('player').some(
    (a) => a.heal > 0 && a.id !== unit.id && manhattan(unit.x, unit.y, a.x, a.y) === 1,
  );
  if (unit.hp * 5 <= unit.maxHp * 2 && nearestFoe.d <= 2 && !mendicantNear) {
    const tile = fleeTile(world, unit);
    if (tile !== null) {
      stepTo(world, unit, tile);
      const target = weakestInRange(world, unit);
      if (target !== null) {
        const done = world.attack(unit, target);
        if (done !== null) sound = done.sound;
      }
      return sound;
    }
  }
  let target = weakestInRange(world, unit);
  if (target !== null) {
    const done = world.attack(unit, target);
    if (done !== null) sound = done.sound;
    return sound;
  }
  const post = RALLY_POSTS[unit.kind];
  if (post && (unit.x !== post.x || unit.y !== post.y)) {
    const tile = approachTile(world, unit, [{ x: post.x, y: post.y }], 0);
    if (tile !== null) stepTo(world, unit, tile);
    target = weakestInRange(world, unit);
    if (target !== null) {
      const done = world.attack(unit, target);
      if (done !== null) sound = done.sound;
    }
    return sound;
  }
  // At the post with nothing in range: go and meet the enemy.
  const tile = approachTile(world, unit, world.aliveUnits('enemy'));
  if (tile !== null) stepTo(world, unit, tile);
  target = weakestInRange(world, unit);
  if (target !== null) {
    const done = world.attack(unit, target);
    if (done !== null) sound = done.sound;
  }
  unit.moved = true;
  return sound;
}

/**
 * Play the whole battle with the autopilot until it ends or `maxRounds`
 * rounds pass. Returns { won, lost, rounds } — the shape the self-test
 * and the screenshot staging read.
 */
export function autopilotGame(world, maxRounds = 60) {
  let rounds = 0;
  while (world.state.phase !== 'won' && world.state.phase !== 'lost' && rounds < maxRounds) {
    for (const unit of world.aliveUnits('player')) {
      autopilotUnit(world, unit);
      if (world.state.phase === 'won' || world.state.phase === 'lost') break;
    }
    if (world.state.phase === 'won' || world.state.phase === 'lost') break;
    world.endPlayerPhase();
    rounds += 1;
  }
  return {
    won: world.state.phase === 'won',
    lost: world.state.phase === 'lost',
    rounds: world.state.round,
  };
}
