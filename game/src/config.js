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

/** The eight spawnable parts, in toolbar order. Sizes are logical pixels.
 *  cost is the budget price in mk, shown in the HUD as you build. */
export const PARTS = [
  { id: 'crate', name: 'Crate', key: '1', w: 44, h: 44, mass: 2.2, cost: 10, hint: 'Stackable wooden box' },
  { id: 'plank', name: 'Plank', key: '2', w: 120, h: 14, mass: 1.4, cost: 15, hint: 'Long board for bridges' },
  { id: 'beam', name: 'Beam', key: '3', w: 150, h: 16, mass: 4.5, cost: 30, hint: 'Heavy steel girder' },
  { id: 'wheel', name: 'Wheel', key: '4', w: 34, h: 34, mass: 1.1, cost: 12, hint: 'Rolls; weld it to a cart' },
  { id: 'ball', name: 'Ball', key: '5', w: 40, h: 40, mass: 6.0, cost: 20, hint: 'Wrecking ball' },
  { id: 'barrel', name: 'TNT', key: '6', w: 34, h: 44, mass: 1.8, cost: 18, hint: 'Explodes; chains to neighbours' },
  { id: 'rocket', name: 'Rocket', key: '7', w: 26, h: 58, mass: 1.6, cost: 35, hint: 'Thrusts along its nose' },
  { id: 'balloon', name: 'Balloon', key: '8', w: 38, h: 48, mass: 0.35, cost: 22, hint: 'Lifts what it is tied to' },
];

/** Budget price of one part kind, in mk. */
export function partCost(kind) {
  return PARTS.find((p) => p.id === kind)?.cost ?? 10;
}

/** The six tools, in toolbar order after the parts. */
export const TOOLS = [
  { id: 'build', name: 'Build', key: 'B', hint: 'Click to place the selected part' },
  { id: 'grab', name: 'Grab', key: 'G', hint: 'Drag parts; flick to throw' },
  { id: 'weld', name: 'Weld', key: 'W', hint: 'Click two parts to weld them rigid' },
  { id: 'rope', name: 'Rope', key: 'T', hint: 'Click two parts to tie a rope' },
  { id: 'spring', name: 'Spring', key: 'Y', hint: 'Click two parts to fit a spring' },
  { id: 'erase', name: 'Erase', key: 'X', hint: 'Click a part to remove it' },
];

/** Six scored challenges plus free build. Each check lives in world.js. */
export const CHALLENGES = [
  { id: 'bridge', name: 'Bridge the Channel', goal: 'Lay a deck across the gap so the crate can rest on it' },
  { id: 'topple', name: 'Topple the Silo', goal: 'Knock every silo crate below the pier line' },
  { id: 'rocketcart', name: 'Rocket Cart to Pier', goal: 'Fly or drive the cargo crate into the green zone' },
  { id: 'lift', name: 'Balloon Lift', goal: 'Lift the cargo crate above the harbour line' },
  { id: 'stack', name: 'Crane Stack Five', goal: 'Stack five crates high on the marked pad' },
  { id: 'chain', name: 'Demolition Chain', goal: 'Set off three TNT barrels in one chain' },
];

/** Harbour-at-dusk palette. Materials carry their own colours in render.js. */
export const PALETTE = {
  backdrop: '#0d1526',
  skyTop: '#1d2f52',
  skyMid: '#3a5a8c',
  skyLow: '#e8a56b',
  sun: '#ffd9a0',
  water: '#1b4a6b',
  waterHi: '#2e7aa8',
  pier: '#4a4238',
  pierTop: '#6b5f4d',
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
export const SAVE_KEY = 'harbourworks.save.v1';
