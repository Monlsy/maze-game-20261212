// The game's rules and state, with no drawing and no browser in it: the maze, the
// lantern-bearer, keys and locked doors, spike traps, embers and torches, hearts, the
// run clock and the step counter. update() advances one fixed step and returns what
// happened as bit flags, so the caller can play sounds without the world knowing
// about screens or sound. The seeded random it is built with makes a level fully
// repeatable from its seed.
import {
  HEARTS,
  MAZE_AREA,
  MOVE_SECONDS,
  SCORE,
  TORCH_LIGHT_BONUS,
  TORCH_SECONDS,
  TRAP_TIME_PENALTY,
} from './config.js';
import { LEVELS, LEVEL_COUNT, levelClearBonus } from './levels.js';
import {
  bfs,
  cellIndex,
  cheapestPath,
  deadEnds,
  DIRS,
  generateMaze,
  inside,
  pathFrom,
} from './maze.js';

export const EVENT_BUMP = 1;
export const EVENT_PICKUP = 2;
export const EVENT_KEY = 4;
export const EVENT_TORCH = 8;
export const EVENT_DOOR = 16;
export const EVENT_TRAP = 32;
export const EVENT_LEVEL = 64;
export const EVENT_VICTORY = 128;
export const EVENT_DEAD = 256;

const keyOf = (x, y) => `${x},${y}`;

/**
 * The key for the wall between a cell and its neighbour in `dir`, canonicalised so
 * both sides of the same wall name the same lock: the cell that comes first in
 * row-major order owns the edge, and the direction points at the other cell.
 */
