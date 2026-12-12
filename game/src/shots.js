// The screenshot scenes behind ?shot=start|play|mid|end. Each one plays the real
// rules forward from a fresh world for a fixed amount of simulated time, steered by
// the world's own autopilot (its cheapest route to the exit, or to the nearest key
// when a locked door bars the way), so the frame is what real play looks like and
// the same seed always gives the same frame.
import { STEP } from './config.js';
import {
  EVENT_DOOR,
  EVENT_KEY,
  EVENT_LEVEL,
  EVENT_VICTORY,
} from './world.js';
import {
  SCREEN_LEVEL,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_VICTORY,
} from './render.js';

/** Simulated seconds behind each scene. */
const START_SECONDS = 6;
const PLAY_SECONDS = 40;
const MID_SECONDS = 60;
const END_LIMIT_SECONDS = 900;

/**
 * Drive the world forward with the autopilot for up to `limitSeconds` of simulated
 * time, stopping early when `stopWhen(state)` says so. Returns the events raised.
 */
function drive(world, limitSeconds, stopWhen) {
  const state = world.state;
  let route = null;
  let events = 0;
  const ticks = Math.floor(limitSeconds / STEP);
  for (let i = 0; i < ticks; i += 1) {
    if (state.status !== 'playing') break;
    if (stopWhen && stopWhen(state)) break;
    if (!state.player.moving) {
      if (route === null || route.length < 2) route = world.planRoute();
      if (route === null) break;
      const next = route[1];
      route = route.slice(1);
      const raised = world.tryMove(next.x - state.player.cx, next.y - state.player.cy);
      events |= raised;
      if (raised !== 0) route = null;
    }
    const raised = world.update(STEP);
    events |= raised;
    if (raised & (EVENT_KEY | EVENT_DOOR)) route = null;
    if (raised & EVENT_LEVEL) route = null;
  }
  return events;
}

/** How close, in cells, the mid scene wants the wanderer to a locked door. */
function nearLockedDoor(state) {
  const player = state.player;
  for (const door of state.doors.values()) {
    if (!door.locked) continue;
    const distance = Math.abs(door.x - player.cx) + Math.abs(door.y - player.cy);
    if (distance <= 2) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play, mid or end; any other name is start)
 * and return the screen to draw over it, the best time to show and whether it is a
 * new best.
 */
export function stageShot(name, world) {
  world.resetRun();
  world.state.attract = false;
  if (name !== 'play' && name !== 'mid' && name !== 'end') {
    world.state.attract = true;
    drive(world, START_SECONDS, null);
    world.state.attract = false;
    return { screen: SCREEN_TITLE, best: 0, isNewBest: false };
  }
  if (name === 'play') {
    drive(world, PLAY_SECONDS, (state) => state.keysHeld >= 1);
    return { screen: SCREEN_PLAY, best: 0, isNewBest: false };
  }
  if (name === 'mid') {
    world.loadLevel(2);
    drive(world, MID_SECONDS, nearLockedDoor);
    return { screen: SCREEN_PLAY, best: 0, isNewBest: false };
  }
  // end: play the whole run through, level by level, until the victory screen.
  // A death restarts the level, as a player would, and the run carries on.
  for (let level = 0; level < 5; level += 1) {
    const raised = drive(world, END_LIMIT_SECONDS, null);
    if (world.state.status === 'victory') break;
    if (raised & EVENT_LEVEL) world.nextLevel();
    else if (world.state.status === 'dead') world.restartLevel();
    else break;
  }
  const totalMs = Math.round(world.state.elapsed * 1000);
  return {
    screen: world.state.status === 'victory' ? SCREEN_VICTORY : SCREEN_LEVEL,
    best: totalMs,
    isNewBest: world.state.status === 'victory',
  };
}
