// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer paints
// what is there. The game moves between six screens: title, play, level complete,
// victory, dead and paused, with a help overlay over any of them.
//
// ?seed=N fixes the maze. ?shot=start|play|mid|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { BEST_KEY, MAZE_AREA, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld,
  EVENT_BUMP,
  EVENT_DEAD,
  EVENT_DOOR,
  EVENT_KEY,
  EVENT_LEVEL,
  EVENT_PICKUP,
  EVENT_TORCH,
  EVENT_TRAP,
  EVENT_VICTORY,
} from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_HELP,
  ACTION_MUTE,
  ACTION_NEW,
  ACTION_PAUSE,
  ACTION_RESTART,
  createInput,
} from './input.js';
import {
  buttonRects,
  createRenderer,
  SCREEN_DEAD,
  SCREEN_LEVEL,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
  SCREEN_VICTORY,
} from './render.js';
import {
  isMuted,
  playBump,
  playDoor,
  playKey,
  playLevelClear,
  playPickup,
  playStep,
  playTorch,
  playTrap,
  playVictory,
  toggleMute,
} from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
let world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, {
      lightRadius: world.lightRadius(),
      bestMs: scene.best,
      muted: false,
      help: false,
      isNewBest: scene.isNewBest,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let isNewBest = false;
  let help = false;
  let accumulator = 0;
  let last = performance.now();
  let lastSteps = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.resetRun();
    world.state.attract = false;
    accumulator = 0;
    lastSteps = 0;
    screen = SCREEN_PLAY;
    isNewBest = false;
    announce('Playing Lantern Maze. Find the glowing portal.');
  }

  function newMaze() {
    const freshSeed = Math.floor(Math.random() * 4294967296);
    world = createWorld(createRandom(freshSeed));
    world.state.attract = screen === SCREEN_TITLE;
    accumulator = 0;
    lastSteps = 0;
    announce('A new maze was dealt.');
  }

  function finishRun() {
    const totalMs = Math.round(world.state.elapsed * 1000);
    if (best === 0 || totalMs < best) {
      best = totalMs;
      isNewBest = true;
      saveBest(best);
    }
    screen = SCREEN_VICTORY;
    playVictory();
    announce(`You lit the whole maze in ${totalMs / 1000} seconds.`);
  }

  function handleEvents(events) {
    if (events & EVENT_PICKUP) playPickup();
    if (events & EVENT_KEY) playKey();
    if (events & EVENT_TORCH) playTorch();
    if (events & EVENT_DOOR) playDoor();
    if (events & EVENT_TRAP) {
      playTrap();
      announce(world.state.hearts === 1 ? 'A spike trap. 1 heart left.' : `A spike trap. ${world.state.hearts} hearts left.`);
    }
    if (events & EVENT_LEVEL) {
      screen = SCREEN_LEVEL;
      playLevelClear();
      announce(`Level ${world.state.levelIndex + 1} clear.`);
    }
    if (events & EVENT_VICTORY) finishRun();
    if (events & EVENT_DEAD) {
      screen = SCREEN_DEAD;
      announce('The light went out. The level restarts.');
    }
  }

  function cellAt(logical) {
    const state = world.state;
    if (logical.x < MAZE_AREA.x || logical.y < MAZE_AREA.y) return null;
    const cx = Math.floor((logical.x - state.originX) / state.cellSize);
    const cy = Math.floor((logical.y - state.originY) / state.cellSize);
    if (cx < 0 || cy < 0 || cx >= state.cols || cy >= state.rows) return null;
    return { x: cx, y: cy };
  }

  function handleClick(logical) {
    if (help) {
      help = false;
      return;
    }
    for (const button of buttonRects()) {
      if (logical.x >= button.x && logical.x <= button.x + button.width
        && logical.y >= button.y && logical.y <= button.y + button.height) {
        if (button.id === 'new') newMaze();
        else if (button.id === 'restart') {
          world.restartLevel();
          screen = SCREEN_PLAY;
        } else if (button.id === 'sound') toggleMute();
        else if (button.id === 'help') help = true;
        return;
      }
    }
    if (screen === SCREEN_TITLE || screen === SCREEN_LEVEL || screen === SCREEN_VICTORY || screen === SCREEN_DEAD) {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_LEVEL) {
        world.nextLevel();
        screen = SCREEN_PLAY;
      } else if (screen === SCREEN_VICTORY) startGame();
      else if (screen === SCREEN_DEAD) {
        world.restartLevel();
        screen = SCREEN_PLAY;
      }
      return;
    }
    if (screen === SCREEN_PLAY) {
      const cell = cellAt(logical);
      if (cell) world.clickMove(cell.x, cell.y);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) toggleMute();
    if (actions & ACTION_HELP) {
      help = !help;
      return;
    }
    if (actions & ACTION_NEW) {
      newMaze();
      if (screen !== SCREEN_TITLE) screen = SCREEN_PLAY;
      return;
    }
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      world.restartLevel();
      screen = SCREEN_PLAY;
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
    if (actions & ACTION_CONFIRM) {
      if (help) {
        help = false;
        return;
      }
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_LEVEL) {
        world.nextLevel();
        screen = SCREEN_PLAY;
      } else if (screen === SCREEN_VICTORY) startGame();
      else if (screen === SCREEN_DEAD) {
        world.restartLevel();
        screen = SCREEN_PLAY;
      } else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.state.attract = true;
      const dir = world.autoDirection();
      if (dir && !world.state.player.moving) world.tryMove(dir.dx, dir.dy);
      world.update(STEP);
      return;
    }
    const direction = input.direction();
    if (direction && !world.state.player.moving) {
      const raised = world.tryMove(direction.dx, direction.dy);
      if (raised & EVENT_BUMP) playBump();
      handleEvents(raised);
    }
    const events = world.update(STEP);
    handleEvents(events);
    if (world.state.steps > lastSteps) {
      lastSteps = world.state.steps;
      playStep();
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const click = input.takeClick();
    if (click) handleClick(click);
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, {
      lightRadius: world.lightRadius(),
      bestMs: best,
      muted: isMuted(),
      help,
      isNewBest,
    });
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  world.state.attract = true;
  announce('Lantern Maze. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
