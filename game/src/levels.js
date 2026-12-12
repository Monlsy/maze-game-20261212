// The five levels of Lantern Maze. Each level is a bigger maze with more locked doors
// to open, more traps to dodge and more embers to gather, and a lantern that burns a
// little dimmer as the dark grows. Level 5 is the last: clearing it wins the run.
export const LEVELS = [
  {
    name: 'First Light',
    cols: 15,
    rows: 11,
    doors: 1,
    keys: 1,
    spikes: 4,
    embers: 8,
    torches: 1,
    lightRadius: 170,
  },
  {
    name: 'Long Corridors',
    cols: 19,
    rows: 13,
    doors: 1,
    keys: 1,
    spikes: 6,
    embers: 10,
    torches: 1,
    lightRadius: 160,
  },
  {
    name: 'The Locked Halls',
    cols: 23,
    rows: 15,
    doors: 2,
    keys: 2,
    spikes: 8,
    embers: 12,
    torches: 2,
    lightRadius: 150,
  },
  {
    name: 'Thorn Garden',
    cols: 27,
    rows: 19,
    doors: 2,
    keys: 2,
    spikes: 10,
    embers: 14,
    torches: 2,
    lightRadius: 140,
  },
  {
    name: 'The Deep Dark',
    cols: 31,
    rows: 21,
    doors: 3,
    keys: 3,
    spikes: 12,
    embers: 16,
    torches: 2,
    lightRadius: 130,
  },
];

export const LEVEL_COUNT = LEVELS.length;

/** Points for clearing a level: a flat bonus plus what is left of a 90-second par. */
export function levelClearBonus(levelElapsedSeconds) {
  return 100 + Math.max(0, Math.round(90 - levelElapsedSeconds));
}
