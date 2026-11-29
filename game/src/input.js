// Keyboard and pointer input. Held keys steer the crane; one-shot presses
// (place, link, pause, challenge) are queued as named actions and taken
// once by the loop, so a press between two frames is never lost. Pointer
// positions are converted to the fixed 1280x720 harbour before anyone sees
// them, so placement is precise at any window size.
import { PARTS, TOOLS } from './config.js';

const PART_KEYS = new Map(
  PARTS.filter((p) => /^[0-9]$/.test(p.key)).map((p) => [`Digit${p.key}`, p.id]),
);
const TOOL_KEYS = new Map(TOOLS.map((t) => [`Key${t.key}`, t.id]));

export function createInput(canvas, toLogical) {
  const actions = [];
  const held = new Set();
  let pointer = { x: 0, y: 0, down: false };

  function push(action) {
    actions.push(action);
  }

  window.addEventListener('keydown', (event) => {
    held.add(event.code);
    if (event.repeat) return;
    if (PART_KEYS.has(event.code)) push({ type: 'part', id: PART_KEYS.get(event.code) });
    else if (TOOL_KEYS.has(event.code)) push({ type: 'tool', id: TOOL_KEYS.get(event.code) });
    else if (event.code === 'Space') push({ type: 'toggle-play' });
    else if (event.code === 'KeyP' || event.code === 'Escape') push({ type: 'toggle-pause' });
    else if (event.code === 'KeyR' || event.code === 'KeyE') push({ type: 'rotate', dir: 1 });
    else if (event.code === 'KeyQ') push({ type: 'rotate', dir: -1 });
    else if (event.code === 'KeyF') push({ type: 'crane-hook' });
    else if (event.code === 'KeyC') push({ type: 'reset-scene' });
    else if (event.code === 'KeyN') push({ type: 'next-challenge' });
    else if (event.code === 'KeyM') push({ type: 'toggle-snap' });
    else if (event.code === 'KeyL') push({ type: 'toggle-slow' });
    else if (event.code === 'Enter') push({ type: 'step-once' });
    else if (event.code === 'Delete' || event.code === 'Backspace') push({ type: 'erase-selected' });
    else if (event.code === 'KeyV') push({ type: 'toggle-follow' });
    else if (event.code === 'KeyZ') push({ type: event.shiftKey ? 'redo' : 'undo' });
    else if (event.code === 'KeyU') push({ type: 'redo' });
    else if (event.code === 'Minus') push({ type: 'gravity', dir: -1 });
    else if (event.code === 'Equal') push({ type: 'gravity', dir: 1 });
    else if (event.code === 'Comma') push({ type: 'wind', dir: -1 });
    else if (event.code === 'Period') push({ type: 'wind', dir: 1 });
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    const pos = toLogical(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height);
    pointer = { x: pos.x, y: pos.y, down: pointer.down };
    return pointer;
  }

  canvas.addEventListener('pointermove', (event) => {
    updatePointer(event);
    push({ type: 'pointer-move', x: pointer.x, y: pointer.y });
  });
  canvas.addEventListener('pointerdown', (event) => {
    updatePointer(event);
    pointer.down = true;
    canvas.setPointerCapture?.(event.pointerId);
    push({ type: 'pointer-down', x: pointer.x, y: pointer.y, button: event.button, shift: event.shiftKey });
    event.preventDefault();
  });
  canvas.addEventListener('wheel', (event) => {
    updatePointer(event);
    push({ type: 'zoom', dir: event.deltaY < 0 ? 1 : -1, x: pointer.x, y: pointer.y });
    event.preventDefault();
  }, { passive: false });
  canvas.addEventListener('pointerup', (event) => {
    updatePointer(event);
    pointer.down = false;
    push({ type: 'pointer-up', x: pointer.x, y: pointer.y });
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    /** Crane steering from held keys: -1 left, 1 right, 0 still. */
    craneTravel() {
      const left = held.has('KeyA') || held.has('ArrowLeft');
      const right = held.has('KeyD') || held.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** Crane hoist from held keys: -1 up (shorter rope), 1 down. */
    craneHoist() {
      const up = held.has('ArrowUp');
      const down = held.has('ArrowDown');
      return (down ? 1 : 0) - (up ? 1 : 0);
    },
    pointer() {
      return pointer;
    },
    takeActions() {
      return actions.splice(0, actions.length);
    },
  };
}
