// The maze itself: a recursive-backtracker generator and the grid searches the game
// plays on. A maze is a Uint8Array of wall bitmasks, one per cell: north 1, east 2,
// south 4, west 8. Nothing here draws or touches the browser.
export const WALL_N = 1;
export const WALL_E = 2;
export const WALL_S = 4;
export const WALL_W = 8;

export const DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S },
  { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W },
  { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N },
  { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E },
];

export function cellIndex(x, y, cols) {
  return y * cols + x;
}

export function inside(x, y, cols, rows) {
  return x >= 0 && y >= 0 && x < cols && y < rows;
}

/**
 * Carve a perfect maze (every cell reachable, exactly one route between any two) with
 * the recursive backtracker: walk from the start, knocking down a wall into a random
 * unvisited neighbour, backtracking when boxed in.
 */
export function generateMaze(cols, rows, random) {
  const walls = new Uint8Array(cols * rows).fill(WALL_N | WALL_E | WALL_S | WALL_W);
  const visited = new Uint8Array(cols * rows);
  const stack = [[0, 0]];
  visited[0] = 1;
  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    const cx = top[0];
    const cy = top[1];
    const options = [];
    for (let d = 0; d < DIRS.length; d += 1) {
      const dir = DIRS[d];
      const nx = cx + dir.dx;
      const ny = cy + dir.dy;
      if (!inside(nx, ny, cols, rows)) continue;
      if (visited[cellIndex(nx, ny, cols)]) continue;
      options.push(dir);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(random() * options.length)];
    const nx = cx + dir.dx;
    const ny = cy + dir.dy;
    walls[cellIndex(cx, cy, cols)] &= ~dir.wall;
    walls[cellIndex(nx, ny, cols)] &= ~dir.opposite;
    visited[cellIndex(nx, ny, cols)] = 1;
    stack.push([nx, ny]);
  }
  return walls;
}

/**
 * Breadth-first distances from (sx, sy) over open passages. `blockedEdge(x, y, dir)`
 * answers true for a passage the search may not cross (a locked door). Returns an
 * Int32Array of distances (-1 where unreachable) and a parent array for rebuilding paths.
 */
export function bfs(walls, cols, rows, sx, sy, blockedEdge) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const parent = new Int32Array(cols * rows).fill(-1);
  const queue = [cellIndex(sx, sy, cols)];
  dist[cellIndex(sx, sy, cols)] = 0;
  let head = 0;
  while (head < queue.length) {
    const current = queue[head];
    head += 1;
    const cx = current % cols;
    const cy = Math.floor(current / cols);
    for (let d = 0; d < DIRS.length; d += 1) {
      const dir = DIRS[d];
      if (walls[current] & dir.wall) continue;
      if (blockedEdge && blockedEdge(cx, cy, d)) continue;
      const nx = cx + dir.dx;
      const ny = cy + dir.dy;
      if (!inside(nx, ny, cols, rows)) continue;
      const next = cellIndex(nx, ny, cols);
      if (dist[next] !== -1) continue;
      dist[next] = dist[current] + 1;
      parent[next] = current;
      queue.push(next);
    }
  }
  return { dist, parent };
}

/** Rebuild the cell list from a bfs parent array, start cell first, target last. */
export function pathFrom(parent, cols, startIndex, targetIndex) {
  const path = [];
  let at = targetIndex;
  while (at !== -1) {
    path.push({ x: at % cols, y: Math.floor(at / cols) });
    if (at === startIndex) break;
    at = parent[at];
  }
  path.reverse();
  return path;
}

/**
 * Cheapest route from (sx, sy) to (tx, ty) where stepping on a cell costs
 * `cellCost(x, y)` (1 for open floor, more for a spike trap, less for a pickup).
 * Locked doors are walls unless `canOpenDoor` says the search may pass them.
 * Returns the cell list, start first, or null when no route exists.
 */
export function cheapestPath(walls, cols, rows, sx, sy, tx, ty, cellCost, blockedEdge) {
  const start = cellIndex(sx, sy, cols);
  const target = cellIndex(tx, ty, cols);
  const cost = new Float64Array(cols * rows).fill(Infinity);
  const parent = new Int32Array(cols * rows).fill(-1);
  const done = new Uint8Array(cols * rows);
  cost[start] = 0;
  for (;;) {
    let best = -1;
    let bestCost = Infinity;
    for (let i = 0; i < cost.length; i += 1) {
      if (!done[i] && cost[i] < bestCost) {
        bestCost = cost[i];
        best = i;
      }
    }
    if (best === -1 || best === target) break;
    done[best] = 1;
    const cx = best % cols;
    const cy = Math.floor(best / cols);
    for (let d = 0; d < DIRS.length; d += 1) {
      const dir = DIRS[d];
      if (walls[best] & dir.wall) continue;
      if (blockedEdge && blockedEdge(cx, cy, d)) continue;
      const nx = cx + dir.dx;
      const ny = cy + dir.dy;
      if (!inside(nx, ny, cols, rows)) continue;
      const next = cellIndex(nx, ny, cols);
      const nextCost = bestCost + cellCost(nx, ny);
      if (nextCost < cost[next]) {
        cost[next] = nextCost;
        parent[next] = best;
      }
    }
  }
  if (!Number.isFinite(cost[target])) return null;
  return pathFrom(parent, cols, start, target);
}

/** Cells with exactly one open passage: the dead ends where loot hides. */
export function deadEnds(walls, cols, rows) {
  const ends = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const open = DIRS.filter((d) => !(walls[cellIndex(x, y, cols)] & d.wall)).length;
      if (open === 1) ends.push({ x, y });
    }
  }
  return ends;
}
