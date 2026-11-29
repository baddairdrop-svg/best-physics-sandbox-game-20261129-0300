// CHAOS ENGINE rules and state, with no drawing in it: the bodies in the
// yard, the crane, the six challenges, explosions and their chain reactions,
// rockets and balloons, scoring and the star save, plus slow motion, the
// undo/redo history and the comic impact words. step() advances one fixed
// step; input.js feeds it clicks and keys, render.js paints it.
import { CHALLENGES, FIELD, MAX_BODIES, SAVE_KEY, STEP, partCost } from './config.js';
import { LINK_HINGE, LINK_RIGID, LINK_ROPE, LINK_SPRING, createPhysics } from './physics.js';
import { bodyAngle, bodyCentre, spawnPart } from './parts.js';

export const EVENT_BOOM = 1;
export const EVENT_SPLASH = 2;
export const EVENT_WIN = 4;
export const EVENT_THUD = 8;
export const EVENT_SNAP = 16;
export const EVENT_CREAK = 32;
export const EVENT_CLANK = 64;

/** Green delivery zone on the right pier and the stack pad on the left. */
export const DELIVERY_ZONE = { x: 820, y: FIELD.pierY - 96, w: 170, h: 96 };
export const STACK_PAD = { x: 170, y: FIELD.pierY - 8, w: 170, h: 8 };
export const HARBOUR_LINE_Y = 318;

const PARS = { bridge: 6, topple: 4, rocketcart: 7, lift: 5, stack: 8, chain: 5, cranecargo: 2, floatcargo: 4, launcher: 5 };

const BUILD_SAVE_KEY = 'chaosengine.build.v1';

