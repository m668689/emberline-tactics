// Emberline Tactics — the rules: grid, terrain, movement, combat, turns.
// Everything the game does goes through here, and every roll draws from the
// world's single seeded stream, so a fixed seed replays the same game.

import {
  BOARD_X, BOARD_Y, COLS, DEPLOYMENT, DISTANCE_HIT_PENALTY, FOREST_DEFENCE,
  FOREST_HIT_PENALTY, ROWS, TILE, UNIT_DEFS, manhattan, terrainAt, tileKey,
} from './config.js';
import { createRng } from './random.js';
import { enemyAct } from './ai.js';

export const PHASE_PLAYER = 'player';
export const PHASE_ENEMY = 'enemy';
export const PHASE_WON = 'won';
export const PHASE_LOST = 'lost';

/** A tile a unit may walk onto: plain, forest or bridge — never river or rubble. */
export function walkable(x, y) {
  const t = terrainAt(x, y);
  return t === '.' || t === 'F' || t === 'B';
}

export function createWorld(seed) {
  const world = {
    state: null,
    reset() {
      const rng = createRng(seed);
      const units = DEPLOYMENT.map((d, i) => {
        const def = UNIT_DEFS[d.kind];
        return {
          id: i,
          kind: d.kind,
          side: def.side,
          name: def.name,
          title: def.title,
          x: d.x,
          y: d.y,
          hp: def.maxHp,
          maxHp: def.maxHp,
          move: def.move,
          range: def.range,
          dmg: def.dmg,
          heal: def.heal,
          color: def.color,
          dark: def.dark,
          glyph: def.glyph,
          blurb: def.blurb,
          moved: false,
          acted: false,
          alive: true,
        };
      });
      this.state = {
        seed,
        rng,
        round: 1,
        phase: PHASE_PLAYER,
        units,
        selectedId: null,
        hover: null,
        hoverUnitId: null,
        log: ['The ash-spawn cross the river at dawn. Hold the Emberline.'],
        enemiesSlain: 0,
        wardensLost: 0,
        attacksMade: 0,
        attacksHit: 0,
      };
    },

    log(message) {
      const { log } = this.state;
      log.push(message);
      if (log.length > 48) log.splice(0, log.length - 48);
    },

    unitAt(x, y) {
      return this.state.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
    },

    unitById(id) {
      return this.state.units.find((u) => u.id === id) ?? null;
    },

    selectedUnit() {
      const { selectedId } = this.state;
      if (selectedId === null) return null;
      const u = this.unitById(selectedId);
      return u !== null && u.alive ? u : null;
    },

    aliveUnits(side) {
      return this.state.units.filter((u) => u.alive && u.side === side);
    },

    /**
     * Breadth-first move range for `unit`: every tile it can reach with its
     * move points, with the path that gets there. Units block tiles — a unit
     * can neither pass through nor stop on an occupied tile.
     */
    moveRange(unit) {
      const reached = new Map();
      const start = tileKey(unit.x, unit.y);
      reached.set(start, { x: unit.x, y: unit.y, cost: 0, prev: null });
      const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
      while (queue.length > 0) {
        const cur = queue.shift();
        if (cur.cost >= unit.move) continue;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cur.x + dx;
          const ny = cur.y + dy;
          if (!walkable(nx, ny)) continue;
          if (this.unitAt(nx, ny) !== null) continue;
          const key = tileKey(nx, ny);
          if (reached.has(key)) continue;
          reached.set(key, { x: nx, y: ny, cost: cur.cost + 1, prev: tileKey(cur.x, cur.y) });
          queue.push({ x: nx, y: ny, cost: cur.cost + 1 });
        }
      }
      reached.delete(start);
      return reached;
    },

    /** Shortest walkable path for `unit` to (tx, ty), or null. */
    findPath(unit, tx, ty) {
      const range = this.moveRange(unit);
      const goal = range.get(tileKey(tx, ty));
      if (!goal) return null;
      const steps = [];
      let node = goal;
      while (node.prev !== null) {
        steps.unshift({ x: node.x, y: node.y });
        node = range.get(node.prev);
      }
      return steps;
    },

    /** Living enemies of `unit` within its weapon range. */
    targetsInRange(unit) {
      return this.state.units.filter(
        (u) => u.alive && u.side !== unit.side
          && manhattan(unit.x, unit.y, u.x, u.y) >= 1
          && manhattan(unit.x, unit.y, u.x, u.y) <= unit.range,
      );
    },

    /** Living allies of `unit` one tile away (the Mendicant's reach). */
    alliesAdjacent(unit) {
      return this.state.units.filter(
        (u) => u.alive && u.side === unit.side && u.id !== unit.id
          && manhattan(unit.x, unit.y, u.x, u.y) === 1,
      );
    },

    /** Chance to hit, in percent: forest cover and long shots both cost. */
    hitChance(att, def) {
      const dist = manhattan(att.x, att.y, def.x, def.y);
      let chance = 100;
      if (terrainAt(def.x, def.y) === 'F') chance -= FOREST_HIT_PENALTY;
      if (dist > 1) chance -= DISTANCE_HIT_PENALTY * (dist - 1);
      return Math.max(50, chance);
    },

    /** Damage preview: what a hit would deal, before the ±1 roll. */
    damagePreview(att, def) {
      const forest = terrainAt(def.x, def.y) === 'F' ? FOREST_DEFENCE : 0;
      const base = Math.max(1, att.dmg - forest);
      return { min: Math.max(1, base - 1), max: base + 1, chance: this.hitChance(att, def), forest };
    },

    /** Move `unit` to (tx, ty) if it is in range. Returns 'move' or null. */
    moveUnit(unit, tx, ty) {
      if (!unit.alive || unit.moved || this.state.phase !== PHASE_PLAYER) return null;
      if (unit.side !== 'player') return null;
      const range = this.moveRange(unit);
      if (!range.has(tileKey(tx, ty))) return null;
      unit.x = tx;
      unit.y = ty;
      unit.moved = true;
      this.log(`${unit.name} moves.`);
      return 'move';
    },

    /**
     * `att` strikes `def`. Damage is the weapon's damage ±1 from the seeded
     * stream, minus 1 when the defender stands in forest. A miss is rolled
     * first and always explains itself in the log.
     */
    attack(att, def) {
      if (!att.alive || !def.alive || att.acted) return null;
      const dist = manhattan(att.x, att.y, def.x, def.y);
      if (dist < 1 || dist > att.range) return null;
      const { rng } = this.state;
      att.acted = true;
      this.state.attacksMade += 1;
      const chance = this.hitChance(att, def);
      const roll = rng.nextInt(1, 100);
      if (roll > chance) {
        const why = terrainAt(def.x, def.y) === 'F'
          ? 'forest cover turned the blow'
          : (dist > 1 ? 'the long shot went wide' : 'the blow glanced off');
        this.log(`${att.name} attacks ${def.name} — miss! (${why}, needed ${chance}, rolled ${roll}.)`);
        return { sound: 'miss', hit: false, dmg: 0, killed: false };
      }
      const forest = terrainAt(def.x, def.y) === 'F' ? FOREST_DEFENCE : 0;
      const dmg = Math.max(1, att.dmg + rng.nextInt(-1, 1) - forest);
      def.hp -= dmg;
      this.state.attacksHit += 1;
      let killed = false;
      if (def.hp <= 0) {
        def.hp = 0;
        def.alive = false;
        killed = true;
        if (def.side === 'enemy') this.state.enemiesSlain += 1;
        else this.state.wardensLost += 1;
      }
      this.log(`${att.name} hits ${def.name} for ${dmg}${forest ? ' (forest soaked 1)' : ''}${killed ? ` — ${def.name} falls!` : ` (${def.hp}/${def.maxHp} left).`}`);
      this.checkEnd();
      return { sound: killed ? 'kill' : 'hit', hit: true, dmg, killed };
    },

    /** The Mendicant mends an adjacent ally for 4, capped at full health. */
    healUnit(healer, ally) {
      if (!healer.alive || !ally.alive || healer.acted || healer.heal <= 0) return null;
      if (manhattan(healer.x, healer.y, ally.x, ally.y) !== 1) return null;
      if (ally.hp >= ally.maxHp) return null;
      healer.acted = true;
      const healed = Math.min(healer.heal, ally.maxHp - ally.hp);
      ally.hp += healed;
      this.log(`${healer.name} mends ${ally.name} for ${healed} (${ally.hp}/${ally.maxHp}).`);
      return { sound: 'heal', healed };
    },

    /** The player ends the turn: every living enemy acts, then a new round. */
    endPlayerPhase() {
      if (this.state.phase !== PHASE_PLAYER) return null;
      this.state.phase = PHASE_ENEMY;
      this.state.selectedId = null;
      this.log(`— Round ${this.state.round}: the ash-spawn advance —`);
      for (const enemy of this.aliveUnits('enemy')) {
        enemy.moved = false;
        enemy.acted = false;
        enemyAct(this, enemy);
        if (this.state.phase === PHASE_LOST) break;
      }
      if (this.state.phase !== PHASE_LOST) {
        this.state.round += 1;
        // Hard backstop: a battle that drags past round 30 ends in defeat,
        // so no stalemate can ever hang the game.
        if (this.state.round > 30) {
          this.state.phase = PHASE_LOST;
          this.log('Thirty rounds, and the ash-spawn still stand — the Emberline falls.');
        } else {
          for (const u of this.aliveUnits('player')) {
            u.moved = false;
            u.acted = false;
          }
          this.state.phase = PHASE_PLAYER;
          this.log(`— Round ${this.state.round}: your move —`);
        }
      }
      return 'enemy';
    },

    checkEnd() {
      if (this.state.phase === PHASE_WON || this.state.phase === PHASE_LOST) return;
      if (this.aliveUnits('enemy').length === 0) {
        this.state.phase = PHASE_WON;
        this.log(`Victory! The Emberline holds after ${this.state.round} round${this.state.round === 1 ? '' : 's'}.`);
      } else if (this.aliveUnits('player').length === 0) {
        this.state.phase = PHASE_LOST;
        this.log('Defeat. The last ember gutters out.');
      }
    },

    /** One-line battle report for the end screens. */
    summary() {
      const { round, enemiesSlain, wardensLost, attacksMade, attacksHit } = this.state;
      const accuracy = attacksMade === 0 ? 100 : Math.round((attacksHit / attacksMade) * 100);
      return {
        rounds: round,
        enemiesSlain,
        wardensLost,
        accuracy,
        wardensLeft: this.aliveUnits('player').length,
      };
    },

    /** Pixel centre of a tile, for the renderer and hit-testing. */
    tileCenter(x, y) {
      return { x: BOARD_X + x * TILE + TILE / 2, y: BOARD_Y + y * TILE + TILE / 2 };
    },

    /** Which tile a canvas point falls on, or null. */
    tileFromPoint(px, py) {
      const x = Math.floor((px - BOARD_X) / TILE);
      const y = Math.floor((py - BOARD_Y) / TILE);
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
      return { x, y };
    },
  };
  world.reset();
  return world;
}
