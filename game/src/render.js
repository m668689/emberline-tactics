// Emberline Tactics — the renderer: one canvas, flat readable art.
// The board stays legible at a glance: terrain reads by colour and shape,
// move range is a blue wash, attackable foes carry a red ring, and the
// right panel always says what the selected unit can do and what it will
// deal. No images, no fonts, no network — everything is drawn.

import {
  BOARD_X, BOARD_Y, CANVAS_H, CANVAS_W, COLS, ROWS, TILE, terrainAt,
} from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';
export const SCREEN_LOSE = 'lose';

const PANEL_X = 760;
const PANEL_W = 500;
const LOG_Y = 652;

const END_TURN_BUTTON = { x: PANEL_X, y: 556, w: 240, h: 44 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawGlyph(ctx, glyph, cx, cy, s, color) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, s * 0.12);
  ctx.lineCap = 'round';
  if (glyph === 'sword') {
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.45, cy + s * 0.45);
    ctx.lineTo(cx + s * 0.4, cy - s * 0.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.15, cy + s * 0.25);
    ctx.lineTo(cx + s * 0.25, cy - s * 0.15);
    ctx.stroke();
  } else if (glyph === 'bow') {
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.5, -Math.PI * 0.7, Math.PI * 0.7);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + s * 0.38, cy - s * 0.36);
    ctx.lineTo(cx + s * 0.38, cy + s * 0.36);
    ctx.stroke();
  } else if (glyph === 'staff') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - s * 0.5);
    ctx.lineTo(cx, cy + s * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.42, s * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (glyph === 'husk') {
    ctx.beginPath();
    ctx.arc(cx, cy - s * 0.08, s * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c1f24';
    ctx.beginPath();
    ctx.arc(cx - s * 0.13, cy - s * 0.12, s * 0.07, 0, Math.PI * 2);
    ctx.arc(cx + s * 0.13, cy - s * 0.12, s * 0.07, 0, Math.PI * 2);
    ctx.fill();
  } else if (glyph === 'spit') {
    for (let i = 0; i < 3; i += 1) {
      const a = -Math.PI / 2 + (i - 1) * 0.7;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * s * 0.5, cy + Math.sin(a) * s * 0.5);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, s * 0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (glyph === 'brute') {
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.42, cy - s * 0.2);
    ctx.lineTo(cx - s * 0.42, cy + s * 0.35);
    ctx.lineTo(cx + s * 0.42, cy + s * 0.35);
    ctx.lineTo(cx + s * 0.42, cy - s * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.42, cy - s * 0.2);
    ctx.lineTo(cx - s * 0.55, cy - s * 0.5);
    ctx.moveTo(cx + s * 0.42, cy - s * 0.2);
    ctx.lineTo(cx + s * 0.55, cy - s * 0.5);
    ctx.stroke();
  }
}

function drawUnit(ctx, unit, selected, now) {
  const cx = BOARD_X + unit.x * TILE + TILE / 2;
  const cy = BOARD_Y + unit.y * TILE + TILE / 2;
  const r = TILE * 0.36;
  ctx.globalAlpha = unit.acted && unit.side === 'player' ? 0.55 : 1;
  // Faction ring.
  ctx.beginPath();
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fillStyle = unit.side === 'player' ? '#e8d9a0' : '#3a2a2a';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = unit.color;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = unit.dark;
  ctx.stroke();
  drawGlyph(ctx, unit.glyph, cx, cy, r * 1.1, unit.side === 'player' ? '#241d08' : '#f2ead8');
  // Selected: a gold pulse ring.
  if (selected) {
    const pulse = 3 + Math.sin(now * 4) * 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 8 + pulse, 0, Math.PI * 2);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffd76a';
    ctx.stroke();
  }
  // Faction pennant under the disc: gold for a warden, ash-red for a
  // foe — the sides read at a glance, not only by fill colour.
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy + r + 2);
  ctx.lineTo(cx + 6, cy + r + 2);
  ctx.lineTo(cx, cy + r + 10);
  ctx.closePath();
  ctx.fillStyle = unit.side === 'player' ? '#e8b34b' : '#d2544a';
  ctx.fill();
  // Acted mark: a small done dot.
  if (unit.acted && unit.side === 'player') {
    ctx.beginPath();
    ctx.arc(cx + r - 2, cy - r + 2, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#c8c8c8';
    ctx.fill();
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + r - 5, cy - r + 2);
    ctx.lineTo(cx + r - 2, cy - r + 5);
    ctx.lineTo(cx + r + 2, cy - r - 1);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/**
 * Health bar and numbers, drawn in a second pass after ALL sprites, so
 * a tall sprite can never cover another unit's HP label.
 */
function drawUnitHp(ctx, unit) {
  const cx = BOARD_X + unit.x * TILE + TILE / 2;
  const cy = BOARD_Y + unit.y * TILE + TILE / 2;
  const r = TILE * 0.36;
  const bw = TILE * 0.72;
  const frac = unit.hp / unit.maxHp;
  ctx.fillStyle = '#10130c';
  ctx.fillRect(cx - bw / 2, cy - r - 13, bw, 7);
  ctx.fillStyle = frac > 0.5 ? '#7ec850' : frac > 0.25 ? '#e8b34b' : '#d2544a';
  ctx.fillRect(cx - bw / 2 + 1, cy - r - 12, (bw - 2) * frac, 5);
  ctx.fillStyle = '#f2ead8';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${unit.hp}/${unit.maxHp}`, cx, cy - r - 16);
}

function drawTerrain(ctx, x, y) {
  const px = BOARD_X + x * TILE;
  const py = BOARD_Y + y * TILE;
  const t = terrainAt(x, y);
  if (t === 'R') {
    ctx.fillStyle = '#2e5d7a';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = '#6fa8c8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 8, py + TILE * 0.3);
    ctx.quadraticCurveTo(px + TILE / 2, py + TILE * 0.2, px + TILE - 8, py + TILE * 0.3);
    ctx.moveTo(px + 8, py + TILE * 0.65);
    ctx.quadraticCurveTo(px + TILE / 2, py + TILE * 0.55, px + TILE - 8, py + TILE * 0.65);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = (x + y) % 2 === 0 ? '#46582f' : '#3e4f2a';
  ctx.fillRect(px, py, TILE, TILE);
  if (t === 'F') {
    ctx.fillStyle = '#2c4423';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = '#4d7a35';
    for (const [ox, oy, s] of [[0.3, 0.62, 13], [0.62, 0.55, 16], [0.45, 0.3, 12]]) {
      ctx.beginPath();
      ctx.moveTo(px + TILE * ox, py + TILE * oy - s);
      ctx.lineTo(px + TILE * ox - s * 0.6, py + TILE * oy + s * 0.5);
      ctx.lineTo(px + TILE * ox + s * 0.6, py + TILE * oy + s * 0.5);
      ctx.closePath();
      ctx.fill();
    }
  } else if (t === 'B') {
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = '#5a3f22';
    ctx.lineWidth = 2;
    for (let i = 1; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(px, py + (TILE / 4) * i);
      ctx.lineTo(px + TILE, py + (TILE / 4) * i);
      ctx.stroke();
    }
  } else if (t === 'X') {
    ctx.fillStyle = '#6a6a62';
    for (const [ox, oy, r] of [[0.3, 0.35, 9], [0.65, 0.6, 11], [0.55, 0.25, 7]]) {
      ctx.beginPath();
      ctx.arc(px + TILE * ox, py + TILE * oy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawTurnOrder(ctx, state) {
  const order = state.units.filter((u) => u.alive);
  let x = BOARD_X;
  const y = 62;
  const h = 32;
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#c9b98a';
  ctx.fillText('TURN ORDER', x, y - 6);
  x = BOARD_X + 92;
  const selected = state.selectedId;
  for (const u of order) {
    // Wide enough for a two-digit HP ("Mendicant 10") inside its chip.
    const w = 120;
    const isCurrent = state.phase === 'player' ? u.side === 'player' && !u.acted : u.side === 'enemy';
    ctx.beginPath();
    roundRect(ctx, x, y, w, h, 6);
    ctx.fillStyle = u.side === 'player' ? '#2c3a22' : '#3a2222';
    ctx.fill();
    ctx.lineWidth = selected === u.id ? 2.5 : 1;
    ctx.strokeStyle = selected === u.id ? '#ffd76a' : isCurrent ? u.color : '#555';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 14, y + h / 2, 6, 0, Math.PI * 2);
    ctx.fillStyle = u.color;
    ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`${u.name} ${u.hp}`, x + 26, y + h / 2 + 5);
    x += w + 6;
  }
}

function drawPanel(ctx, state, screen, ui) {
  ctx.fillStyle = '#1c2416';
  roundRect(ctx, PANEL_X, BOARD_Y, PANEL_W, 540, 8);
  ctx.fill();
  ctx.strokeStyle = '#3a4a2e';
  ctx.lineWidth = 1;
  ctx.stroke();
  let y = BOARD_Y + 28;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8d9a0';
  ctx.font = 'bold 17px system-ui, sans-serif';
  const sel = state.selectedId !== null
    ? state.units.find((u) => u.id === state.selectedId && u.alive) ?? null : null;
  const hov = state.hoverUnitId !== null
    ? state.units.find((u) => u.id === state.hoverUnitId && u.alive) ?? null : null;
  const focus = sel ?? hov;
  if (screen === SCREEN_WIN || screen === SCREEN_LOSE) {
    // Result card: the stale "click a warden" hint has no place here.
    const s = state.summary;
    const won = screen === SCREEN_WIN;
    ctx.fillStyle = won ? '#7ec850' : '#d2544a';
    ctx.fillText(won ? 'Victory — the Emberline holds.' : 'Defeat — the last ember gutters out.', PANEL_X + 16, y);
    y += 26;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#d8d2b8';
    ctx.fillText(won ? `Won in ${s.rounds} rounds · ${s.enemiesSlain} foes slain` : `Fell in round ${s.rounds} · ${s.enemiesSlain} foes slain`, PANEL_X + 16, y);
    y += 24;
    ctx.fillText(`${s.wardensLost} warden${s.wardensLost === 1 ? '' : 's'} lost · ${s.accuracy}% hits · ${s.wardensLeft} warden${s.wardensLeft === 1 ? '' : 's'} standing`, PANEL_X + 16, y);
    y += 24;
    ctx.fillStyle = '#a8b09a';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Press R to play again.', PANEL_X + 16, y);
    y += 30;
    ctx.strokeStyle = '#3a4a2e';
    ctx.beginPath();
    ctx.moveTo(PANEL_X + 16, y);
    ctx.lineTo(PANEL_X + PANEL_W - 16, y);
    ctx.stroke();
    y += 26;
  } else if (focus !== null) {
    ctx.fillText(`${focus.name} — ${focus.title}`, PANEL_X + 16, y);
    y += 26;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#d8d2b8';
    ctx.fillText(`HP ${focus.hp}/${focus.maxHp}    Move ${focus.move}    Range ${focus.range}    Damage ${focus.dmg}${focus.heal ? `    Heal ${focus.heal}` : ''}`, PANEL_X + 16, y);
    y += 24;
    ctx.fillStyle = '#a8b09a';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(focus.blurb, PANEL_X + 16, y);
    y += 30;
    ctx.strokeStyle = '#3a4a2e';
    ctx.beginPath();
    ctx.moveTo(PANEL_X + 16, y);
    ctx.lineTo(PANEL_X + PANEL_W - 16, y);
    ctx.stroke();
    y += 26;
  } else {
    ctx.fillText('Ashen Meadow — 12 × 9', PANEL_X + 16, y);
    y += 26;
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = '#d8d2b8';
    ctx.fillText('Click one of your wardens to command it.', PANEL_X + 16, y);
    y += 24;
    ctx.fillStyle = '#a8b09a';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Forest shelters (+1 defence). The river', PANEL_X + 16, y);
    y += 20;
    ctx.fillText('blocks movement — cross at the bridge.', PANEL_X + 16, y);
    y += 30;
    ctx.strokeStyle = '#3a4a2e';
    ctx.beginPath();
    ctx.moveTo(PANEL_X + 16, y);
    ctx.lineTo(PANEL_X + PANEL_W - 16, y);
    ctx.stroke();
    y += 26;
  }

  // Damage / heal preview.
  if (sel !== null && state.hover !== null && screen === SCREEN_PLAY) {
    const target = state.units.find((u) => u.alive && u.x === state.hover.x && u.y === state.hover.y) ?? null;
    if (target !== null && target.side !== sel.side) {
      const dist = Math.abs(sel.x - target.x) + Math.abs(sel.y - target.y);
      if (dist >= 1 && dist <= sel.range) {
        const prev = state.preview;
        if (prev) {
          ctx.fillStyle = '#e8d9a0';
          ctx.font = 'bold 16px system-ui, sans-serif';
          ctx.fillText(`⚔ ${sel.name} → ${target.name}`, PANEL_X + 16, y);
          y += 26;
          ctx.font = '15px system-ui, sans-serif';
          ctx.fillStyle = '#f2ead8';
          ctx.fillText(`Damage ${prev.min}–${prev.max}   Hit ${prev.chance}%${prev.forest ? '   (forest cover)' : ''}`, PANEL_X + 16, y);
          y += 24;
          ctx.fillStyle = '#a8b09a';
          ctx.font = '14px system-ui, sans-serif';
          ctx.fillText('Click the enemy to strike.', PANEL_X + 16, y);
          y += 30;
        }
      }
    } else if (target !== null && target.side === sel.side && sel.heal > 0 && target.hp < target.maxHp) {
      const dist = Math.abs(sel.x - target.x) + Math.abs(sel.y - target.y);
      if (dist === 1) {
        ctx.fillStyle = '#e8d9a0';
        ctx.font = 'bold 16px system-ui, sans-serif';
        ctx.fillText(`✚ ${sel.name} → ${target.name}`, PANEL_X + 16, y);
        y += 26;
        ctx.font = '15px system-ui, sans-serif';
        ctx.fillStyle = '#f2ead8';
        ctx.fillText(`Heal ${Math.min(sel.heal, target.maxHp - target.hp)} HP`, PANEL_X + 16, y);
        y += 24;
        ctx.fillStyle = '#a8b09a';
        ctx.font = '14px system-ui, sans-serif';
        ctx.fillText('Click the ally to mend them.', PANEL_X + 16, y);
        y += 30;
      }
    }
  }

  // Enemy intent and legend, in what used to be dead sidebar space.
  if (screen === SCREEN_PLAY && state.phase === 'player' && state.intents) {
    ctx.fillStyle = '#e8d9a0';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('Enemy intent — next phase', PANEL_X + 16, y);
    y += 22;
    ctx.font = '14px system-ui, sans-serif';
    const intentCols = [PANEL_X + 16, PANEL_X + 172, PANEL_X + 328];
    state.intents.forEach((entry, i) => {
      const cx = intentCols[i % 3];
      const cy = y + Math.floor(i / 3) * 19;
      ctx.beginPath();
      ctx.arc(cx + 5, cy - 4, 5, 0, Math.PI * 2);
      ctx.fillStyle = entry.enemy.color;
      ctx.fill();
      ctx.fillStyle = '#d8d2b8';
      ctx.fillText(`${entry.enemy.name} → ${entry.target ? entry.target.name : 'advancing'}`, cx + 16, cy);
    });
    y += 2 * 19 + 8;
    ctx.fillStyle = '#e8d9a0';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('Legend', PANEL_X + 16, y);
    y += 22;
    ctx.font = '13px system-ui, sans-serif';
    // One entry per kind — the roster has two Husks and two Spitters.
    const seenKinds = new Set();
    let lx = PANEL_X + 16;
    for (const u of state.units.filter((u) => u.side === 'player')) {
      if (seenKinds.has(u.kind)) continue;
      seenKinds.add(u.kind);
      ctx.beginPath();
      ctx.arc(lx + 5, y - 4, 5, 0, Math.PI * 2);
      ctx.fillStyle = u.color;
      ctx.fill();
      ctx.fillStyle = '#d8d2b8';
      ctx.fillText(u.name, lx + 14, y);
      lx += ctx.measureText(u.name).width + 36;
    }
    y += 19;
    lx = PANEL_X + 16;
    for (const u of state.units.filter((u) => u.side === 'enemy')) {
      if (seenKinds.has(u.kind)) continue;
      seenKinds.add(u.kind);
      ctx.beginPath();
      ctx.arc(lx + 5, y - 4, 5, 0, Math.PI * 2);
      ctx.fillStyle = u.color;
      ctx.fill();
      ctx.fillStyle = '#d8d2b8';
      ctx.fillText(u.name, lx + 14, y);
      lx += ctx.measureText(u.name).width + 36;
    }
    y += 19;
    ctx.fillStyle = '#a8b09a';
    ctx.fillText('Forest +1 defence, −10% to be hit · Bridge: the only crossing · T: threat', PANEL_X + 16, y);
    y += 19;
  }

  // Objective + end turn.
  ctx.fillStyle = '#e8d9a0';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('Objective: defeat all 5 ash-spawn.', PANEL_X + 16, 512);
  ctx.fillStyle = '#a8b09a';
  ctx.font = '14px system-ui, sans-serif';
  const slain = state.enemiesSlain;
  ctx.fillText(`Foes slain: ${slain}/5    Wardens lost: ${state.wardensLost}`, PANEL_X + 16, 536);
  const canEnd = screen === SCREEN_PLAY && state.phase === 'player';
  ctx.beginPath();
  roundRect(ctx, END_TURN_BUTTON.x, END_TURN_BUTTON.y, END_TURN_BUTTON.w, END_TURN_BUTTON.h, 8);
  ctx.fillStyle = canEnd ? '#e8b34b' : '#4a4a42';
  ctx.fill();
  ctx.fillStyle = canEnd ? '#241d08' : '#9a9a8a';
  ctx.font = 'bold 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('End Turn  (Space)', END_TURN_BUTTON.x + END_TURN_BUTTON.w / 2, END_TURN_BUTTON.y + 28);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#a8b09a';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText('M mute · R restart · Esc deselect', END_TURN_BUTTON.x + END_TURN_BUTTON.w + 16, END_TURN_BUTTON.y + 28);
  if (ui.muted) {
    ctx.fillStyle = '#d2544a';
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillText('Sound off', PANEL_X + 16, 612);
  }
}

function drawLog(ctx, state) {
  ctx.fillStyle = '#141a10';
  ctx.fillRect(0, LOG_Y, CANVAS_W, CANVAS_H - LOG_Y);
  ctx.strokeStyle = '#2c3a22';
  ctx.beginPath();
  ctx.moveTo(0, LOG_Y);
  ctx.lineTo(CANVAS_W, LOG_Y);
  ctx.stroke();
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'left';
  const lines = state.log.slice(-3);
  lines.forEach((line, i) => {
    ctx.fillStyle = i === lines.length - 1 ? '#f2ead8' : '#8a937a';
    ctx.fillText(line, BOARD_X, LOG_Y + 22 + i * 20);
  });
}

/**
 * A slim strip over the top rows of the board — no full-screen dim, so the
 * deployment and the board read behind it. Used for the title and end
 * screens; the pause screen keeps the dimmed modal.
 */
function drawSlimBanner(ctx, title, lines, accent) {
  const w = COLS * TILE - 20;
  const x = BOARD_X + 10;
  const y = 116;
  const h = 112;
  ctx.beginPath();
  roundRect(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(16, 20, 12, 0.85)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText(title, BOARD_X + (COLS * TILE) / 2, y + 46);
  ctx.fillStyle = '#f2ead8';
  ctx.font = '15px system-ui, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillText(line, BOARD_X + (COLS * TILE) / 2, y + 74 + i * 22);
  });
  ctx.textAlign = 'left';
}

function drawOverlayPanel(ctx, title, lines, accent) {
  ctx.fillStyle = 'rgba(10, 14, 8, 0.72)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const w = 640;
  const h = 150 + lines.length * 30;
  const x = (CANVAS_W - w) / 2;
  const y = (CANVAS_H - h) / 2 - 20;
  ctx.beginPath();
  roundRect(ctx, x, y, w, h, 12);
  ctx.fillStyle = '#1c2416';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = accent;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText(title, CANVAS_W / 2, y + 72);
  ctx.fillStyle = '#f2ead8';
  ctx.font = '18px system-ui, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillText(line, CANVAS_W / 2, y + 116 + i * 30);
  });
  ctx.textAlign = 'left';
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function drawBoard(state, screen, now) {
    // Terrain.
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) drawTerrain(ctx, x, y);
    }
    // Grid lines.
    ctx.strokeStyle = 'rgba(20, 26, 16, 0.45)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= COLS; x += 1) {
      ctx.beginPath();
      ctx.moveTo(BOARD_X + x * TILE, BOARD_Y);
      ctx.lineTo(BOARD_X + x * TILE, BOARD_Y + ROWS * TILE);
      ctx.stroke();
    }
    for (let y = 0; y <= ROWS; y += 1) {
      ctx.beginPath();
      ctx.moveTo(BOARD_X, BOARD_Y + y * TILE);
      ctx.lineTo(BOARD_X + COLS * TILE, BOARD_Y + y * TILE);
      ctx.stroke();
    }
    // Threat ranges (T): every tile a living enemy could walk to.
    if (state.threatTiles) {
      for (const tile of state.threatTiles) {
        ctx.fillStyle = 'rgba(210, 84, 74, 0.13)';
        ctx.fillRect(BOARD_X + tile.x * TILE + 1, BOARD_Y + tile.y * TILE + 1, TILE - 2, TILE - 2);
      }
    }
    // Overlays for the selected warden: attack range in red, move range
    // in warm amber with a border — blue stays the river's colour alone.
    const sel = state.selectedId !== null
      ? state.units.find((u) => u.id === state.selectedId && u.alive) ?? null : null;
    if (sel !== null && screen === SCREEN_PLAY && state.phase === 'player' && !sel.acted) {
      const range = state.moveRange;
      if (range) {
        // Attack range from where the warden stands (tiles it could strike
        // without moving), tinted red — only where the amber wash does not
        // already cover, so the two never muddy each other.
        for (let dy = -sel.range; dy <= sel.range; dy += 1) {
          for (let dx = -sel.range; dx <= sel.range; dx += 1) {
            const dist = Math.abs(dx) + Math.abs(dy);
            if (dist < 1 || dist > sel.range) continue;
            const tx = sel.x + dx;
            const ty = sel.y + dy;
            if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) continue;
            if (range.has(`${tx},${ty}`)) continue;
            const occ = state.units.find((u) => u.alive && u.x === tx && u.y === ty);
            if (terrainAt(tx, ty) === 'R' || terrainAt(tx, ty) === 'X') continue;
            if (occ !== null && occ.side === sel.side) continue;
            ctx.fillStyle = 'rgba(210, 84, 74, 0.20)';
            ctx.fillRect(BOARD_X + tx * TILE + 1, BOARD_Y + ty * TILE + 1, TILE - 2, TILE - 2);
          }
        }
        for (const tile of range.values()) {
          ctx.fillStyle = 'rgba(232, 179, 75, 0.25)';
          ctx.fillRect(BOARD_X + tile.x * TILE + 1, BOARD_Y + tile.y * TILE + 1, TILE - 2, TILE - 2);
          ctx.strokeStyle = 'rgba(232, 179, 75, 0.65)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(BOARD_X + tile.x * TILE + 1.5, BOARD_Y + tile.y * TILE + 1.5, TILE - 3, TILE - 3);
        }
      }
      for (const foe of state.targets) {
        const cx = BOARD_X + foe.x * TILE + TILE / 2;
        const cy = BOARD_Y + foe.y * TILE + TILE / 2;
        const pulse = 2 + Math.sin(now * 5) * 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, TILE * 0.44 + pulse, 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#ff6a5a';
        ctx.stroke();
      }
    }
    // Hover tile.
    if (state.hover !== null && screen === SCREEN_PLAY) {
      ctx.strokeStyle = 'rgba(242, 234, 216, 0.9)';
      ctx.lineWidth = 2;
      ctx.strokeRect(BOARD_X + state.hover.x * TILE + 1.5, BOARD_Y + state.hover.y * TILE + 1.5, TILE - 3, TILE - 3);
    }
    // Units: all sprites first, then all HP bars and labels, so no sprite
    // ever covers another unit's numbers.
    for (const u of state.units) {
      if (u.alive) drawUnit(ctx, u, sel !== null && u.id === sel.id, now);
    }
    for (const u of state.units) {
      if (u.alive) drawUnitHp(ctx, u);
    }
    // On-canvas damage tag by the hovered enemy, next to the sprite.
    if (sel !== null && state.hover !== null && screen === SCREEN_PLAY && state.preview) {
      const target = state.units.find(
        (u) => u.alive && u.x === state.hover.x && u.y === state.hover.y && u.side !== sel.side,
      ) ?? null;
      if (target !== null) {
        const cx = BOARD_X + target.x * TILE + TILE / 2;
        const cy = BOARD_Y + target.y * TILE + TILE / 2;
        const r = TILE * 0.36;
        const label = `${state.preview.min}–${state.preview.max} · ${state.preview.chance}%`;
        ctx.font = 'bold 12px system-ui, sans-serif';
        const tw = ctx.measureText(label).width;
        const px = cx - tw / 2 - 8;
        const py = cy - r - 46;
        ctx.beginPath();
        roundRect(ctx, px, py, tw + 16, 20, 6);
        ctx.fillStyle = 'rgba(10, 14, 8, 0.88)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#e8b34b';
        ctx.stroke();
        ctx.fillStyle = '#ffd76a';
        ctx.textAlign = 'center';
        ctx.fillText(label, cx, py + 14);
        ctx.textAlign = 'left';
      }
    }
    // Board frame.
    ctx.strokeStyle = '#2c3a22';
    ctx.lineWidth = 2;
    ctx.strokeRect(BOARD_X - 1, BOARD_Y - 1, COLS * TILE + 2, ROWS * TILE + 2);
  }

  function draw(state, screen, ui, now) {
    ctx.fillStyle = '#141a10';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    // Header.
    ctx.textAlign = 'left';
    ctx.fillStyle = '#e8d9a0';
    ctx.font = 'bold 26px Georgia, serif';
    ctx.fillText('EMBERLINE TACTICS', BOARD_X, 36);
    ctx.fillStyle = '#a8b09a';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText('Three wardens hold the Ashen Meadow against the ash-spawn.', BOARD_X + 330, 34);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f2ead8';
    ctx.font = 'bold 16px system-ui, sans-serif';
    const phaseLabel = state.phase === 'player' ? 'Your turn'
      : state.phase === 'enemy' ? 'Enemy turn'
        : state.phase === 'won' ? 'Victory' : 'Defeat';
    ctx.fillText(`Round ${state.round}  ·  ${phaseLabel}`, CANVAS_W - BOARD_X, 34);
    ctx.textAlign = 'left';
    drawTurnOrder(ctx, state);
    drawBoard(state, screen, now);
    drawPanel(ctx, state, screen, ui);
    drawLog(ctx, state);

    if (ui.bannerText) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 30px Georgia, serif';
      ctx.fillStyle = 'rgba(10, 14, 8, 0.75)';
      const w = ctx.measureText(ui.bannerText).width + 48;
      roundRect(ctx, (CANVAS_W - w) / 2, 300, w, 56, 10);
      ctx.fill();
      ctx.fillStyle = '#ffd76a';
      ctx.fillText(ui.bannerText, CANVAS_W / 2, 338);
      ctx.textAlign = 'left';
    }

    if (screen === SCREEN_TITLE) {
      drawSlimBanner(ctx, 'EMBERLINE TACTICS', [
        'A turn-based tactics battle on the Ashen Meadow.',
        'Click or press Space to begin.',
      ], '#e8b34b');
    } else if (screen === SCREEN_PAUSED) {
      drawOverlayPanel(ctx, 'PAUSED', ['Press P or click to resume.'], '#c9b98a');
    } else if (screen === SCREEN_WIN) {
      const s = state.summary;
      drawSlimBanner(ctx, 'VICTORY', [
        `Won in ${s.rounds} rounds · ${s.enemiesSlain} foes slain · ${s.wardensLost} warden${s.wardensLost === 1 ? '' : 's'} lost · ${s.accuracy}% hits`,
        'Press R to play again.',
      ], '#7ec850');
    } else if (screen === SCREEN_LOSE) {
      const s = state.summary;
      drawSlimBanner(ctx, 'DEFEAT', [
        `${s.enemiesSlain} foes slain before the fall · ${s.rounds} rounds`,
        'Press R to try again.',
      ], '#d2544a');
    }
  }

  return { draw };
}

/** What a canvas point hits: a board tile, the End Turn button, or nothing. */
export function hitTest(state, px, py) {
  if (px >= END_TURN_BUTTON.x && px <= END_TURN_BUTTON.x + END_TURN_BUTTON.w
    && py >= END_TURN_BUTTON.y && py <= END_TURN_BUTTON.y + END_TURN_BUTTON.h) {
    return { type: 'endturn' };
  }
  if (px >= BOARD_X && px < BOARD_X + COLS * TILE && py >= BOARD_Y && py < BOARD_Y + ROWS * TILE) {
    return {
      type: 'tile',
      x: Math.floor((px - BOARD_X) / TILE),
      y: Math.floor((py - BOARD_Y) / TILE),
    };
  }
  return null;
}