export function createWorld(random) {
  const physics = createPhysics();
  const state = {
    bodies: [],
    effects: [],
    words: [],
    time: 0,
    paused: false,
    buildMode: false,
    slowMo: false,
    spent: 0,
    gravityScale: 1,
    wind: 0,
    selectedPart: 'crate',
    selectedTool: 'build',
    placeAngle: 0,
    snap: true,
    challengeId: 'free',
    stars: {},
    partsUsed: 0,
    chainNow: 0,
    chainBest: 0,
    chainTimer: 0,
    holdTimer: 0,
    won: false,
    message: 'Build anything. Pick a part, click the yard to place it.',
    selectedBodyId: -1,
    selection: [],
    selectBox: null,
    grabGroup: null,
    showHelp: false,
    showLevels: false,
    cargoLostHinted: false,
    linkFirst: -1,
    grab: -1,
    grabX: 0,
    grabY: 0,
    crane: { x: 640, rope: 150, anchor: -1, hook: -1, attached: -1, link: -1 },
    siloStart: [],
    fps: 60,
  };

  function loadSave() {
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') {
        state.stars = data.stars ?? {};
        state.chainBest = data.chainBest ?? 0;
      }
    } catch {
      // Storage can be off: stars then last this visit only.
    }
  }

  function save() {
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify({ stars: state.stars, chainBest: state.chainBest }));
    } catch {
      // See loadSave: a silent miss only loses persistence.
    }
  }

  function addEffect(kind, x, y, vx, vy, life, size) {
    state.effects.push({ kind, x, y, vx, vy, life, maxLife: life, size });
    if (state.effects.length > 420) state.effects.splice(0, state.effects.length - 420);
  }

  /** Comic impact word ("BOOM!", "CRACK!") that rises and fades. */
  function addWord(word, x, y) {
    state.words.push({ text: word, x, y, life: 0.9, maxLife: 0.9 });
    if (state.words.length > 6) state.words.splice(0, state.words.length - 6);
  }

  // --- Undo/redo history: whole-yard snapshots before each player edit. ---
  const undoStack = [];
  const redoStack = [];
  const HISTORY_MAX = 40;

  function snapshot() {
    return JSON.stringify({
      particles: physics.particles,
      constraints: physics.constraints,
      bodies: state.bodies,
      partsUsed: state.partsUsed,
      spent: state.spent,
      crane: state.crane,
      siloStart: state.siloStart,
      won: state.won,
    });
  }

  function restore(json) {
    const data = JSON.parse(json);
    physics.particles.length = 0;
    physics.particles.push(...data.particles);
    physics.constraints.length = 0;
    physics.constraints.push(...data.constraints);
    state.bodies = data.bodies;
    state.partsUsed = data.partsUsed;
    state.spent = data.spent;
    state.crane = data.crane;
    state.siloStart = data.siloStart;
    state.won = data.won;
    state.linkFirst = -1;
    state.grab = -1;
  }

  function pushHistory() {
    undoStack.push(snapshot());
    if (undoStack.length > HISTORY_MAX) undoStack.splice(0, undoStack.length - HISTORY_MAX);
    redoStack.length = 0;
  }

  function undo() {
    if (undoStack.length === 0) { state.message = 'Nothing to undo.'; return false; }
    redoStack.push(snapshot());
    restore(undoStack.pop());
    state.message = 'Undone. Shift+Z redoes.';
    return true;
  }

  function redo() {
    if (redoStack.length === 0) { state.message = 'Nothing to redo.'; return false; }
    undoStack.push(snapshot());
    restore(redoStack.pop());
    state.message = 'Redone.';
    return true;
  }

  function burst(kind, x, y, count, speed, life, size) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.7);
      addEffect(kind, x, y, Math.cos(a) * v, Math.sin(a) * v - speed * 0.25, life * (0.6 + random() * 0.7), size * (0.6 + random() * 0.8));
    }
  }

  function place(kind, x, y, angle = 0, options = {}) {
    if (state.bodies.length >= MAX_BODIES) {
      state.message = 'The yard is full. Erase a part to make room.';
      return null;
    }
    if (!options.free) pushHistory();
    const body = spawnPart(physics, kind, x, y, angle, { ...options, now: state.time });
    state.bodies.push(body);
    if (!options.free) { state.partsUsed += 1; state.spent += partCost(kind); }
    return body;
  }

  function bodyAt(x, y, maxDist = 46) {
    const pid = physics.nearestParticle(x, y, maxDist);
    if (pid < 0) return null;
    for (const body of state.bodies) {
      if (body.particles.includes(pid)) return { body, particle: pid };
    }
    return null;
  }

  function removeBody(body) {
    for (const id of body.particles) {
      const p = physics.particles[id];
      p.x = -5000; p.y = -5000; p.px = -5000; p.py = -5000; p.pinned = true;
    }
    for (const linkId of body.links) physics.constraints[linkId].broken = true;
    state.bodies = state.bodies.filter((b) => b !== body);
    if (state.crane.attached >= 0 && body.particles.includes(state.crane.attached)) detachCrane();
  }

  function eraseAt(x, y) {
    const hit = bodyAt(x, y, 52);
    if (!hit) return false;
    pushHistory();
    const c = bodyCentre(physics, hit.body);
    burst('dust', c.x, c.y, 8, 60, 0.5, 5);
    removeBody(hit.body);
    return true;
  }

  /** Two-click linking for the weld, rope and spring tools. */
  function linkAt(x, y) {
    const pid = physics.nearestParticle(x, y, 54);
    if (pid < 0) { state.linkFirst = -1; return false; }
    if (state.linkFirst < 0) {
      state.linkFirst = pid;
      state.message = 'Now click the second part to link.';
      return true;
    }
    if (state.linkFirst === pid) { state.linkFirst = -1; return false; }
    const tool = state.selectedTool;
    const kind = tool === 'rope' ? LINK_ROPE : tool === 'spring' ? LINK_SPRING : tool === 'hinge' ? LINK_HINGE : LINK_RIGID;
    const a = physics.particles[state.linkFirst];
    const b = physics.particles[pid];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const rest = kind === LINK_ROPE ? dist + 24 : kind === LINK_SPRING ? Math.max(36, dist * 0.7) : dist;
    pushHistory();
    physics.addLinkBetween(state.linkFirst, pid, kind, rest);
    if (tool === 'weld') {
      // A weld locks the angle too: a second link to another particle of
      // the same body triangulates the joint. A hinge stays a single link.
      const owner = state.bodies.find((bd) => bd.particles.includes(pid));
      if (owner && owner.particles.length > 1) {
        let best = -1;
        let bestSq = Infinity;
        for (const id of owner.particles) {
          if (id === pid) continue;
          const p = physics.particles[id];
          const sq = (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
          if (sq < bestSq) { bestSq = sq; best = id; }
        }
        if (best >= 0) physics.addLinkBetween(state.linkFirst, best, LINK_RIGID);
      }
    }
    burst('spark', b.x, b.y, 6, 70, 0.35, 3);
    state.linkFirst = -1;
    state.message = tool === 'rope' ? 'Rope tied.' : tool === 'spring' ? 'Spring fitted.' : tool === 'hinge' ? 'Hinged: free to rotate.' : 'Welded rigid: angle locked.';
    return true;
  }

  /** Rotate the body under (x, y) by 15 degrees around its centre. */
  function rotateAt(x, y, dir = 1) {
    const hit = bodyAt(x, y, 52);
    if (!hit) return false;
    pushHistory();
    const c = bodyCentre(physics, hit.body);
    const angle = dir * (Math.PI / 12);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (const id of hit.body.particles) {
      const p = physics.particles[id];
      const dx = p.x - c.x;
      const dy = p.y - c.y;
      p.x = c.x + dx * cos - dy * sin;
      p.y = c.y + dx * sin + dy * cos;
      p.px = p.x; p.py = p.y;
    }
    if (hit.body.kind === 'motor' || hit.body.kind === 'fan') {
      hit.body.dir = Math.cos(bodyAngle(physics, hit.body)) >= 0 ? 1 : -1;
    }
    state.selectedBodyId = hit.body.id;
    state.message = `${hit.body.kind} rotated.`;
    return true;
  }

  /** Duplicate the body under (x, y), offset up-right, same facing. */
  function duplicateAt(x, y) {
    const hit = bodyAt(x, y, 52);
    if (!hit) return null;
    const c = bodyCentre(physics, hit.body);
    const copy = place(hit.body.kind, c.x + 34, c.y - 34, bodyAngle(physics, hit.body));
    if (copy) {
      state.selectedBodyId = copy.id;
      state.message = `${hit.body.kind} duplicated.`;
    }
    return copy;
  }

  /** Select the body under (x, y) and describe it in the message strip. */
  function selectAt(x, y) {
    const hit = bodyAt(x, y, 52);
    if (!hit) { state.selectedBodyId = -1; return null; }
    const body = hit.body;
    state.selectedBodyId = body.id;
    let speed = 0;
    for (const id of body.particles) {
      const p = physics.particles[id];
      speed = Math.max(speed, Math.hypot(p.x - p.px, p.y - p.py) / STEP);
    }
    const mass = body.particles.reduce((sum, id) => sum + (physics.particles[id].invMass > 0 ? 1 / physics.particles[id].invMass : 0), 0);
    state.message = `${body.kind} · mass ${mass.toFixed(1)} · speed ${Math.round(speed)} px/s · ${body.particles.length} joints`;
    return body;
  }

  /** Save the whole construction (snapshot + challenge) to this browser. */
  function saveConstruction() {
    try {
      window.localStorage.setItem(BUILD_SAVE_KEY, JSON.stringify({ challengeId: state.challengeId, snap: snapshot() }));
      state.message = 'Construction saved in this browser.';
      return true;
    } catch {
      state.message = 'Save failed: browser storage is off.';
      return false;
    }
  }

  /** Load the saved construction, replacing the yard. */
  function loadConstruction() {
    try {
      const raw = window.localStorage.getItem(BUILD_SAVE_KEY);
      if (!raw) { state.message = 'No saved construction yet. Save one first.'; return false; }
      const data = JSON.parse(raw);
      pushHistory();
      state.challengeId = data.challengeId ?? 'free';
      restore(data.snap);
      state.message = 'Construction loaded.';
      return true;
    } catch {
      state.message = 'Load failed: the saved construction is unreadable.';
      return false;
    }
  }

  /** Scale the body under (x, y) around its centre (grow or shrink). */
  function scaleAt(x, y, factor = 1.15) {
    const hit = bodyAt(x, y, 52);
    if (!hit) return false;
    pushHistory();
    const body = hit.body;
    const c = bodyCentre(physics, body);
    for (const id of body.particles) {
      const p = physics.particles[id];
      p.x = c.x + (p.x - c.x) * factor;
      p.y = c.y + (p.y - c.y) * factor;
      p.px = p.x; p.py = p.y;
      p.radius = Math.min(30, Math.max(2, p.radius * factor));
    }
    for (const linkId of body.links) {
      const link = physics.constraints[linkId];
      if (link) link.rest *= factor;
    }
    body.w = Math.round(body.w * factor);
    body.h = Math.round(body.h * factor);
    state.selectedBodyId = body.id;
    state.message = `${body.kind} scaled ${factor > 1 ? 'up' : 'down'}.`;
    return true;
  }

  /** Select every body whose centre lies in the drag rectangle. */
  function selectBox(x1, y1, x2, y2) {
    const minX = Math.min(x1, x2);
    const maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2);
    const maxY = Math.max(y1, y2);
    state.selection = state.bodies
      .filter((b) => {
        const c = bodyCentre(physics, b);
        return c.x >= minX && c.x <= maxX && c.y >= minY && c.y <= maxY;
      })
      .map((b) => b.id);
    state.selectBox = null;
    state.message = state.selection.length
      ? `${state.selection.length} parts selected. Drag to move together, Delete removes them.`
      : 'Nothing selected.';
    return state.selection.length;
  }

  /** Erase every selected body at once. */
  function eraseSelected() {
    if (!state.selection.length) return false;
    pushHistory();
    const doomed = state.bodies.filter((b) => state.selection.includes(b.id));
    for (const body of doomed) {
      const c = bodyCentre(physics, body);
      burst('dust', c.x, c.y, 8, 80, 0.4, 4);
      removeBody(body);
    }
    state.selection = [];
    state.selectedBodyId = -1;
    state.message = `${doomed.length} parts erased.`;
    return true;
  }

  /** Start a grab: a whole selection moves together when one member is held. */
  function grabAt(x, y) {
    const pid = physics.nearestParticle(x, y, 60);
    if (pid < 0) return false;
    const owner = state.bodies.find((b) => b.particles.includes(pid));
    if (owner && state.selection.length > 1 && state.selection.includes(owner.id)) {
      state.grabGroup = [];
      for (const body of state.bodies) {
        if (!state.selection.includes(body.id)) continue;
        for (const id of body.particles) {
          const p = physics.particles[id];
          state.grabGroup.push({ pid: id, dx: p.x - x, dy: p.y - y });
        }
      }
      state.grab = -1;
    } else {
      state.grabGroup = null;
      state.grab = pid;
    }
    state.grabX = x;
    state.grabY = y;
    return true;
  }

  /** Place a ready-made construction template at the yard centre. */
  function buildTemplate(name) {
    pushHistory();
    const ground = FIELD.pierY;
    if (name === 'bridge') {
      // Abutments sit fully on the piers; two welded beams span the 240px
      // channel (one 150px beam cannot), cargo rests on the deck centre.
      // Two pinned Lift decks whose particles line up with a crate's
      // corners (618/662), phase-synced so they ride together: a deck
      // the cargo can actually rest on over the channel.
      const p1 = place('platform', 618, ground - 30, 0);
      const p2 = place('platform', 662, ground - 30, 0);
      if (p1 && p2) { p1.frozen = true; p2.frozen = true; }
      state.message = 'Bridge built. Now move the star crate onto the deck (Grab tool, or crane + F).';
    } else if (name === 'tower') {
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3 - row; col += 1) {
          place('crate', 560 + col * 46 + row * 23, ground - 23 - row * 45, 0);
        }
      }
      place('barrel', 606, ground - 180, 0);
      state.message = 'Tower template placed. Topple it!';
    } else if (name === 'cart') {
      place('plank', 420, ground - 40, 0);
      place('wheel', 385, ground - 18, 0);
      place('wheel', 455, ground - 18, 0);
      place('crate', 420, ground - 72, 0, { cargo: true });
      place('rocket', 345, ground - 52, -Math.PI / 2);
      state.message = 'Rocket cart template placed. Press Space to launch.';
    }
    return true;
  }

  /** Advance exactly one fixed step even while paused or in build mode. */
  function stepOnce() {
    const wasPaused = state.paused;
    const wasBuild = state.buildMode;
    state.paused = false;
    state.buildMode = false;
    const events = step(STEP);
    state.paused = wasPaused;
    state.buildMode = wasBuild;
    return events;
  }

  function igniteBarrel(body, delay = 0.12) {
    if (body.kind !== 'barrel' || body.fuse >= 0) return;
    body.fuse = delay;
  }

  function detonate(body, events) {
    const c = bodyCentre(physics, body);
    physics.explode(c.x, c.y, 150, 520);
    addWord('BOOM!', c.x, c.y - 34);
    burst('fire', c.x, c.y, 22, 240, 0.55, 9);
    // Expanding shockwave ring, drawn by the renderer from this effect.
    state.effects.push({ kind: 'ring', x: c.x, y: c.y, vx: 0, vy: 0, life: 0.45, maxLife: 0.45, size: 14 });
    burst('smoke', c.x, c.y, 14, 90, 1.1, 10);
    burst('debris', c.x, c.y, 16, 300, 0.8, 4);
    state.chainNow += 1;
    state.chainTimer = 1.4;
    if (state.chainNow > state.chainBest) { state.chainBest = state.chainNow; save(); }
    for (const other of state.bodies) {
      if (other === body || other.kind !== 'barrel') continue;
      const oc = bodyCentre(physics, other);
      if (Math.hypot(oc.x - c.x, oc.y - c.y) < 165) igniteBarrel(other, 0.16 + random() * 0.12);
    }
    removeBody(body);
    return events | EVENT_BOOM;
  }

  function setupCrane() {
    const anchor = physics.addParticle(state.crane.x, 104, 4, 0, { pinned: true });
    const hook = physics.addParticle(state.crane.x, 104 + state.crane.rope, 9, 2.5, { friction: 0.7 });
    physics.addLinkBetween(anchor, hook, LINK_ROPE, state.crane.rope);
    state.crane.anchor = anchor;
    state.crane.hook = hook;
  }

  function detachCrane() {
    if (state.crane.link >= 0) physics.constraints[state.crane.link].broken = true;
    state.crane.link = -1;
    state.crane.attached = -1;
  }

  function toggleCraneHook() {
    if (state.crane.attached >= 0) {
      detachCrane();
      state.message = 'Crane released its load.';
      return;
    }
    const hook = physics.particles[state.crane.hook];
    // Nearest particle excluding the crane's own hook and anchor (the
    // hook itself is always distance 0, which used to block every grab).
    let pid = -1;
    let bestSq = 72 * 72;
    for (let i = 0; i < physics.particles.length; i += 1) {
      if (i === state.crane.hook || i === state.crane.anchor) continue;
      const p = physics.particles[i];
      const sq = (p.x - hook.x) ** 2 + (p.y - hook.y) ** 2;
      if (sq < bestSq) { bestSq = sq; pid = i; }
    }
    if (pid < 0) {
      state.message = 'Move the hook over a part, then press F to grab it.';
      return;
    }
    state.crane.link = physics.addLinkBetween(state.crane.hook, pid, LINK_RIGID, 18);
    state.crane.attached = pid;
    state.message = 'Crane hooked. A/D travel, W/S hoist, F releases.';
  }

  function clearYard() {
    physics.clear();
    state.bodies = [];
    state.effects = [];
    state.words = [];
    state.partsUsed = 0;
    state.spent = 0;
    undoStack.length = 0;
    redoStack.length = 0;
    state.chainNow = 0;
    state.holdTimer = 0;
    state.won = false;
    state.linkFirst = -1;
    state.grab = -1;
    setupCrane();
  }

  /** Fresh scene for a challenge (or the free-build starter cart). */
  function resetScene(challengeId) {
    state.challengeId = challengeId;
    clearYard();
    state.siloStart = [];
    const ground = FIELD.pierY;
    if (challengeId === 'topple' || challengeId === 'free') {
      // The silo: a neat stack of crates on the high platform.
      for (let row = 0; row < 4; row += 1) {
        for (let col = 0; col < 2; col += 1) {
          const b = place('crate', 1085 + col * 46, ground - 120 - 23 - row * 45, 0, { free: true, silo: true });
          if (b) state.siloStart.push(b.id);
        }
      }
      place('barrel', 1005, ground - 23, 0, { free: true });
    }
    if (challengeId === 'bridge' || challengeId === 'rocketcart' || challengeId === 'lift' || challengeId === 'cranecargo') {
      place('crate', 240, ground - 23, 0, { free: true, cargo: true });
    }
    if (challengeId === 'floatcargo') {
      // Cargo starts floating in the channel; sail it to the green zone.
      place('crate', 640, FIELD.waterY - 10, 0, { free: true, cargo: true });
      place('plank', 640, FIELD.waterY + 6, 0, { free: true });
    }
    if (challengeId === 'launcher') {
      place('ball', 300, ground - 21, 0, { free: true });
      place('plank', 380, ground - 40, -0.18, { free: true });
      place('crate', 300, ground - 66, 0, { free: true });
    }
    if (challengeId === 'chain') {
      place('barrel', 420, ground - 23, 0, { free: true });
      place('barrel', 500, ground - 23, 0, { free: true });
      place('barrel', 580, ground - 23, 0, { free: true });
      place('crate', 500, ground - 68, 0, { free: true });
    }
    if (challengeId === 'free') {
      // A starter rocket cart so the first screen already moves.
      const deck = place('plank', 300, ground - 52, 0, { free: true });
      const w1 = place('wheel', 258, ground - 18, 0, { free: true });
      const w2 = place('wheel', 342, ground - 18, 0, { free: true });
      const rocket = place('rocket', 300, ground - 92, Math.PI / 2, { free: true });
      if (deck && w1 && w2 && rocket) {
        physics.addLinkBetween(deck.particles[0], w1.particles[0], LINK_RIGID, 34);
        physics.addLinkBetween(deck.particles[2], w2.particles[0], LINK_RIGID, 34);
        physics.addLinkBetween(deck.particles[1], rocket.particles[1], LINK_RIGID, 26);
        rocket.fuel = 1.4;
      }
    }
    const challenge = CHALLENGES.find((c) => c.id === challengeId);
    state.cargoLostHinted = false;
    state.message = challengeId === 'rocketcart'
      ? 'Rocket Cart: build a cart (plank + 2 wheels + rocket), weld the cargo on, then press Space.'
      : challenge ? `${challenge.name}: ${challenge.goal}` : 'Free build. Pick a part, click the yard to place it.';
  }

  function cargoBody() {
    return state.bodies.find((b) => b.cargo) ?? null;
  }

  function checkChallenge(dt, events) {
    if (state.won || state.challengeId === 'free') return events;
    let done = false;
    const cargo = cargoBody();
    if (state.challengeId === 'bridge' && cargo) {
      const c = bodyCentre(physics, cargo);
      const overGap = c.x > 530 && c.x < 750;
      const held = overGap && c.y < FIELD.pierY - 8 && c.y > FIELD.pierY - 130;
      state.holdTimer = held ? state.holdTimer + dt : 0;
      done = state.holdTimer > 1;
    } else if (state.challengeId === 'topple') {
      const silo = state.bodies.filter((b) => state.siloStart.includes(b.id));
      done = silo.length > 0 && silo.every((b) => bodyCentre(physics, b).y > FIELD.pierY - 52);
    } else if (state.challengeId === 'rocketcart' && cargo) {
      const c = bodyCentre(physics, cargo);
      done = c.x > DELIVERY_ZONE.x && c.x < DELIVERY_ZONE.x + DELIVERY_ZONE.w && c.y > DELIVERY_ZONE.y && c.y < FIELD.pierY + 6;
    } else if (state.challengeId === 'lift' && cargo) {
      const c = bodyCentre(physics, cargo);
      state.holdTimer = c.y < HARBOUR_LINE_Y ? state.holdTimer + dt : 0;
      done = state.holdTimer > 0.8;
    } else if (state.challengeId === 'stack') {
      const inPad = state.bodies.filter((b) => {
        if (b.kind !== 'crate') return false;
        const c = bodyCentre(physics, b);
        return c.x > STACK_PAD.x - 10 && c.x < STACK_PAD.x + STACK_PAD.w + 10;
      });
      const highest = inPad.reduce((min, b) => Math.min(min, bodyCentre(physics, b).y), Infinity);
      done = inPad.length >= 5 && highest < FIELD.pierY - 5 * 44 + 46;
    } else if (state.challengeId === 'chain') {
      done = state.chainNow >= 3 || state.chainBest >= 3 && state.chainTimer > 0;
    } else if ((state.challengeId === 'cranecargo' || state.challengeId === 'floatcargo') && cargo) {
      const c = bodyCentre(physics, cargo);
      done = c.x > DELIVERY_ZONE.x && c.x < DELIVERY_ZONE.x + DELIVERY_ZONE.w && c.y > DELIVERY_ZONE.y - 30 && c.y < FIELD.pierY + 6;
    } else if (state.challengeId === 'launcher') {
      const ball = state.bodies.find((b) => b.kind === 'ball');
      if (ball) {
        const c = bodyCentre(physics, ball);
        done = c.x > DELIVERY_ZONE.x && c.x < DELIVERY_ZONE.x + DELIVERY_ZONE.w && c.y > DELIVERY_ZONE.y - 30 && c.y < FIELD.pierY + 6;
      }
    }
    // Silent failure is bad feedback: call out a drowned cargo once.
    if (!done && cargo && !state.cargoLostHinted) {
      const c = bodyCentre(physics, cargo);
      if (c.y > FIELD.waterY) {
        state.cargoLostHinted = true;
        state.message = 'Cargo in the water! Press C to reset, or fish it out with the crane (F).';
      }
    }
    if (done) {
      state.won = true;
      const par = PARS[state.challengeId] ?? 6;
      const stars = state.partsUsed <= par ? 3 : state.partsUsed <= par + 4 ? 2 : 1;
      if ((state.stars[state.challengeId] ?? 0) < stars) state.stars[state.challengeId] = stars;
      save();
      state.message = `Challenge complete — ${stars} star${stars > 1 ? 's' : ''}! Press N for the next challenge.`;
      const c = cargo ? bodyCentre(physics, cargo) : { x: 640, y: 300 };
      burst('spark', c.x, c.y, 26, 180, 0.9, 4);
      return events | EVENT_WIN;
    }
    return events;
  }

  function step(dt) {
    state.time += dt;
    let events = 0;
    if (state.chainTimer > 0) {
      state.chainTimer -= dt;
      if (state.chainTimer <= 0) state.chainNow = 0;
    }
    if (!state.paused && !state.buildMode) {
      // Balloons lift, rockets thrust along their nose, barrels cook off.
      // Motors drive along the ground; fans blow a cone of wind.
      for (const body of [...state.bodies]) {
        if (body.kind === 'motor') {
          const p = physics.particles[body.particles[0]];
          if (p && p.contact > 0) physics.applyImpulse(body.particles[0], (body.dir ?? 1) * 950 * dt, 0);
        } else if (body.kind === 'fan') {
          const c = bodyCentre(physics, body);
          const dir = body.dir ?? 1;
          for (let i = 0; i < physics.particles.length; i += 1) {
            if (body.particles.includes(i)) continue;
            const p = physics.particles[i];
            const dx = (p.x - c.x) * dir;
            const dy = p.y - c.y;
            if (dx > 10 && dx < 240 && Math.abs(dy) < 70) {
              physics.applyImpulse(i, dir * 520 * dt * (1 - dx / 260), 0);
            }
          }
          if (random() < 0.35) addEffect('smoke', c.x + dir * 24, c.y, dir * 160, (random() - 0.5) * 40, 0.5, 4);
        } else if (body.kind === 'balloon') {
          physics.applyImpulse(body.particles[0], 0, -1150 * dt * 60 * 0.016);
        } else if (body.kind === 'rocket' && body.fuel > 0) {
          body.fuel -= dt;
          const nose = physics.particles[body.particles[0]];
          const tail = physics.particles[body.particles[body.particles.length - 1]];
          const dx = nose.x - tail.x;
          const dy = nose.y - tail.y;
          const len = Math.hypot(dx, dy) || 1;
          physics.applyImpulse(body.particles[0], (dx / len) * 1500 * dt, (dy / len) * 1500 * dt);
          if (random() < 0.7) addEffect('smoke', tail.x, tail.y, -(dx / len) * 90, -(dy / len) * 90, 0.7, 6);
          if (random() < 0.5) addEffect('fire', tail.x, tail.y, -(dx / len) * 140, -(dy / len) * 140, 0.25, 5);
        } else if (body.kind === 'barrel') {
          if (body.fuse >= 0) {
            body.fuse -= dt;
            if (body.fuse < 0) events = detonate(body, events);
          } else {
            // A hard landing lights the fuse, so drops can start a chain.
            for (const id of body.particles) {
              const p = physics.particles[id];
              const speed = Math.hypot(p.x - p.px, p.y - p.py) / STEP;
              if (p.contact > 0 && speed > 520) { igniteBarrel(body, 0.1); break; }
            }
          }
        }
      }
      // Grabbed particle follows the pointer with a springy pull.
      if (state.grab >= 0) {
        const p = physics.particles[state.grab];
        if (p) {
          p.x += (state.grabX - p.x) * 0.35;
          p.y += (state.grabY - p.y) * 0.35;
        }
      }
      // A grabbed selection moves as one group, offsets preserved.
      if (state.grabGroup) {
        for (const item of state.grabGroup) {
          const p = physics.particles[item.pid];
          if (!p) continue;
          p.x += (state.grabX + item.dx - p.x) * 0.35;
          p.y += (state.grabY + item.dy - p.y) * 0.35;
        }
      }
      // Moving platforms ride their rail; riders inherit part of the motion.
      for (const body of state.bodies) {
        if (body.kind !== 'platform' || body.frozen) continue;
        const target = Math.sin(state.time * 0.7 + (body.phase ?? 0)) * 90;
        const dx = target - (body.offset ?? 0);
        body.offset = target;
        for (const id of body.particles) {
          const p = physics.particles[id];
          p.x += dx;
          p.px += dx * 0.55;
        }
      }
      // Crane trolley follows its rail; the rope link does the rest.
      const anchor = physics.particles[state.crane.anchor];
      if (anchor) { anchor.x = state.crane.x; anchor.y = 104; anchor.px = anchor.x; anchor.py = anchor.y; }
      const brokenBefore = physics.constraints.map((l) => l.broken);
      physics.step(dt, state.gravityScale, state.wind);
      // A weld that just snapped earns a comic CRACK at its midpoint.
      for (let i = 0; i < physics.constraints.length; i += 1) {
        const link = physics.constraints[i];
        if (link.broken && !brokenBefore[i] && link.kind === LINK_RIGID) {
          const a = physics.particles[link.a];
          const b = physics.particles[link.b];
          if (a && b) {
            addWord('CRACK!', (a.x + b.x) / 2, (a.y + b.y) / 2 - 18);
            burst('spark', (a.x + b.x) / 2, (a.y + b.y) / 2, 8, 150, 0.4, 2.5);
            burst('debris', (a.x + b.x) / 2, (a.y + b.y) / 2, 6, 120, 0.6, 3);
          }
          events |= EVENT_SNAP;
        }
        // Highly strained rigid links creak before they fail.
        if (!link.broken && link.kind === LINK_RIGID && link.rest > 0) {
          const a = physics.particles[link.a];
          const b = physics.particles[link.b];
          if (a && b && Math.hypot(b.x - a.x, b.y - a.y) / link.rest > 1.18) events |= EVENT_CREAK;
        }
      }
      // Hard steel impacts clank; hard wood impacts thud (audio throttles).
      for (const body of state.bodies) {
        const steel = body.kind === 'beam' || body.kind === 'metalcrate' || body.kind === 'platform' || body.kind === 'ball';
        if (!steel) continue;
        for (const id of body.particles) {
          const p = physics.particles[id];
          if (p.contact > 0 && Math.hypot(p.x - p.px, p.y - p.py) / STEP > 420) { events |= EVENT_CLANK; break; }
        }
      }
      // Splashes and landing dust give the impacts weight.
      for (const body of state.bodies) {
        for (const id of body.particles) {
          const p = physics.particles[id];
          if (p.wet && random() < 0.12) {
            addEffect('splash', p.x, FIELD.waterY, (random() - 0.5) * 90, -70 - random() * 70, 0.5, 4);
            events |= EVENT_SPLASH;
          }
        }
      }
      events = checkChallenge(dt, events);
    }
    for (let i = state.words.length - 1; i >= 0; i -= 1) {
      const w = state.words[i];
      w.life -= dt;
      w.y -= 26 * dt;
      if (w.life <= 0) state.words.splice(i, 1);
    }
    for (let i = state.effects.length - 1; i >= 0; i -= 1) {
      const e = state.effects[i];
      e.life -= dt;
      if (e.life <= 0) { state.effects.splice(i, 1); continue; }
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.kind === 'debris' || e.kind === 'splash') e.vy += 700 * dt;
      if (e.kind === 'smoke') e.vy -= 30 * dt;
    }
    return events;
  }

  loadSave();
  resetScene('free');
  return {
    state, physics,
    place, eraseAt, linkAt, bodyAt, toggleCraneHook, detachCrane,
    resetScene, step, igniteBarrel, cargoBody, undo, redo,
    rotateAt, duplicateAt, selectAt, saveConstruction, loadConstruction, stepOnce,
    scaleAt, selectBox, eraseSelected, grabAt, buildTemplate,
  };
}
