// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints the harbour. Clicks on the
// toolbar pick parts and tools; clicks in the yard build, grab, link or
// erase. ?shot=cover|flight|collapse|result (with &seed=N) stages that
// scene instead of running the loop and sets window.__shotReady.
import { CHALLENGES, FIELD, PARTS, STEP, TOOLS } from './config.js';
import { createRandom } from './random.js';
import { EVENT_BOOM, EVENT_CLANK, EVENT_CREAK, EVENT_SNAP, EVENT_SPLASH, EVENT_WIN, createWorld } from './world.js';
import { createInput } from './input.js';
import { PANEL_W, TOP_H, createRenderer, hitButton, levelRows, pauseButtons } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();
window.__harbour = { world, seed };
window.__chaos = window.__harbour;

function announce(message) {
  if (status && status.textContent !== message) status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.pointer);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, renderer.toLogical);
  let accumulator = 0;
  let last = performance.now();
  let pointer = { x: 640, y: 360 };
  let lastSplashAt = 0;
  let lastHoverId = '';

  function snap(value) {
    return world.state.snap ? Math.round(value / 8) * 8 : value;
  }

  function nextChallenge() {
    const order = ['free', ...CHALLENGES.map((c) => c.id)];
    const idx = order.indexOf(world.state.challengeId);
    world.resetScene(order[(idx + 1) % order.length]);
    audio.click();
  }

  function handleButton(button) {
    audio.unlock();
    audio.click();
    if (button.kind === 'part') {
      world.state.selectedPart = button.id;
      world.state.selectedTool = 'build';
      world.state.message = `${button.label} selected. Click the yard to place it; R rotates.`;
    } else if (button.kind === 'tool') {
      world.state.selectedTool = button.id;
      world.state.linkFirst = -1;
      world.state.message = `${button.label} tool. Click in the yard.`;
    } else if (button.id === 'toggle-play') {
      world.state.buildMode = !world.state.buildMode;
      world.state.message = world.state.buildMode ? 'Build mode: physics held for precise placement.' : 'Playing: physics running.';
    } else if (button.id === 'toggle-slow') {
      world.state.slowMo = !world.state.slowMo;
      world.state.message = world.state.slowMo ? 'Slow motion: time runs at 0.25x. L restores full speed.' : 'Full speed.';
    } else if (button.id === 'step-once') {
      world.stepOnce();
      world.state.message = 'Stepped one frame.';
    } else if (button.id === 'save-build') {
      world.saveConstruction();
    } else if (button.id === 'load-build') {
      world.loadConstruction();
    } else if (button.id === 'undo') {
      world.undo();
    } else if (button.id === 'redo') {
      world.redo();
    } else if (button.id === 'reset-scene') {
      world.resetScene(world.state.challengeId);
    } else if (button.id === 'next-challenge') {
      nextChallenge();
    } else if (button.id === 'tpl-bridge') {
      world.buildTemplate('bridge');
    } else if (button.id === 'tpl-tower') {
      world.buildTemplate('tower');
    } else if (button.id === 'tpl-cart') {
      world.buildTemplate('cart');
    } else if (button.id === 'toggle-mute') {
      audio.toggleMute();
      world.state.message = audio.muted() ? 'Sound off.' : 'Sound on.';
    } else if (button.id === 'toggle-help') {
      world.state.showHelp = !world.state.showHelp;
    }
  }

  function handlePauseButton(x, y) {
    for (const b of pauseButtons()) {
      if (x < b.x || x > b.x + b.w || y < b.y || y > b.y + b.h) continue;
      audio.click();
      if (b.id === 'resume') world.state.paused = false;
      else if (b.id === 'restart') { world.resetScene(world.state.challengeId); world.state.paused = false; }
      else if (b.id === 'next') { nextChallenge(); world.state.paused = false; }
      return true;
    }
    return false;
  }

  let panLast = null;

  function yardClick(x, y, shift = false) {
    audio.unlock();
    const st = world.state;
    if (x < PANEL_W + 6 || y < TOP_H + 28) return;
    if (st.selectedTool === 'build') {
      const body = world.place(st.selectedPart, snap(x), snap(y), st.placeAngle);
      if (body) {
        audio.place();
        st.selectedBodyId = body.id;
        st.message = `${st.selectedPart} placed. ${st.bodies.length} parts in the yard.`;
      }
    } else if (st.selectedTool === 'grab') {
      if (shift) {
        // Shift+drag draws a multi-select box.
        st.selectBox = { x1: x, y1: y, x2: x, y2: y };
        return;
      }
      if (world.grabAt(x, y)) {
        world.selectAt(x, y);
        st.message = st.grabGroup ? 'Group grabbed. Drag to move together.' : 'Grabbed. Drag to move, flick to throw.';
      } else {
        // Dragging empty yard pans the camera.
        panLast = { x, y };
        st.selectedBodyId = -1;
        st.selection = [];
      }
    } else if (st.selectedTool === 'scale') {
      if (world.scaleAt(x, y, shift ? 0.87 : 1.15)) audio.click();
    } else if (st.selectedTool === 'rotate') {
      if (world.rotateAt(x, y, shift ? -1 : 1)) audio.click();
    } else if (st.selectedTool === 'duplicate') {
      if (world.duplicateAt(x, y)) audio.place();
    } else if (st.selectedTool === 'erase') {
      if (world.eraseAt(x, y)) audio.thud(0.4);
    } else {
      if (world.linkAt(x, y)) audio.click();
    }
  }

  function handleActions() {
    for (const action of input.takeActions()) {
      if (action.type === 'pointer-move') {
        pointer = { x: action.x, y: action.y };
        // Hover tooltips: the message strip explains the button under the cursor.
        const hover = hitButton(action.x, action.y);
        const hoverId = hover ? `${hover.kind}:${hover.id}` : '';
        if (hoverId !== lastHoverId) {
          lastHoverId = hoverId;
          if (hover) {
            const part = PARTS.find((p) => p.id === hover.id);
            const tool = TOOLS.find((t) => t.id === hover.id);
            if (part) world.state.message = `${part.name} — ${part.hint} · ${part.cost} mk`;
            else if (tool) world.state.message = `${tool.name} — ${tool.hint}`;
          }
        }
        if (world.state.selectBox) {
          world.state.selectBox.x2 = action.x;
          world.state.selectBox.y2 = action.y;
        } else if (world.state.grab >= 0 || world.state.grabGroup) {
          world.state.grabX = action.x;
          world.state.grabY = action.y;
        } else if (panLast) {
          renderer.panBy(action.x - panLast.x, action.y - panLast.y);
          panLast = { x: action.x, y: action.y };
        }
      } else if (action.type === 'pointer-down') {
        pointer = { x: action.x, y: action.y };
        if (world.state.showHelp) { world.state.showHelp = false; continue; }
        if (world.state.showLevels) {
          const row = levelRows().find((r) => action.x >= r.x && action.x <= r.x + r.w && action.y >= r.y && action.y <= r.y + r.h);
          if (row) { world.resetScene(row.id); audio.click(); }
          world.state.showLevels = false;
          continue;
        }
        // Clicking the challenge title in the HUD opens the level select.
        if (action.x >= 250 && action.x <= 560 && action.y <= 44) { world.state.showLevels = true; continue; }
        if (world.state.paused && handlePauseButton(action.x, action.y)) continue;
        const button = hitButton(action.x, action.y);
        if (button) handleButton(button);
        else if (action.button === 2) world.eraseAt(action.x, action.y);
        else yardClick(action.x, action.y, action.shift);
      } else if (action.type === 'pointer-up') {
        if (world.state.selectBox) {
          const b = world.state.selectBox;
          world.selectBox(b.x1, b.y1, b.x2, b.y2);
        }
        world.state.grab = -1;
        world.state.grabGroup = null;
        panLast = null;
      } else if (action.type === 'erase-selected') {
        if (world.eraseSelected()) audio.thud(0.4);
      } else if (action.type === 'zoom') {
        renderer.zoomBy(action.dir > 0 ? 1.12 : 1 / 1.12, action.x, action.y);
      } else if (action.type === 'step-once') {
        world.stepOnce();
        world.state.message = 'Stepped one frame.';
      } else if (action.type === 'toggle-follow') {
        renderer.view.follow = !renderer.view.follow;
        world.state.message = renderer.view.follow ? 'Camera follows the cargo. V releases it.' : 'Camera free. Drag empty yard to pan, wheel to zoom.';
      } else if (action.type === 'part') {
        world.state.selectedPart = action.id;
        world.state.selectedTool = 'build';
        audio.unlock();
      } else if (action.type === 'tool') {
        world.state.selectedTool = action.id;
        world.state.linkFirst = -1;
        audio.unlock();
      } else if (action.type === 'toggle-play') {
        world.state.buildMode = !world.state.buildMode;
        audio.unlock();
      } else if (action.type === 'toggle-pause') {
        world.state.paused = !world.state.paused;
      } else if (action.type === 'rotate') {
        world.state.placeAngle += action.dir * (Math.PI / 12);
      } else if (action.type === 'crane-hook') {
        world.toggleCraneHook();
        audio.click();
      } else if (action.type === 'reset-scene') {
        world.resetScene(world.state.challengeId);
      } else if (action.type === 'next-challenge') {
        nextChallenge();
      } else if (action.type === 'toggle-snap') {
        world.state.snap = !world.state.snap;
        world.state.message = world.state.snap ? 'Grid snap on.' : 'Grid snap off.';
      } else if (action.type === 'toggle-slow') {
        world.state.slowMo = !world.state.slowMo;
        world.state.message = world.state.slowMo ? 'Slow motion: time runs at 0.25x. L restores full speed.' : 'Full speed.';
        audio.unlock();
      } else if (action.type === 'undo') {
        world.undo();
        audio.unlock();
      } else if (action.type === 'redo') {
        world.redo();
        audio.unlock();
      } else if (action.type === 'gravity') {
        world.state.gravityScale = Math.min(2, Math.max(0.2, world.state.gravityScale + action.dir * 0.25));
        world.state.message = `Gravity ${world.state.gravityScale.toFixed(2)}x.`;
      } else if (action.type === 'wind') {
        world.state.wind = Math.min(120, Math.max(-120, world.state.wind + action.dir * 30));
        world.state.message = `Wind ${world.state.wind >= 0 ? '+' : ''}${Math.round(world.state.wind)}.`;
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (frameDt > 0) world.state.fps = world.state.fps * 0.92 + (1 / Math.max(frameDt, 0.001)) * 0.08;
    handleActions();
    // Slow motion scales simulated time (and the crane) to a quarter speed.
    const simDt = frameDt * (world.state.slowMo ? 0.25 : 1);
    accumulator += simDt;
    // Crane travel and hoist from held keys, applied once per frame.
    const travel = input.craneTravel();
    const hoist = input.craneHoist();
    if (travel !== 0) {
      world.state.crane.x = Math.min(FIELD.width - 40, Math.max(PANEL_W + 40, world.state.crane.x + travel * 280 * simDt));
    }
    if (hoist !== 0) {
      world.state.crane.rope = Math.min(420, Math.max(70, world.state.crane.rope + hoist * 220 * simDt));
      for (const link of world.physics.constraints) {
        if ((link.a === world.state.crane.anchor && link.b === world.state.crane.hook)
          || (link.b === world.state.crane.anchor && link.a === world.state.crane.hook)) {
          link.rest = world.state.crane.rope;
        }
      }
    }
    let events = 0;
    while (accumulator >= STEP) {
      events |= world.step(STEP);
      accumulator -= STEP;
    }
    if (events & EVENT_BOOM) audio.boom();
    if ((events & EVENT_SPLASH) && now - lastSplashAt > 400) {
      audio.splash();
      lastSplashAt = now;
    }
    if (events & EVENT_WIN) audio.win();
    if (events & EVENT_SNAP) audio.snap();
    if (events & EVENT_CREAK) audio.creak();
    if (events & EVENT_CLANK) audio.clank();
    // Follow camera: keep the cargo centred while V is on.
    if (renderer.view.follow) {
      const cargo = world.cargoBody();
      if (cargo) {
        let cx = 0;
        let cy = 0;
        for (const id of cargo.particles) {
          cx += world.physics.particles[id].x;
          cy += world.physics.particles[id].y;
        }
        renderer.view.cx += (cx / cargo.particles.length - renderer.view.cx) * 0.08;
        renderer.view.cy += (cy / cargo.particles.length - renderer.view.cy) * 0.08;
        renderer.applyView();
      }
    }
    announce(world.state.message);
    renderer.draw(world, pointer);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) world.state.paused = true;
  });

  announce('CHAOS ENGINE. Pick a part, click the yard to build.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
