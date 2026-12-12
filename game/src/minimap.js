// The explored-map panel on the side: every cell the lantern has lit stays on the
// map, the rest stays dark, so the map fills as the player goes. The exit shows only
// once its cell has been seen.
import { cellIndex } from './maze.js';
import { PALETTE } from './config.js';

export function drawMinimap(ctx, state, rect) {
  const cols = state.cols;
  const rows = state.rows;
  const cell = Math.min(rect.width / cols, rect.height / rows);
  const width = cell * cols;
  const height = cell * rows;
  const ox = rect.x + (rect.width - width) / 2;
  const oy = rect.y + (rect.height - height) / 2;

  ctx.save();
  ctx.fillStyle = '#0b0e22';
  ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.width - 1, rect.height - 1);

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (!state.explored[cellIndex(x, y, cols)]) continue;
      ctx.fillStyle = '#3a4066';
      ctx.fillRect(ox + x * cell + 0.5, oy + y * cell + 0.5, cell - 1, cell - 1);
    }
  }
  // Locked doors still shut, drawn as gold ticks on the cells they bar.
  for (const door of state.doors.values()) {
    if (!door.locked) continue;
    if (!state.explored[cellIndex(door.x, door.y, cols)]) continue;
    ctx.fillStyle = PALETTE.key;
    ctx.fillRect(ox + door.x * cell + cell * 0.3, oy + door.y * cell + cell * 0.3, cell * 0.4, cell * 0.4);
  }
  if (state.explored[cellIndex(state.exit.x, state.exit.y, cols)]) {
    ctx.fillStyle = PALETTE.teal;
    ctx.beginPath();
    ctx.arc(ox + (state.exit.x + 0.5) * cell, oy + (state.exit.y + 0.5) * cell, Math.max(2, cell * 0.35), 0, Math.PI * 2);
    ctx.fill();
  }
  const player = state.player;
  ctx.fillStyle = PALETTE.lantern;
  ctx.beginPath();
  ctx.arc(ox + (player.cx + 0.5) * cell, oy + (player.cy + 0.5) * cell, Math.max(2.5, cell * 0.4), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff2c0';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}
