// Keyboard and mouse input, with no game rules in it: it reports which way the player
// is holding, which action keys were pressed since the last read, and where the mouse
// clicked in the game's logical pixels. The caller decides what each means on its screen.
import { VIEW } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_HELP = 4;
export const ACTION_MUTE = 8;
export const ACTION_RESTART = 16;
export const ACTION_NEW = 32;

const KEY_DIRECTIONS = {
  ArrowUp: { dx: 0, dy: -1 },
  KeyW: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
  KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 },
  KeyA: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  KeyD: { dx: 1, dy: 0 },
};

const KEY_ACTIONS = {
  Space: ACTION_CONFIRM,
  Enter: ACTION_CONFIRM,
  KeyP: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  KeyH: ACTION_HELP,
  KeyM: ACTION_MUTE,
  KeyR: ACTION_RESTART,
  KeyN: ACTION_NEW,
};

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  let click = null;

  function toLogical(event) {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
    const offsetX = (rect.width - VIEW.width * scale) / 2;
    const offsetY = (rect.height - VIEW.height * scale) / 2;
    return {
      x: (event.clientX - rect.left - offsetX) / scale,
      y: (event.clientY - rect.top - offsetY) / scale,
    };
  }

  window.addEventListener('keydown', (event) => {
    if (KEY_DIRECTIONS[event.code] || KEY_ACTIONS[event.code]) event.preventDefault();
    if (event.repeat) return;
    if (KEY_DIRECTIONS[event.code]) held.add(event.code);
    if (KEY_ACTIONS[event.code]) actions |= KEY_ACTIONS[event.code];
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (event) => {
    click = toLogical(event);
  });

  /** The direction currently held, or null. The last-pressed key wins on a diagonal. */
  function direction() {
    const order = ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD'];
    for (let i = order.length - 1; i >= 0; i -= 1) {
      if (held.has(order[i])) return KEY_DIRECTIONS[order[i]];
    }
    return null;
  }

  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  function takeClick() {
    const taken = click;
    click = null;
    return taken;
  }

  return { direction, takeActions, takeClick };
}