function canonicalEdge(x, y, dir) {
  const d = DIRS[dir];
  const nx = x + d.dx;
  const ny = y + d.dy;
  if (ny < y || (ny === y && nx < x)) return `${nx},${ny},${(dir + 2) % 4}`;
  return `${x},${y},${dir}`;
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

export function createWorld(random) {
  const state = {
    levelIndex: 0,
    level: LEVELS[0],
    cols: 0,
    rows: 0,
    walls: new Uint8Array(0),
    cellSize: 32,
    originX: 0,
    originY: 0,
    doors: new Map(),
    keys: new Set(),
    embers: new Set(),
    torches: new Set(),
    spikes: new Set(),
    start: { x: 0, y: 0 },
    exit: { x: 0, y: 0 },
    player: {
      cx: 0, cy: 0, px: 0, py: 0,
      moving: false, fromX: 0, fromY: 0, toX: 0, toY: 0, progress: 0,
    },
    path: [],
    pendingDir: null,
    hearts: HEARTS,
    keysHeld: 0,
    embersCollected: 0,
    steps: 0,
    score: 0,
    elapsed: 0,
    levelElapsed: 0,
    torchTime: 0,
    invulnerable: 0,
    shake: 0,
    particles: [],
    explored: new Uint8Array(0),
    status: 'playing',
    /** Title-screen backdrop: the wanderer roams but the run clock does not run. */
    attract: false,
  };

  function cellCentre(x, y) {
    return {
      x: state.originX + (x + 0.5) * state.cellSize,
      y: state.originY + (y + 0.5) * state.cellSize,
    };
  }

  function markExplored(x, y) {
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (inside(nx, ny, state.cols, state.rows)) state.explored[cellIndex(nx, ny, state.cols)] = 1;
    }
    state.explored[cellIndex(x, y, state.cols)] = 1;
  }

  function doorIsLocked(x, y, dir) {
    const door = state.doors.get(canonicalEdge(x, y, dir));
    return door !== undefined && door.locked;
  }

  function spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random() * Math.PI * 2;
      const velocity = speed * (0.4 + random() * 0.8);
      state.particles.push({
        x, y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity,
        life: 0.5 + random() * 0.4,
        maxLife: 0.9,
        color,
        size: 2 + random() * 3,
      });
    }
  }

  function loadLevel(index) {
    const level = LEVELS[index];
    state.levelIndex = index;
    state.level = level;
    state.cols = level.cols;
    state.rows = level.rows;
    state.walls = generateMaze(level.cols, level.rows, random);
    state.cellSize = Math.min(
      54,
      Math.floor(Math.min(MAZE_AREA.width / level.cols, MAZE_AREA.height / level.rows)),
    );
    state.originX = MAZE_AREA.x + (MAZE_AREA.width - state.cellSize * level.cols) / 2;
    state.originY = MAZE_AREA.y + (MAZE_AREA.height - state.cellSize * level.rows) / 2;
    state.doors = new Map();
    state.keys = new Set();
    state.embers = new Set();
    state.torches = new Set();
    state.spikes = new Set();
    state.path = [];
    state.pendingDir = null;
    state.torchTime = 0;
    state.invulnerable = 0;
    state.levelElapsed = 0;
    state.explored = new Uint8Array(level.cols * level.rows);

    state.start = { x: 0, y: 0 };
    // The exit is the cell farthest from the start: the longest walk in the maze.
    const fromStart = bfs(state.walls, level.cols, level.rows, 0, 0, null);
    let farthest = 0;
    for (let i = 1; i < fromStart.dist.length; i += 1) {
      if (fromStart.dist[i] > fromStart.dist[farthest]) farthest = i;
    }
    state.exit = { x: farthest % level.cols, y: Math.floor(farthest / level.cols) };
    const solution = pathFrom(fromStart.parent, level.cols, 0, farthest);
    const solutionSet = new Set(solution.map((cell) => keyOf(cell.x, cell.y)));

    // Locked doors sit on the solution route, in path order, so the exit cannot be
    // reached without the keys. Key j is placed where it is reachable once the doors
    // before it are open: in a perfect maze the only route to a later door runs
    // through the earlier ones, so the player opens them in order.
    const doorList = [];
    for (let i = 0; i < level.doors; i += 1) {
      const at = solution[Math.floor(solution.length * (i + 1) / (level.doors + 1))];
      const next = solution[Math.floor(solution.length * (i + 1) / (level.doors + 1)) + 1];
      if (!at || !next) continue;
      const dir = DIRS.findIndex((d) => d.dx === next.x - at.x && d.dy === next.y - at.y);
      if (dir === -1) continue;
      const edge = canonicalEdge(at.x, at.y, dir);
      const [ex, ey, edir] = edge.split(',').map(Number);
      const door = { x: ex, y: ey, dir: edir, locked: true, order: doorList.length };
      state.doors.set(edge, door);
      doorList.push(door);
    }

    const taken = new Set([keyOf(0, 0), keyOf(state.exit.x, state.exit.y)]);
    const ends = shuffle(deadEnds(state.walls, level.cols, level.rows), random);
    const allCells = [];
    for (let y = 0; y < level.rows; y += 1) {
      for (let x = 0; x < level.cols; x += 1) allCells.push({ x, y });
    }
    shuffle(allCells, random);
    for (const door of doorList) {
      // The region behind this door once every earlier door stands open.
      const seen = bfs(state.walls, level.cols, level.rows, 0, 0, (x, y, dir) => {
        const other = state.doors.get(canonicalEdge(x, y, dir));
        return other !== undefined && other.locked && other.order >= door.order;
      });
      const inRegion = (cell) => seen.dist[cellIndex(cell.x, cell.y, level.cols)] !== -1;
      const candidates = [
        ...ends.filter((cell) => inRegion(cell) && !solutionSet.has(keyOf(cell.x, cell.y)) && !taken.has(keyOf(cell.x, cell.y))),
        ...allCells.filter((cell) => inRegion(cell) && !solutionSet.has(keyOf(cell.x, cell.y)) && !taken.has(keyOf(cell.x, cell.y))),
        ...allCells.filter((cell) => inRegion(cell) && !taken.has(keyOf(cell.x, cell.y))),
      ];
      const seenCells = new Set();
      for (const cell of candidates) {
        const k = keyOf(cell.x, cell.y);
        if (seenCells.has(k)) continue;
        seenCells.add(k);
        state.keys.add(k);
        taken.add(k);
        break;
      }
    }

    const emberSpots = [];
    const emberSeen = new Set();
    for (const cell of shuffle(ends.filter((c) => !taken.has(keyOf(c.x, c.y))), random)
      .concat(allCells.filter((c) => !taken.has(keyOf(c.x, c.y))))) {
      const k = keyOf(cell.x, cell.y);
      if (emberSeen.has(k)) continue;
      emberSeen.add(k);
      emberSpots.push(cell);
    }
    for (let i = 0; i < level.embers && i < emberSpots.length; i += 1) {
      const cell = emberSpots[i];
      state.embers.add(keyOf(cell.x, cell.y));
      taken.add(keyOf(cell.x, cell.y));
    }
    const torchSpots = allCells.filter((cell) => !taken.has(keyOf(cell.x, cell.y))
      && !solutionSet.has(keyOf(cell.x, cell.y)));
    for (let i = 0; i < level.torches && i < torchSpots.length; i += 1) {
      const cell = torchSpots[i];
      state.torches.add(keyOf(cell.x, cell.y));
      taken.add(keyOf(cell.x, cell.y));
    }
    // Spikes are placed one at a time and kept only while every key stays reachable
    // with the doors shut and the exit stays reachable with them open — a trap must
    // cost time or a heart, never block the only way through.
    const spikeBlocked = (x, y, dir) => {
      const d = DIRS[dir];
      return state.spikes.has(keyOf(x + d.dx, y + d.dy));
    };
    const keysStayReachable = () => {
      // Every key stays reachable once the doors before it stand open.
      const keyList = [...state.keys].map((k) => k.split(',').map(Number));
      for (let j = 0; j < doorList.length && j < keyList.length; j += 1) {
        const seen = bfs(state.walls, level.cols, level.rows, 0, 0, (x, y, dir) => {
          const other = state.doors.get(canonicalEdge(x, y, dir));
          return (other !== undefined && other.locked && other.order >= j) || spikeBlocked(x, y, dir);
        });
        const [kx, ky] = keyList[j];
        if (seen.dist[cellIndex(kx, ky, level.cols)] === -1) return false;
      }
      return true;
    };
    const exitStaysReachable = () => {
      const seen = bfs(state.walls, level.cols, level.rows, 0, 0, spikeBlocked);
      return seen.dist[cellIndex(state.exit.x, state.exit.y, level.cols)] !== -1;
    };
    const spikeSpots = shuffle(allCells.filter((cell) => !taken.has(keyOf(cell.x, cell.y))
      && !solutionSet.has(keyOf(cell.x, cell.y))), random);
    for (const cell of spikeSpots) {
      if (state.spikes.size >= level.spikes) break;
      state.spikes.add(keyOf(cell.x, cell.y));
      if (!keysStayReachable() || !exitStaysReachable()) state.spikes.delete(keyOf(cell.x, cell.y));
      else taken.add(keyOf(cell.x, cell.y));
    }

    const centre = cellCentre(0, 0);
    const player = state.player;
    player.cx = 0;
    player.cy = 0;
    player.px = centre.x;
    player.py = centre.y;
    player.moving = false;
    player.progress = 0;
    markExplored(0, 0);
  }

  function resetRun() {
    state.hearts = HEARTS;
    state.keysHeld = 0;
    state.embersCollected = 0;
    state.steps = 0;
    state.score = 0;
    state.elapsed = 0;
    state.particles = [];
    state.shake = 0;
    state.status = 'playing';
    loadLevel(0);
  }

  function restartLevel() {
    state.hearts = HEARTS;
    state.keysHeld = 0;
    state.particles = [];
    state.shake = 0;
    state.status = 'playing';
    loadLevel(state.levelIndex);
  }

  function nextLevel() {
    state.status = 'playing';
    loadLevel(state.levelIndex + 1);
  }

  function lightRadius() {
    return state.level.lightRadius + (state.torchTime > 0 ? TORCH_LIGHT_BONUS : 0);
  }

  /** Cheapest walk from the player to a cell, treating locked doors as walls unless a key is held. */
  function routeTo(tx, ty) {
    const player = state.player;
    const cost = (x, y) => {
      if (state.spikes.has(keyOf(x, y))) return 10000;
      if (state.embers.has(keyOf(x, y))) return 0.5;
      if (state.torches.has(keyOf(x, y))) return 0.7;
      return 1;
    };
    return cheapestPath(
      state.walls, state.cols, state.rows, player.cx, player.cy, tx, ty, cost,
      (x, y, dir) => doorIsLocked(x, y, dir) && state.keysHeld <= 0,
    );
  }

  /** The autopilot's next step: toward the exit, or toward a key when a locked door bars the way. */
  function autoDirection() {
    const route = planRoute();
    if (route === null || route.length < 2) return null;
    const next = route[1];
    return { dx: next.x - state.player.cx, dy: next.y - state.player.cy };
  }

  /** The autopilot's whole route: to the exit, or to the nearest key when a locked door bars the way. */
  function planRoute() {
    const player = state.player;
    // Opportunistic: an ember a few steps away is worth a short detour.
    const seen = bfs(state.walls, state.cols, state.rows, player.cx, player.cy,
      (x, y, dir) => doorIsLocked(x, y, dir) && state.keysHeld <= 0);
    let emberTarget = null;
    let emberDist = Infinity;
    for (const ember of state.embers) {
      const [ex, ey] = ember.split(',').map(Number);
      const d = seen.dist[cellIndex(ex, ey, state.cols)];
      if (d >= 1 && d <= 6 && d < emberDist) {
        emberDist = d;
        emberTarget = { x: ex, y: ey };
      }
    }
    if (emberTarget !== null) {
      const emberRoute = routeTo(emberTarget.x, emberTarget.y);
      if (emberRoute !== null && emberRoute.length >= 2) return emberRoute;
    }
    let route = routeTo(state.exit.x, state.exit.y);
    if (route === null || route.length < 2) {
      let bestRoute = null;
      for (const key of state.keys) {
        const [kx, ky] = key.split(',').map(Number);
        const candidate = routeTo(kx, ky);
        if (candidate && (bestRoute === null || candidate.length < bestRoute.length)) {
          bestRoute = candidate;
        }
      }
      if (bestRoute === null || bestRoute.length < 2) return null;
      route = bestRoute;
    }
    return route;
  }

  function startMove(dx, dy) {
    const player = state.player;
    const from = cellCentre(player.cx, player.cy);
    const to = cellCentre(player.cx + dx, player.cy + dy);
    player.fromX = from.x;
    player.fromY = from.y;
    player.toX = to.x;
    player.toY = to.y;
    player.progress = 0;
    player.moving = true;
    player.cx += dx;
    player.cy += dy;
    state.steps += 1;
    markExplored(player.cx, player.cy);
  }

  /**
   * Try to step one cell in (dx, dy). A wall bumps; a locked door opens when a key
   * is held and bumps otherwise. Returns the events the attempt raised.
   */
  function tryMove(dx, dy) {
    if (state.status !== 'playing') return 0;
    const player = state.player;
    if (player.moving) {
      state.pendingDir = { dx, dy };
      return 0;
    }
    const dir = DIRS.findIndex((d) => d.dx === dx && d.dy === dy);
    if (dir === -1) return 0;
    const nx = player.cx + dx;
    const ny = player.cy + dy;
    if (!inside(nx, ny, state.cols, state.rows)) return EVENT_BUMP;
    if (state.walls[cellIndex(player.cx, player.cy, state.cols)] & DIRS[dir].wall) return EVENT_BUMP;
    const door = state.doors.get(canonicalEdge(player.cx, player.cy, dir));
    if (door && door.locked) {
      if (state.keysHeld <= 0) return EVENT_BUMP;
      door.locked = false;
      state.keysHeld -= 1;
      startMove(dx, dy);
      return EVENT_DOOR;
    }
    state.path = [];
    startMove(dx, dy);
    return 0;
  }

  /** Click-to-move: queue the cheapest walk to (tx, ty), or ignore an unreachable cell. */
  function clickMove(tx, ty) {
    if (state.status !== 'playing') return;
    const route = routeTo(tx, ty);
    if (route === null || route.length < 2) return;
    state.path = route.slice(1);
    state.pendingDir = null;
  }

  function resolveCell() {
    const player = state.player;
    const here = keyOf(player.cx, player.cy);
    let events = 0;
    if (state.embers.has(here)) {
      state.embers.delete(here);
      state.embersCollected += 1;
      state.score += SCORE.ember;
      spawnParticles(player.px, player.py, '#ff9a3d', 10, 90);
      events |= EVENT_PICKUP;
    }
    if (state.keys.has(here)) {
      state.keys.delete(here);
      state.keysHeld += 1;
      spawnParticles(player.px, player.py, '#ffd94d', 12, 110);
      events |= EVENT_KEY;
    }
    if (state.torches.has(here)) {
      state.torches.delete(here);
      state.torchTime = TORCH_SECONDS;
      spawnParticles(player.px, player.py, '#ffb84d', 12, 110);
      events |= EVENT_TORCH;
    }
    if (state.spikes.has(here) && state.invulnerable <= 0) {
      state.hearts -= 1;
      state.invulnerable = 1.2;
      state.elapsed += TRAP_TIME_PENALTY;
      state.shake = 9;
      spawnParticles(player.px, player.py, '#ff5d73', 14, 140);
      events |= EVENT_TRAP;
      if (state.hearts <= 0) {
        state.status = 'dead';
        return events | EVENT_DEAD;
      }
    }
    if (player.cx === state.exit.x && player.cy === state.exit.y) {
      state.score += levelClearBonus(state.levelElapsed);
      spawnParticles(player.px, player.py, '#2ee6c8', 24, 160);
      if (state.levelIndex + 1 >= LEVEL_COUNT) {
        state.status = 'victory';
        return events | EVENT_VICTORY;
      }
      state.status = 'levelDone';
      return events | EVENT_LEVEL;
    }
    return events;
  }

  /** One fixed step: advance the move tween, the clock, timers and particles. */
  function update(dt) {
    let events = 0;
    if (state.status === 'playing' && !state.attract) {
      state.elapsed += dt;
      state.levelElapsed += dt;
    }
    if (state.torchTime > 0) state.torchTime = Math.max(0, state.torchTime - dt);
    if (state.invulnerable > 0) state.invulnerable = Math.max(0, state.invulnerable - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    const player = state.player;
    if (player.moving) {
      player.progress += dt / MOVE_SECONDS;
      const t = Math.min(1, player.progress);
      const eased = t * t * (3 - 2 * t);
      player.px = player.fromX + (player.toX - player.fromX) * eased;
      player.py = player.fromY + (player.toY - player.fromY) * eased;
      if (player.progress >= 1) {
        player.moving = false;
        player.px = player.toX;
        player.py = player.toY;
        events |= resolveCell();
      }
    }
    if (!player.moving && state.status === 'playing') {
      if (state.path.length > 0) {
        const next = state.path[0];
        state.path.shift();
        events |= tryMove(next.x - player.cx, next.y - player.cy);
      } else if (state.pendingDir) {
        const dir = state.pendingDir;
        state.pendingDir = null;
        events |= tryMove(dir.dx, dir.dy);
      }
    }
    return events;
  }

  resetRun();
  return {
    state,
    resetRun,
    restartLevel,
    nextLevel,
    loadLevel,
    lightRadius,
    doorIsLocked,
    tryMove,
    clickMove,
    autoDirection,
    planRoute,
    update,
  };
}
