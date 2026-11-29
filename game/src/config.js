// CHAOS ENGINE tuning: every number, colour and challenge in one place.
// The playfield is a fixed 1280x720 logical harbour; the renderer scales it
// to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, pierY: 612, waterY: 668 };

/** Fixed simulation step (60 Hz) and the substeps that keep stacks stable. */
export const STEP = 1 / 60;
export const SUBSTEPS = 2;
export const ITERATIONS = 4;

/** Gravity in px/s^2; heavy enough that steel feels heavy, light enough to stack. */
export const GRAVITY = 980;

/** How far a placed part may drift before the world trims it (keeps the sim fair). */
export const MAX_BODIES = 140;

/** The twelve spawnable parts, in toolbar order. Sizes are logical pixels.
 *  cost is the budget price in mk, shown in the HUD as you build. */
export const PARTS = [
  { id: 'crate', name: 'Crate', key: '1', w: 44, h: 44, mass: 2.2, cost: 10, hint: 'Stackable wooden box; floats' },
  { id: 'metalcrate', name: 'Steel', key: '2', w: 44, h: 44, mass: 6.0, cost: 24, hint: 'Heavy metal crate; sinks' },
  { id: 'plank', name: 'Plank', key: '3', w: 120, h: 14, mass: 1.4, cost: 15, hint: 'Long board for bridges' },
  { id: 'beam', name: 'Beam', key: '4', w: 150, h: 16, mass: 4.5, cost: 30, hint: 'Heavy steel girder' },
  { id: 'wheel', name: 'Wheel', key: '5', w: 34, h: 34, mass: 1.1, cost: 12, hint: 'Rolls; weld it to a cart' },
  { id: 'motor', name: 'Motor', key: '6', w: 36, h: 36, mass: 1.4, cost: 32, hint: 'Driven wheel; R sets direction' },
  { id: 'ball', name: 'Ball', key: '7', w: 40, h: 40, mass: 6.0, cost: 20, hint: 'Wrecking ball' },
  { id: 'bouncy', name: 'Bounce', key: '8', w: 36, h: 36, mass: 0.8, cost: 14, hint: 'Very bouncy ball; floats' },
  { id: 'barrel', name: 'TNT', key: '9', w: 34, h: 44, mass: 1.8, cost: 18, hint: 'Explodes; chains to neighbours' },
  { id: 'rocket', name: 'Rocket', key: '0', w: 26, h: 58, mass: 1.6, cost: 35, hint: 'Thrusts along its nose' },
  { id: 'balloon', name: 'Balloon', key: '', w: 38, h: 48, mass: 0.35, cost: 22, hint: 'Lifts what it is tied to' },
  { id: 'fan', name: 'Fan', key: '', w: 40, h: 52, mass: 5.0, cost: 28, hint: 'Blows wind in its facing direction' },
  { id: 'platform', name: 'Lift', key: '', w: 120, h: 14, mass: 50, cost: 40, hint: 'Moving platform: rides side to side on its rail' },
];

/** Budget price of one part kind, in mk. */
export function partCost(kind) {
  return PARTS.find((p) => p.id === kind)?.cost ?? 10;
}

/** The nine tools, in toolbar order after the parts. */
export const TOOLS = [
  { id: 'build', name: 'Build', key: 'B', hint: 'Click to place the selected part' },
  { id: 'grab', name: 'Grab', key: 'G', hint: 'Drag parts; flick to throw; drag empty yard to pan' },
  { id: 'weld', name: 'Weld', key: 'W', hint: 'Click two parts to weld them rigid (angle locked)' },
  { id: 'hinge', name: 'Hinge', key: 'H', hint: 'Click two parts to hinge them (free rotation)' },
  { id: 'rope', name: 'Rope', key: 'T', hint: 'Click two parts to tie a rope' },
  { id: 'spring', name: 'Spring', key: 'Y', hint: 'Click two parts to fit a spring' },
  { id: 'rotate', name: 'Rotate', key: 'O', hint: 'Click a part to rotate it 15 degrees' },
  { id: 'duplicate', name: 'Copy', key: 'K', hint: 'Click a part to duplicate it' },
  { id: 'scale', name: 'Scale', key: 'J', hint: 'Click a part to grow it; Shift-click to shrink' },
  { id: 'erase', name: 'Erase', key: 'X', hint: 'Click a part to remove it' },
];

/** Nine scored challenges plus free build. Each check lives in world.js. */
export const CHALLENGES = [
  { id: 'bridge', name: 'Bridge the Channel', goal: 'Lay a deck across the gap so the crate can rest on it' },
  { id: 'topple', name: 'Topple the Silo', goal: 'Knock every silo crate below the pier line' },
  { id: 'rocketcart', name: 'Rocket Cart to Pier', goal: 'Fly or drive the cargo crate into the green zone' },
  { id: 'lift', name: 'Balloon Lift', goal: 'Lift the cargo crate above the harbour line' },
  { id: 'stack', name: 'Crane Stack Five', goal: 'Stack five crates high on the marked pad' },
  { id: 'chain', name: 'Demolition Chain', goal: 'Set off three TNT barrels in one chain' },
  { id: 'cranecargo', name: 'Cargo Crane', goal: 'Crane the cargo crate into the green zone (A/D, arrows, F)' },
  { id: 'floatcargo', name: 'Floating Cargo', goal: 'Float the cargo across the channel into the green zone' },
  { id: 'launcher', name: 'Mechanical Launcher', goal: 'Launch the wrecking ball into the green zone' },
];

/** Harbour-at-dusk palette. Materials carry their own colours in render.js. */
export const PALETTE = {
  backdrop: '#0d1526',
  skyTop: '#2a2350',
  skyMid: '#7a4470',
  skyLow: '#f2a65e',
  sun: '#ffe3a8',
  water: '#274a72',
  waterHi: '#5aa0c8',
  pier: '#5a4a3c',
  pierTop: '#8a7558',
  steel: '#8fa3b8',
  text: '#f2f5f9',
  muted: '#a8b8cc',
  accent: '#ffb347',
  good: '#5ad68a',
  danger: '#ff6b5e',
  panel: '#16233d',
  panelEdge: '#2c4a73',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where stars and the best chain are kept between visits (this browser only). */
/** Budget par per challenge in mk: spend at or under it for thrift stars. */
export const BUDGET_PARS = {
  bridge: 90, topple: 60, rocketcart: 120, lift: 80, stack: 110,
  chain: 90, cranecargo: 40, floatcargo: 70, launcher: 90,
};

export const SAVE_KEY = 'harbourworks.save.v1';
