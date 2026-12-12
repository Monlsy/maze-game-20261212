// Everything the player sees: the stone maze, the lantern light and the dark around
// it, the HUD, the side panel, and the title, level, victory, death, pause and help
// screens. All art is drawn procedurally on the canvas; there are no image files.
import {
  FONT,
  GAME_NAME,
  HUD,
  MAZE_AREA,
  PALETTE,
  SIDE_PANEL,
  VIEW,
} from './config.js';
import { LEVELS, LEVEL_COUNT } from './levels.js';
import { cellHash } from './random.js';
import { cellIndex, DIRS, WALL_E, WALL_N, WALL_S, WALL_W } from './maze.js';
import { drawMinimap } from './minimap.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_LEVEL = 'level';
export const SCREEN_VICTORY = 'victory';
export const SCREEN_DEAD = 'dead';
export const SCREEN_PAUSED = 'paused';

/** The side-panel buttons, in logical pixels; main.js hit-tests clicks against these. */
export function buttonRects() {
  const x = SIDE_PANEL.x + 16;
  const width = SIDE_PANEL.width - 32;
  const top = SIDE_PANEL.y + 488;
  return [
    { id: 'new', label: 'New maze  (N)', x, y: top, width, height: 42 },
    { id: 'restart', label: 'Restart level  (R)', x, y: top + 52, width, height: 42 },
    { id: 'sound', label: 'Sound: on  (M)', x, y: top + 104, width, height: 42 },
    { id: 'help', label: 'Help  (H)', x, y: top + 156, width, height: 42 },
  ];
}

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.arcTo(x + width, y, x + width, y + radius, radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
  ctx.lineTo(x + radius, y + height);
  ctx.arcTo(x, y + height, x, y + height - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function drawHeart(ctx, x, y, size, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 16, size / 16);
  ctx.beginPath();
  ctx.moveTo(8, 14);
  ctx.bezierCurveTo(0, 8, -2, 2, 3, 1);
  ctx.bezierCurveTo(6, 0, 8, 2, 8, 4);
  ctx.bezierCurveTo(8, 2, 10, 0, 13, 1);
  ctx.bezierCurveTo(18, 2, 16, 8, 8, 14);
  ctx.closePath();
  ctx.fillStyle = filled ? PALETTE.heart : '#2c3157';
  ctx.fill();
  ctx.restore();
}

function drawKeyIcon(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = PALETTE.key;
  ctx.fillStyle = PALETTE.key;
  ctx.lineWidth = Math.max(2, size * 0.14);
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size * 0.2, 0);
  ctx.lineTo(size * 0.9, 0);
  ctx.moveTo(size * 0.62, 0);
  ctx.lineTo(size * 0.62, size * 0.3);
  ctx.moveTo(size * 0.85, 0);
  ctx.lineTo(size * 0.85, size * 0.3);
  ctx.stroke();
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  dark.width = VIEW.width;
  dark.height = VIEW.height;
  const darkCtx = dark.getContext('2d');

  function fitCanvas() {
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    canvas.width = Math.round(VIEW.width * scale);
    canvas.height = Math.round(VIEW.height * scale);
    canvas.style.width = `${canvas.width}px`;
    canvas.style.height = `${canvas.height}px`;
  }

  function drawFloor(state) {
    const cs = state.cellSize;
    for (let y = 0; y < state.rows; y += 1) {
      for (let x = 0; x < state.cols; x += 1) {
        const px = state.originX + x * cs;
        const py = state.originY + y * cs;
        const shade = cellHash(x, y, 7);
        ctx.fillStyle = shade > 0.5 ? PALETTE.floorA : PALETTE.floorB;
        ctx.fillRect(px, py, cs, cs);
        // A worn stone dot and a faint grout line, so the floor reads as flagstones.
        ctx.fillStyle = PALETTE.floorDot;
        ctx.fillRect(px + cs * 0.5 - 1, py + cs * 0.5 - 1, 2, 2);
        ctx.fillStyle = 'rgba(10, 13, 31, 0.5)';
        ctx.fillRect(px, py + cs - 1, cs, 1);
        ctx.fillRect(px + cs - 1, py, 1, cs);
      }
    }
  }

  function drawWalls(state) {
    const cs = state.cellSize;
    const t = Math.max(4, Math.round(cs * 0.24));
    for (let y = 0; y < state.rows; y += 1) {
      for (let x = 0; x < state.cols; x += 1) {
        const walls = state.walls[cellIndex(x, y, state.cols)];
        const px = state.originX + x * cs;
        const py = state.originY + y * cs;
        const segments = [];
        if (walls & WALL_N) segments.push([px - t / 2, py - t / 2, cs + t, t, true]);
        if (walls & WALL_S) segments.push([px - t / 2, py + cs - t / 2, cs + t, t, false]);
        if (walls & WALL_W) segments.push([px - t / 2, py - t / 2, t, cs + t, true]);
        if (walls & WALL_E) segments.push([px + cs - t / 2, py - t / 2, t, cs + t, false]);
        for (const [sx, sy, sw, sh, lit] of segments) {
          ctx.fillStyle = PALETTE.wallFace;
          ctx.fillRect(sx, sy, sw, sh);
          ctx.fillStyle = lit ? PALETTE.wallTop : PALETTE.wallDark;
          if (sh <= t) ctx.fillRect(sx, sy, sw, Math.max(1.5, t * 0.28));
          else ctx.fillRect(sx, sy, Math.max(1.5, t * 0.28), sh);
          ctx.fillStyle = PALETTE.wallEdge;
          if (sh <= t) ctx.fillRect(sx, sy + sh - 1.5, sw, 1.5);
          else ctx.fillRect(sx + sw - 1.5, sy, 1.5, sh);
        }
      }
    }
  }

  function drawDoor(state, door) {
    const cs = state.cellSize;
    const t = Math.max(4, Math.round(cs * 0.24));
    const px = state.originX + door.x * cs;
    const py = state.originY + door.y * cs;
    ctx.save();
    ctx.fillStyle = PALETTE.doorWood;
    ctx.strokeStyle = PALETTE.doorDark;
    ctx.lineWidth = 1.5;
    if (door.dir === 0) {
      ctx.fillRect(px - t / 2, py - t / 2, cs + t, t + 4);
      ctx.strokeRect(px - t / 2, py - t / 2, cs + t, t + 4);
    } else if (door.dir === 2) {
      ctx.fillRect(px - t / 2, py + cs - t / 2 - 4, cs + t, t + 4);
      ctx.strokeRect(px - t / 2, py + cs - t / 2 - 4, cs + t, t + 4);
    } else if (door.dir === 3) {
      ctx.fillRect(px - t / 2, py - t / 2, t + 4, cs + t);
      ctx.strokeRect(px - t / 2, py - t / 2, t + 4, cs + t);
    } else {
      ctx.fillRect(px + cs - t / 2 - 4, py - t / 2, t + 4, cs + t);
      ctx.strokeRect(px + cs - t / 2 - 4, py - t / 2, t + 4, cs + t);
    }
    // The brass lock in the middle of the door.
    const cx = px + cs / 2;
    const cy = py + cs / 2;
    ctx.fillStyle = PALETTE.key;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, cs * 0.13), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a2a10';
    ctx.fillRect(cx - 1, cy, 2, Math.max(3, cs * 0.12));
    ctx.restore();
  }

  function drawSpikes(state, x, y) {
    const cs = state.cellSize;
    const px = state.originX + x * cs;
    const py = state.originY + y * cs;
    ctx.fillStyle = PALETTE.spike;
    for (let i = 0; i < 3; i += 1) {
      const bx = px + cs * (0.2 + i * 0.3);
      ctx.beginPath();
      ctx.moveTo(bx - cs * 0.11, py + cs * 0.78);
      ctx.lineTo(bx, py + cs * 0.3);
      ctx.lineTo(bx + cs * 0.11, py + cs * 0.78);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(141, 148, 184, 0.35)';
    ctx.fillRect(px + cs * 0.12, py + cs * 0.78, cs * 0.76, cs * 0.08);
  }

  function drawEmber(state, x, y, time) {
    const cs = state.cellSize;
    const cx = state.originX + (x + 0.5) * cs;
    const cy = state.originY + (y + 0.5) * cs;
    const flicker = 1 + Math.sin(time * 5 + x * 1.7 + y * 2.3) * 0.15;
    const r = cs * 0.16 * flicker;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 3);
    glow.addColorStop(0, 'rgba(255, 154, 61, 0.55)');
    glow.addColorStop(1, 'rgba(255, 154, 61, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - r * 3, cy - r * 3, r * 6, r * 6);
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath();
    ctx.arc(cx - r * 0.25, cy - r * 0.25, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawKeyPickup(state, x, y, time) {
    const cs = state.cellSize;
    const cx = state.originX + (x + 0.5) * cs;
    const bob = Math.sin(time * 3 + x) * cs * 0.06;
    const cy = state.originY + (y + 0.5) * cs + bob;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cs * 0.55);
    glow.addColorStop(0, 'rgba(255, 217, 77, 0.5)');
    glow.addColorStop(1, 'rgba(255, 217, 77, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - cs * 0.55, cy - cs * 0.55, cs * 1.1, cs * 1.1);
    drawKeyIcon(ctx, cx - cs * 0.2, cy, cs * 0.42);
  }

  function drawTorchPickup(state, x, y, time) {
    const cs = state.cellSize;
    const cx = state.originX + (x + 0.5) * cs;
    const cy = state.originY + (y + 0.62) * cs;
    const flicker = 1 + Math.sin(time * 9 + x * 3) * 0.18;
    ctx.fillStyle = '#5a3a1a';
    ctx.fillRect(cx - cs * 0.04, cy - cs * 0.12, cs * 0.08, cs * 0.3);
    ctx.fillStyle = PALETTE.lantern;
    ctx.beginPath();
    ctx.moveTo(cx, cy - cs * 0.42 * flicker);
    ctx.quadraticCurveTo(cx + cs * 0.16, cy - cs * 0.12, cx, cy - cs * 0.02);
    ctx.quadraticCurveTo(cx - cs * 0.16, cy - cs * 0.12, cx, cy - cs * 0.42 * flicker);
    ctx.fill();
    ctx.fillStyle = PALETTE.lanternCore;
    ctx.beginPath();
    ctx.arc(cx, cy - cs * 0.14, cs * 0.07 * flicker, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawExit(state, time) {
    const cs = state.cellSize;
    const cx = state.originX + (state.exit.x + 0.5) * cs;
    const cy = state.originY + (state.exit.y + 0.5) * cs;
    const pulse = 1 + Math.sin(time * 2.4) * 0.12;
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, cs * 1.1 * pulse);
    glow.addColorStop(0, 'rgba(46, 230, 200, 0.6)');
    glow.addColorStop(1, 'rgba(46, 230, 200, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - cs * 1.1, cy - cs * 1.1, cs * 2.2, cs * 2.2);
    // The portal: a teal ring with a bright core.
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = Math.max(2.5, cs * 0.09);
    ctx.beginPath();
    ctx.ellipse(cx, cy, cs * 0.34 * pulse, cs * 0.42 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(46, 230, 200, 0.5)';
    ctx.lineWidth = Math.max(1.5, cs * 0.05);
    ctx.beginPath();
    ctx.ellipse(cx, cy, cs * 0.24 * pulse, cs * 0.32 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#d8fff6';
    ctx.beginPath();
    ctx.ellipse(cx, cy, cs * 0.1, cs * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPlayer(state, time) {
    const player = state.player;
    const cs = state.cellSize;
    const blink = state.invulnerable > 0 && Math.floor(time * 12) % 2 === 0;
    ctx.save();
    if (blink) ctx.globalAlpha = 0.35;
    const cx = player.px;
    const cy = player.py;
    const r = cs * 0.32;
    // A soft pool of lantern light under the wanderer's feet.
    const pool = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.2);
    pool.addColorStop(0, 'rgba(255, 184, 77, 0.35)');
    pool.addColorStop(1, 'rgba(255, 184, 77, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(cx - r * 2.2, cy - r * 2.2, r * 4.4, r * 4.4);
    // The hooded cloak.
    ctx.fillStyle = '#5a4a8a';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.05);
    ctx.quadraticCurveTo(cx + r * 0.95, cy - r * 0.5, cx + r * 0.72, cy + r * 0.85);
    ctx.quadraticCurveTo(cx, cy + r * 1.05, cx - r * 0.72, cy + r * 0.85);
    ctx.quadraticCurveTo(cx - r * 0.95, cy - r * 0.5, cx, cy - r * 1.05);
    ctx.fill();
    // The face, shadowed under the hood.
    ctx.fillStyle = '#f2c9a0';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.42, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c2350';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.5, r * 0.36, Math.PI, 0);
    ctx.fill();
    // The swinging lantern, held out to the side.
    const swing = Math.sin(time * 6) * 0.18 + (player.moving ? Math.sin(time * 14) * 0.08 : 0);
    const lx = cx + r * 0.95;
    const ly = cy + r * 0.15 + Math.sin(time * 6) * 1.5;
    ctx.strokeStyle = '#8a6a3a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.55, cy + r * 0.1);
    ctx.lineTo(lx, ly - r * 0.3);
    ctx.stroke();
    const lampGlow = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 0.9);
    lampGlow.addColorStop(0, 'rgba(255, 233, 168, 0.9)');
    lampGlow.addColorStop(0.4, 'rgba(255, 184, 77, 0.45)');
    lampGlow.addColorStop(1, 'rgba(255, 184, 77, 0)');
    ctx.fillStyle = lampGlow;
    ctx.fillRect(lx - r, ly - r, r * 2, r * 2);
    ctx.fillStyle = PALETTE.lanternCore;
    ctx.beginPath();
    ctx.arc(lx, ly, r * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(lx - r * 0.22, ly - r * 0.34, r * 0.44, r * 0.12);
    void swing;
    ctx.restore();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /** The dark: everything but a soft circle around the lantern stays in shadow. */
  function drawDarkness(state, lightRadius, time) {
    const player = state.player;
    darkCtx.clearRect(0, 0, VIEW.width, VIEW.height);
    darkCtx.globalCompositeOperation = 'source-over';
    darkCtx.fillStyle = PALETTE.shadow;
    darkCtx.fillRect(0, 0, VIEW.width, VIEW.height);
    darkCtx.globalCompositeOperation = 'destination-out';
    const flicker = 1 + Math.sin(time * 7.3) * 0.02 + Math.sin(time * 13.7) * 0.015;
    const radius = lightRadius * flicker;
    const hole = darkCtx.createRadialGradient(player.px, player.py, radius * 0.25, player.px, player.py, radius);
    hole.addColorStop(0, 'rgba(0, 0, 0, 1)');
    hole.addColorStop(0.75, 'rgba(0, 0, 0, 0.95)');
    hole.addColorStop(1, 'rgba(0, 0, 0, 0)');
    darkCtx.fillStyle = hole;
    darkCtx.fillRect(player.px - radius, player.py - radius, radius * 2, radius * 2);
    ctx.drawImage(dark, 0, 0);
    // The exit's light pillar shines through the dark, so the goal is always findable.
    const ex = state.originX + (state.exit.x + 0.5) * state.cellSize;
    const ey = state.originY + (state.exit.y + 0.5) * state.cellSize;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const beam = ctx.createLinearGradient(ex, ey - 260, ex, ey);
    beam.addColorStop(0, 'rgba(46, 230, 200, 0)');
    beam.addColorStop(1, 'rgba(46, 230, 200, 0.22)');
    ctx.fillStyle = beam;
    const beamWidth = Math.max(10, state.cellSize * 0.5);
    ctx.fillRect(ex - beamWidth / 2, ey - 260, beamWidth, 260);
    ctx.restore();
  }

  function drawHud(state, screen, muted) {
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(0, 0, VIEW.width, HUD.height);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, HUD.height - 2, VIEW.width, 2);
    ctx.fillStyle = PALETTE.text;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText(`LEVEL ${state.levelIndex + 1}/${LEVEL_COUNT} · ${state.level.name}`, 24, HUD.height / 2 - 2);
    ctx.font = `600 20px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    const items = [
      `TIME ${formatTime(state.elapsed)}`,
      `STEPS ${state.steps}`,
      `SCORE ${state.score}`,
    ];
    let x = 430;
    for (const item of items) {
      ctx.fillText(item, x, HUD.height / 2);
      x += ctx.measureText(item).width + 36;
    }
    // Keys, embers and hearts on the right of the bar.
    ctx.textAlign = 'right';
    drawKeyIcon(ctx, VIEW.width - 330, HUD.height / 2, 22);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText(`× ${state.keysHeld}`, VIEW.width - 305, HUD.height / 2);
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.arc(VIEW.width - 272, HUD.height / 2, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`× ${state.embersCollected}`, VIEW.width - 248, HUD.height / 2);
    for (let i = 0; i < 3; i += 1) {
      drawHeart(ctx, VIEW.width - 200 + i * 30, HUD.height / 2 - 9, 18, i < state.hearts);
    }
    ctx.fillStyle = muted ? PALETTE.muted : PALETTE.text;
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText(muted ? 'SOUND OFF' : 'SOUND ON', VIEW.width - 24, HUD.height / 2);
    void screen;
  }

  function drawSidePanel(state, bestMs, muted) {
    const panel = SIDE_PANEL;
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, panel.x, panel.y, panel.width, panel.height, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = `700 18px ${FONT}`;
    ctx.fillText('MAP — FILLS AS YOU GO', panel.x + 16, panel.y + 30);
    drawMinimap(ctx, state, { x: panel.x + 16, y: panel.y + 44, width: panel.width - 32, height: 280 });
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 16px ${FONT}`;
    const lines = [
      `Embers left: ${state.embers.size}`,
      `Keys in maze: ${state.keys.size}`,
      `Torches lit: ${state.torchTime > 0 ? `${Math.ceil(state.torchTime)}s` : '—'}`,
      `Best run: ${bestMs > 0 ? formatTime(bestMs / 1000) : '—'}`,
    ];
    lines.forEach((line, i) => ctx.fillText(line, panel.x + 16, panel.y + 352 + i * 24));
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 14px ${FONT}`;
    ctx.fillText('WASD / arrows to move · click a cell', panel.x + 16, panel.y + 448);
    ctx.fillText('to walk there · P pauses', panel.x + 16, panel.y + 470);
    const buttons = buttonRects();
    for (const button of buttons) {
      const label = button.id === 'sound' ? (muted ? 'Sound: off  (M)' : 'Sound: on  (M)') : button.label;
      ctx.fillStyle = '#232a52';
      roundRect(ctx, button.x, button.y, button.width, button.height, 8);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `600 17px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, button.x + button.width / 2, button.y + button.height / 2 + 1);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
    }
  }

  function dimOverlay(alpha) {
    ctx.fillStyle = `rgba(6, 8, 20, ${alpha})`;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function centredPanel(width, height) {
    const x = (VIEW.width - width) / 2;
    const y = (VIEW.height - height) / 2;
    ctx.fillStyle = 'rgba(16, 20, 42, 0.96)';
    roundRect(ctx, x, y, width, height, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    return { x, y, width, height };
  }

  function drawTitle(state, bestMs) {
    dimOverlay(0.62);
    const panel = centredPanel(640, 460);
    const cx = panel.x + panel.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.lantern;
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText('A MAZE IN THE DARK · CARRY THE LIGHT', cx, panel.y + 52);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 64px ${FONT}`;
    ctx.fillText(GAME_NAME, cx, panel.y + 128);
    ctx.fillStyle = PALETTE.teal;
    ctx.font = `600 20px ${FONT}`;
    ctx.fillText('Find the glowing portal. Mind the spikes.', cx, panel.y + 168);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 18px ${FONT}`;
    const lines = [
      'WASD or arrow keys — step cell by cell',
      'Click a cell — walk the shortest way there',
      'Keys open locked doors · embers score · torches widen your light',
      'Spikes cost a heart and +5 seconds · 3 hearts per level',
      'Clear all 5 levels to win — your best run is saved',
    ];
    lines.forEach((line, i) => ctx.fillText(line, cx, panel.y + 212 + i * 30));
    if (bestMs > 0) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `700 18px ${FONT}`;
      ctx.fillText(`Best run: ${formatTime(bestMs / 1000)}`, cx, panel.y + 378);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('Press SPACE or click to begin', cx, panel.y + 420);
    ctx.textAlign = 'left';
  }

  function drawLevelComplete(state) {
    dimOverlay(0.55);
    const panel = centredPanel(560, 320);
    const cx = panel.x + panel.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.teal;
    ctx.font = `800 40px ${FONT}`;
    ctx.fillText(`Level ${state.levelIndex + 1} clear!`, cx, panel.y + 82);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 20px ${FONT}`;
    ctx.fillText(`Time this level: ${formatTime(state.levelElapsed)}`, cx, panel.y + 132);
    ctx.fillText(`Steps: ${state.steps}   ·   Embers: ${state.embersCollected}   ·   Score: ${state.score}`, cx, panel.y + 168);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 18px ${FONT}`;
    ctx.fillText(state.levelIndex + 1 < LEVEL_COUNT ? `Next: ${LEVELS[state.levelIndex + 1].name}` : '', cx, panel.y + 208);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('Press SPACE for the next level', cx, panel.y + 268);
    ctx.textAlign = 'left';
  }

  function drawVictory(state, bestMs, isNewBest) {
    dimOverlay(0.6);
    const panel = centredPanel(620, 420);
    const cx = panel.x + panel.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 46px ${FONT}`;
    ctx.fillText('The maze is lit!', cx, panel.y + 86);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 21px ${FONT}`;
    ctx.fillText(`Total time: ${formatTime(state.elapsed)}`, cx, panel.y + 140);
    ctx.fillText(`Total steps: ${state.steps}   ·   Embers: ${state.embersCollected}`, cx, panel.y + 176);
    ctx.fillText(`Final score: ${state.score}`, cx, panel.y + 212);
    if (isNewBest) {
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `700 20px ${FONT}`;
      ctx.fillText('★ New best run! ★', cx, panel.y + 256);
    } else if (bestMs > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `400 18px ${FONT}`;
      ctx.fillText(`Best run: ${formatTime(bestMs / 1000)}`, cx, panel.y + 256);
    }
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 22px ${FONT}`;
    ctx.fillText('Press SPACE to play again', cx, panel.y + 330);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 16px ${FONT}`;
    ctx.fillText('Every maze is new — try a faster run.', cx, panel.y + 366);
    ctx.textAlign = 'left';
  }

  function drawDead(state) {
    dimOverlay(0.6);
    const panel = centredPanel(520, 280);
    const cx = panel.x + panel.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.heart;
    ctx.font = `800 38px ${FONT}`;
    ctx.fillText('The light went out', cx, panel.y + 78);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `400 19px ${FONT}`;
    ctx.fillText(`The spikes took all 3 hearts on level ${state.levelIndex + 1}.`, cx, panel.y + 128);
    ctx.fillText('The level resets — your run clock keeps going.', cx, panel.y + 158);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 21px ${FONT}`;
    ctx.fillText('Press SPACE to try the level again', cx, panel.y + 222);
    ctx.textAlign = 'left';
  }

  function drawPaused() {
    dimOverlay(0.55);
    const panel = centredPanel(420, 200);
    const cx = panel.x + panel.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 38px ${FONT}`;
    ctx.fillText('Paused', cx, panel.y + 88);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `400 18px ${FONT}`;
    ctx.fillText('Press P or SPACE to carry on', cx, panel.y + 140);
    ctx.textAlign = 'left';
  }

  function drawHelp() {
    dimOverlay(0.72);
    const panel = centredPanel(620, 440);
    const cx = panel.x + panel.width / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `800 36px ${FONT}`;
    ctx.fillText('How to play', cx, panel.y + 70);
    ctx.font = `400 19px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    const lines = [
      'Move — WASD or arrow keys, one cell at a time',
      'Click a cell — the lantern-bearer walks the shortest route',
      'Goal — reach the glowing teal portal on every level',
      'Keys — pick them up to open locked wooden doors',
      'Embers — glowing orange dots, 10 points each',
      'Torches — widen your lantern light for 20 seconds',
      'Spikes — cost 1 heart and add 5 seconds; 0 hearts restarts the level',
      '',
      'N new maze · R restart level · M sound on/off · H help · P pause',
    ];
    lines.forEach((line, i) => ctx.fillText(line, cx, panel.y + 118 + i * 30));
    ctx.fillStyle = PALETTE.text;
    ctx.font = `700 20px ${FONT}`;
    ctx.fillText('Press H or click Help to close', cx, panel.y + 400);
    ctx.textAlign = 'left';
  }

  function draw(state, screen, ui) {
    fitCanvas();
    const scale = canvas.width / VIEW.width;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    drawFloor(state);
    drawWalls(state);
    for (const key of state.keys) {
      const [x, y] = key.split(',').map(Number);
      drawKeyPickup(state, x, y, state.elapsed);
    }
    for (const ember of state.embers) {
      const [x, y] = ember.split(',').map(Number);
      drawEmber(state, x, y, state.elapsed);
    }
    for (const torch of state.torches) {
      const [x, y] = torch.split(',').map(Number);
      drawTorchPickup(state, x, y, state.elapsed);
    }
    for (const spike of state.spikes) {
      const [x, y] = spike.split(',').map(Number);
      drawSpikes(state, x, y);
    }
    for (const door of state.doors.values()) {
      if (door.locked) drawDoor(state, door);
    }
    drawExit(state, state.elapsed);
    drawPlayer(state, state.elapsed);
    drawParticles(state);
    ctx.restore();
    drawDarkness(state, ui.lightRadius, state.elapsed);
    // The maze panel frame.
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.strokeRect(MAZE_AREA.x - 6.5, MAZE_AREA.y - 6.5, MAZE_AREA.width + 13, MAZE_AREA.height + 13);
    drawHud(state, screen, ui.muted);
    drawSidePanel(state, ui.bestMs, ui.muted);
    if (screen === SCREEN_TITLE) drawTitle(state, ui.bestMs);
    else if (screen === SCREEN_LEVEL) drawLevelComplete(state);
    else if (screen === SCREEN_VICTORY) drawVictory(state, ui.bestMs, ui.isNewBest);
    else if (screen === SCREEN_DEAD) drawDead(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    if (ui.help) drawHelp();
  }

  return { draw, fitCanvas };
}
