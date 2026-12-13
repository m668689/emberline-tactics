// Emberline Tactics — the screenshot scenes behind ?shot=start|play|preview|end.
// Each one plays the real rules forward from a fresh battle, steered by the
// autopilot, so the frame is what a real game looks like and the same seed
// always gives the same frame. Staging also returns which unit to select
// and which tile to hover, so the range overlay and damage preview show.

import { autopilotGame, autopilotUnit } from './ai.js';
import { SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

/** Play whole rounds with the autopilot until `stop` says so (max 12 rounds). */
function runRoundsUntil(world, stop, maxRounds = 12) {
  for (let r = 0; r < maxRounds; r += 1) {
    for (const unit of world.aliveUnits('player')) {
      autopilotUnit(world, unit);
      if (world.state.phase === 'won' || world.state.phase === 'lost') return;
    }
    if (world.state.phase === 'won' || world.state.phase === 'lost') return;
    world.endPlayerPhase();
    if (stop(world)) return;
    if (world.state.phase === 'won' || world.state.phase === 'lost') return;
  }
}

/** A fresh, unacted warden that can strike right now, or null. Prefers the
 * warden with the most room to move, so the staged frame shows the blue
 * move range as well as the strike. */
function attackReadyWarden(world) {
  const ready = world.aliveUnits('player').filter(
    (u) => !u.acted && world.targetsInRange(u).length > 0,
  );
  if (ready.length === 0) return null;
  return ready.reduce((a, b) => (world.moveRange(b).size > world.moveRange(a).size ? b : a), ready[0]);
}

/** The weakest foe in `unit`'s range (the one the preview should point at). */
function weakestTarget(world, unit) {
  const targets = world.targetsInRange(unit);
  if (targets.length === 0) return null;
  return targets.reduce((a, b) => (b.hp < a.hp ? b : a), targets[0]);
}

/**
 * Set `world` to the named scene and return the screen to draw plus the
 * selection and hover that frame the shot. `now` is the frozen animation
 * time for the frame.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    // Mid-battle: two full rounds in, at least one foe slain, then on to a
    // moment a warden can strike — selected, move range showing, the foe
    // hovered with its damage preview up.
    runRoundsUntil(world, (w) => w.state.round >= 3 && w.state.enemiesSlain >= 1);
    runRoundsUntil(world, () => attackReadyWarden(world) !== null, 6);
    if (world.state.phase === 'won') {
      return { screen: SCREEN_WIN, now: 6.0, selectId: null, hover: null };
    }
    const sel = attackReadyWarden(world) ?? world.aliveUnits('player')[0];
    const target = sel ? weakestTarget(world, sel) : null;
    return {
      screen: SCREEN_PLAY,
      now: 6.0,
      selectId: sel ? sel.id : null,
      hover: target ? { x: target.x, y: target.y } : null,
    };
  }
  if (name === 'preview') {
    // A warden about to strike: selected, the foe hovered, the damage
    // preview and the turn-order bar in frame.
    runRoundsUntil(world, () => attackReadyWarden(world) !== null);
    const sel = attackReadyWarden(world) ?? world.aliveUnits('player')[0];
    const target = sel ? weakestTarget(world, sel) : null;
    return {
      screen: SCREEN_PLAY,
      now: 6.0,
      selectId: sel ? sel.id : null,
      hover: target ? { x: target.x, y: target.y } : null,
    };
  }
  if (name === 'end') {
    // The whole battle, played out to the victory screen.
    autopilotGame(world, 60);
    return { screen: world.state.phase === 'won' ? SCREEN_WIN : SCREEN_PLAY, now: 6.0, selectId: null, hover: null };
  }
  // Start: the title over the fresh deployment.
  return { screen: SCREEN_TITLE, now: 6.0, selectId: null, hover: null };
}

/** Play a whole battle with the autopilot and report the outcome. */
export function runSelftest(world) {
  world.reset();
  const result = autopilotGame(world, 60);
  const summary = world.summary();
  return {
    won: result.won,
    lost: result.lost,
    rounds: summary.rounds,
    enemiesSlain: summary.enemiesSlain,
    wardensLost: summary.wardensLost,
    accuracy: summary.accuracy,
    screen: world.state.phase,
  };
}
