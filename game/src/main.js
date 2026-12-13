// Emberline Tactics — boot and the one loop.
// The game moves between five screens: title, play, paused, win and lose.
// ?seed=N fixes the battle. ?shot=start|play|preview|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?selftest=1 plays a whole battle
// with the autopilot in this page and reports the result in
// window.__selftest and the document title, so a headless browser can
// verify the game end to end (move, attack, heal, win the map).

import { CANVAS_H, CANVAS_W, manhattan } from './config.js';
import { createWorld } from './world.js';
import {
  ACTION_CONFIRM, ACTION_DESELECT, ACTION_END_TURN, ACTION_MUTE,
  ACTION_PAUSE, ACTION_RESTART, ACTION_THREAT, createInput,
} from './input.js';
import {
  isMuted, playBump, playHeal, playHit, playKill, playLose, playMiss,
  playMove, playSelect, playWin, toggleMute, unlockAudio,
} from './audio.js';
import {
  createRenderer, hitTest, SCREEN_LOSE, SCREEN_PAUSED, SCREEN_PLAY,
  SCREEN_TITLE, SCREEN_WIN,
} from './render.js';
import { enemyIntent } from './ai.js';
import { runSelftest, stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
// Threat-range overlay (T): module-level so the shot stager and the live
// game both read it through viewState().
let showThreat = false;

function announce(message) {
  status.textContent = message;
}

/** The state the renderer reads, with the per-frame computed overlays. */
function viewState() {
  const s = world.state;
  const sel = world.selectedUnit();
  let preview = null;
  if (sel !== null && s.hover !== null) {
    const target = world.unitAt(s.hover.x, s.hover.y);
    if (target !== null && target.side !== sel.side) {
      const dist = manhattan(sel.x, sel.y, target.x, target.y);
      if (dist >= 1 && dist <= sel.range) preview = world.damagePreview(sel, target);
    }
  }
  // Enemy intent: each living foe's next-phase target, from the real AI
  // decision function (dry-run; the stream is snapshotted and restored).
  // Threat tiles: the union of the living foes' move ranges (existing BFS).
  let intents = null;
  let threatTiles = null;
  if (s.phase === 'player') {
    intents = world.aliveUnits('enemy').map((enemy) => ({
      enemy,
      target: enemyIntent(world, enemy),
    }));
    if (showThreat) {
      const seen = new Set();
      threatTiles = [];
      for (const enemy of world.aliveUnits('enemy')) {
        for (const tile of world.moveRange(enemy).values()) {
          const key = `${tile.x},${tile.y}`;
          if (!seen.has(key)) {
            seen.add(key);
            threatTiles.push({ x: tile.x, y: tile.y });
          }
        }
      }
    }
  }
  return {
    ...s,
    moveRange: sel !== null && !sel.acted && s.phase === 'player' ? world.moveRange(sel) : null,
    targets: sel !== null && !sel.acted ? world.targetsInRange(sel) : [],
    preview,
    intents,
    threatTiles,
    summary: world.summary(),
  };
}

function playSound(sound) {
  if (sound === 'move') playMove();
  else if (sound === 'hit') playHit();
  else if (sound === 'kill') playKill();
  else if (sound === 'miss') playMiss();
  else if (sound === 'heal') playHeal();
}

function runShot(name) {
  const scene = stageShot(name, world);
  world.state.selectedId = scene.selectId;
  world.state.hover = scene.hover;
  if (scene.hover !== null) {
    const u = world.unitAt(scene.hover.x, scene.hover.y);
    world.state.hoverUnitId = u !== null ? u.id : null;
  }
  let painted = 0;
  function paint() {
    renderer.draw(viewState(), scene.screen, { muted: isMuted(), bannerText: null }, scene.now);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let muted = false;
  let bannerText = null;
  let bannerUntil = 0;

  function showBanner(text, ms) {
    bannerText = text;
    bannerUntil = performance.now() + ms;
  }

  function endTurn() {
    if (world.state.phase !== 'player') return;
    unlockAudio();
    world.endPlayerPhase();
    if (world.state.phase === 'lost') {
      screen = SCREEN_LOSE;
      playLose();
      announce('Defeat. The last ember gutters out.');
    } else {
      showBanner('Enemy phase — the ash-spawn advance', 900);
      announce(`Round ${world.state.round}. Your move.`);
    }
  }

  function restart() {
    world.reset();
    screen = SCREEN_PLAY;
    announce('A new battle on the Ashen Meadow. Your move.');
  }

  function handleClick(point) {
    const hit = hitTest(world.state, point.x, point.y);
    if (hit === null) return;
    if (screen === SCREEN_TITLE) {
      unlockAudio();
      world.reset();
      screen = SCREEN_PLAY;
      announce('Your move. Click a warden to command it.');
      return;
    }
    if (screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      return;
    }
    if (screen === SCREEN_WIN || screen === SCREEN_LOSE) {
      unlockAudio();
      restart();
      return;
    }
    if (screen !== SCREEN_PLAY || world.state.phase !== 'player') return;
    // A click during the enemy-phase banner just dismisses it.
    if (bannerText !== null) {
      bannerText = null;
      return;
    }
    unlockAudio();
    if (hit.type === 'endturn') {
      endTurn();
      return;
    }
    const unit = world.unitAt(hit.x, hit.y);
    const sel = world.selectedUnit();
    if (unit !== null && unit.side === 'player') {
      world.state.selectedId = unit.id;
      playSelect();
      announce(`${unit.name}: move ${unit.move}, range ${unit.range}, damage ${unit.dmg}${unit.heal ? `, heals ${unit.heal}` : ''}.`);
      return;
    }
    if (unit !== null && unit.side === 'enemy' && sel === null) {
      world.state.hoverUnitId = unit.id;
      announce(`${unit.name}: ${unit.hp}/${unit.maxHp} HP, range ${unit.range}, damage ${unit.dmg}.`);
      return;
    }
    if (sel !== null && !sel.acted) {
      // Strike a foe in range.
      if (unit !== null && unit.side === 'enemy') {
        const done = world.attack(sel, unit);
        if (done !== null) {
          playSound(done.sound);
          if (world.state.phase === 'won') {
            screen = SCREEN_WIN;
            playWin();
            announce(`Victory in ${world.state.round} rounds!`);
          } else if (world.state.phase === 'lost') {
            screen = SCREEN_LOSE;
            playLose();
          }
          return;
        }
      }
      // Mend a hurt neighbour.
      if (unit !== null && unit.side === 'player' && sel.heal > 0) {
        const done = world.healUnit(sel, unit);
        if (done !== null) {
          playHeal();
          return;
        }
      }
      // Walk to an empty tile in range.
      if (unit === null) {
        const done = world.moveUnit(sel, hit.x, hit.y);
        if (done !== null) {
          playMove();
          return;
        }
        playBump();
        return;
      }
    }
    if (unit !== null) world.state.hoverUnitId = unit.id;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      muted = toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      unlockAudio();
      restart();
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (actions & ACTION_DESELECT) world.state.selectedId = null;
    if (actions & ACTION_THREAT) {
      showThreat = !showThreat;
      announce(showThreat ? 'Threat ranges on.' : 'Threat ranges off.');
    }
    if (actions & (ACTION_CONFIRM | ACTION_END_TURN)) {
      // Space/Enter during the enemy-phase banner just dismisses it.
      if (bannerText !== null) {
        bannerText = null;
      } else if (screen === SCREEN_TITLE) {
        unlockAudio();
        world.reset();
        screen = SCREEN_PLAY;
        announce('Your move. Click a warden to command it.');
      } else if (screen === SCREEN_WIN || screen === SCREEN_LOSE) {
        unlockAudio();
        restart();
      } else if (screen === SCREEN_PLAY && world.state.phase === 'player') {
        endTurn();
      }
    }
    const click = input.takeClick();
    if (click !== null) handleClick(click);
    // Hover tracking, for the preview and the unit card.
    const hover = input.hoverPoint();
    if (hover !== null) {
      const tile = world.tileFromPoint(hover.x, hover.y);
      world.state.hover = tile;
      if (tile !== null) {
        const u = world.unitAt(tile.x, tile.y);
        world.state.hoverUnitId = u !== null ? u.id : null;
      } else {
        world.state.hoverUnitId = null;
      }
    } else {
      world.state.hover = null;
      world.state.hoverUnitId = null;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (bannerText !== null && now >= bannerUntil) bannerText = null;
    handleActions();
    renderer.draw(viewState(), screen, { muted, bannerText }, now / 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberline Tactics. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (selftest) {
  const report = runSelftest(world);
  window.__selftest = report;
  document.title = `SELFTEST ${report.won ? 'PASS' : 'FAIL'} rounds=${report.rounds} slain=${report.enemiesSlain}/5 lost=${report.wardensLost} acc=${report.accuracy}%`;
  runShot('end');
} else if (shot) runShot(shot);
else runGame();
