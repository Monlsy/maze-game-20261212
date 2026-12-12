// Lantern Maze — every tuning number, colour and layout constant in one place.
// The game draws on a fixed 1280x800 logical canvas; the renderer scales it to the
// window, so no rule below depends on the screen size.
export const VIEW = { width: 1280, height: 800 };

export const HUD = { height: 64 };

// The maze panel and the side panel, in logical pixels.
export const MAZE_AREA = { x: 20, y: 84, width: 920, height: 696 };
export const SIDE_PANEL = { x: 960, y: 84, width: 300, height: 696 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Seconds one cell-to-cell step takes to tween (movement answers at once, then glides). */
export const MOVE_SECONDS = 0.14;

export const PLAYER = {
  radius: 0.3,
  invulnerable: 1.2,
};

export const HEARTS = 3;

/** Seconds a spike trap adds to the run clock. */
export const TRAP_TIME_PENALTY = 5;

/** Seconds a picked-up torch widens the lantern light. */
export const TORCH_SECONDS = 20;

/** How much wider the lantern burns while a torch is lit. */
export const TORCH_LIGHT_BONUS = 70;

export const SCORE = { ember: 10, levelBonus: 100 };

export const PALETTE = {
  backdrop: '#0a0d1f',
  panel: '#141830',
  panelEdge: '#2a3160',
  hud: '#10142a',
  floorA: '#232744',
  floorB: '#1d2138',
  floorDot: '#2c3157',
  wallTop: '#6b739f',
  wallFace: '#3d4370',
  wallDark: '#262a4a',
  wallEdge: '#14172e',
  text: '#f2ead8',
  muted: '#9aa3c7',
  gold: '#f2c94c',
  ember: '#ff9a3d',
  teal: '#2ee6c8',
  tealDim: '#0f8f7d',
  heart: '#ff5d73',
  key: '#ffd94d',
  spike: '#8d94b8',
  doorWood: '#7a5230',
  doorDark: '#4d3319',
  lantern: '#ffb84d',
  lanternCore: '#ffe9a8',
  shadow: 'rgba(3, 5, 16, 0.94)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-maze.best-ms';

/** The game name, shown on the title screen and the victory screen. */
export const GAME_NAME = 'Lantern Maze';
