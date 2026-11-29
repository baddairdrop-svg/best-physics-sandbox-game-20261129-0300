// Verlet physics core: particles, distance constraints and circle collisions.
// No drawing and no browser in here; world.js owns the game rules and
// render.js paints what this module simulates. Bodies (crates, planks,
// carts) are particle groups tied by constraints, which is what makes
// bridges wobble, towers topple and crane loads swing believably.
import { FIELD, GRAVITY, ITERATIONS, SUBSTEPS } from './config.js';

/** Constraint kinds: rigid holds its length, rope only caps it, spring eases.
 *  Hinge is a single-point joint: it holds distance but lets bodies rotate. */
export const LINK_RIGID = 'rigid';
export const LINK_ROPE = 'rope';
export const LINK_SPRING = 'spring';
export const LINK_HINGE = 'hinge';

export function createPhysics() {
  const particles = [];
  const constraints = [];
  const excludedPairs = new Set();

  /** Particles of one rigid body must not collide with each other. */
  function excludePair(a, b) {
    excludedPairs.add(a < b ? `${a}:${b}` : `${b}:${a}`);
  }
  // Static pier blocks the harbour is built on: left pier, right pier.
  // The channel between them is open water for the bridge challenge.
  const statics = [
    { x: -40, y: FIELD.pierY, w: 560, h: 140 },
    { x: 760, y: FIELD.pierY, w: 560, h: 140 },
    { x: 1020, y: FIELD.pierY - 120, w: 220, h: 120 },
  ];

  function addParticle(x, y, radius, mass, options = {}) {
    const particle = {
      x, y, px: x, py: y,
      radius,
      invMass: mass > 0 ? 1 / mass : 0,
      friction: options.friction ?? 0.82,
      restitution: options.restitution ?? 0.12,
      pinned: options.pinned ?? false,
      wet: false,
      contact: 0,
    };
    particles.push(particle);
    return particles.length - 1;
  }

  function addConstraint(a, b, kind = LINK_RIGID, stiffness = 1) {
    const pa = particles[a];
    const pb = particles[b];
    const rest = Math.hypot(pb.x - pa.x, pb.y - pa.y);
    constraints.push({ a, b, rest, kind, stiffness, broken: false });
    return constraints.length - 1;
  }

  function addLinkBetween(a, b, kind, restOverride) {
    const pa = particles[a];
    const pb = particles[b];
    const rest = restOverride ?? Math.hypot(pb.x - pa.x, pb.y - pa.y);
    constraints.push({ a, b, rest, kind, stiffness: kind === LINK_SPRING ? 0.18 : 1, broken: false });
    return constraints.length - 1;
  }

  /** Push one particle by an impulse (px/s); used by rockets, balloons, blasts. */
  function applyImpulse(index, ix, iy) {
    const p = particles[index];
    if (!p || p.pinned) return;
    p.px -= ix * (1 / 60);
    p.py -= iy * (1 / 60);
  }

  /** Radial blast: everything inside the radius is thrown away from the centre. */
  function explode(x, y, radius, power) {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.pinned) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist > radius + p.radius) continue;
      const falloff = 1 - dist / (radius + p.radius);
      const kick = power * falloff * (0.4 + p.invMass);
      p.px -= (dx / dist) * kick * (1 / 60);
      p.py -= ((dy / dist) * kick + kick * 0.35) * (1 / 60);
    }
  }

  function integrate(dt, gravityScale, windX) {
    const g = GRAVITY * gravityScale;
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.pinned) { p.px = p.x; p.py = p.y; continue; }
      const vx = (p.x - p.px) * 0.999;
      const vy = (p.y - p.py) * 0.999;
      p.px = p.x;
      p.py = p.y;
      p.x += vx + windX * dt * dt * 60;
      p.y += vy + g * dt * dt;
      p.contact = 0;
    }
  }

  function satisfyConstraints() {
    for (let c = 0; c < constraints.length; c += 1) {
      const link = constraints[c];
      if (link.broken) continue;
      const pa = particles[link.a];
      const pb = particles[link.b];
      if (!pa || !pb) continue;
      let dx = pb.x - pa.x;
      let dy = pb.y - pa.y;
      let dist = Math.hypot(dx, dy);
      if (dist === 0) { dx = 0.01; dy = 0; dist = 0.01; }
      if (link.kind === LINK_ROPE && dist <= link.rest) continue;
      const diff = (dist - link.rest) / dist;
      const totalInv = pa.invMass + pb.invMass;
      if (totalInv === 0) continue;
      const stiff = link.kind === LINK_SPRING ? link.stiffness : Math.min(1, link.stiffness);
      const sa = (pa.invMass / totalInv) * stiff;
      const sb = (pb.invMass / totalInv) * stiff;
      if (!pa.pinned) { pa.x += dx * diff * sa; pa.y += dy * diff * sa; }
      if (!pb.pinned) { pb.x -= dx * diff * sb; pb.y -= dy * diff * sb; }
      // Over-stretched rigid links snap, so a bridge can fail under load.
      // Hinges are tougher: they bend further before they tear out.
      if (link.kind === LINK_RIGID && dist > link.rest * 2.6 + 30) link.broken = true;
      if (link.kind === LINK_HINGE && dist > link.rest * 3.4 + 40) link.broken = true;
    }
  }

  function collideStatics() {
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.pinned) continue;
      p.wet = false;
      for (let s = 0; s < statics.length; s += 1) {
        const box = statics[s];
        const nearX = Math.max(box.x, Math.min(p.x, box.x + box.w));
        const nearY = Math.max(box.y, Math.min(p.y, box.y + box.h));
        const dx = p.x - nearX;
        const dy = p.y - nearY;
        const distSq = dx * dx + dy * dy;
        if (distSq >= p.radius * p.radius) continue;
        if (distSq === 0) {
          p.y = box.y - p.radius;
          p.py = p.y + (p.y - p.py) * p.restitution;
          p.contact = 1;
          continue;
        }
        const dist = Math.sqrt(distSq);
        const push = (p.radius - dist) / dist;
        p.x += dx * push;
        p.y += dy * push;
        if (dy < 0) {
          // Landing on top: kill the fall, keep some slide as friction.
          const vy = p.y - p.py;
          p.py = p.y + vy * p.restitution;
          p.px = p.x - (p.x - p.px) * p.friction;
          p.contact = 1;
        }
      }
      // Open water: buoyancy and drag instead of a hard floor. Each wet
      // particle springs toward a float line set by its density: wood
      // rides at the surface, steel hangs deep, balloons barely dip.
      if (p.y + p.radius > FIELD.waterY) {
        p.wet = true;
        const depth = p.y + p.radius - FIELD.waterY;
        const floatDepth = Math.min(26, Math.max(-6, ((p.density ?? 1) - 0.4) * 12));
        const targetY = FIELD.waterY - p.radius + floatDepth;
        p.y += (targetY - p.y) * 0.03;
        const drag = 0.86 - Math.min(0.2, depth * 0.004);
        p.px = p.x - (p.x - p.px) * drag;
        p.py = p.y - (p.y - p.py) * drag;
        if (p.y > FIELD.height + 80) p.y = FIELD.height + 80;
      }
      // Harbour walls keep the sandbox fair when things get chaotic.
      if (p.x < p.radius) { p.x = p.radius; p.px = p.x + (p.x - p.px) * p.restitution; }
      if (p.x > FIELD.width - p.radius) { p.x = FIELD.width - p.radius; p.px = p.x + (p.x - p.px) * p.restitution; }
      if (p.y < p.radius) { p.y = p.radius; p.py = p.y + (p.y - p.py) * p.restitution; }
    }
  }

  function collideParticles() {
    // Spatial hash broadphase: only nearby pairs reach the exact test, so
    // a yard of 120+ bodies stays inside the frame budget. Resolution
    // math is unchanged from the brute-force version.
    const CELL = 44;
    const grid = new Map();
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const key = `${Math.floor(p.x / CELL)}:${Math.floor(p.y / CELL)}`;
      let cell = grid.get(key);
      if (!cell) { cell = []; grid.set(key, cell); }
      cell.push(i);
    }
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i];
      const cx = Math.floor(a.x / CELL);
      const cy = Math.floor(a.y / CELL);
      for (let gx = cx - 1; gx <= cx + 1; gx += 1) {
        for (let gy = cy - 1; gy <= cy + 1; gy += 1) {
          const cell = grid.get(`${gx}:${gy}`);
          if (!cell) continue;
          for (const j of cell) {
            if (j <= i) continue;
            const b = particles[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = a.radius + b.radius;
            const distSq = dx * dx + dy * dy;
            if (distSq >= minDist * minDist || distSq === 0) continue;
            if (excludedPairs.has(`${i}:${j}`)) continue;
            const dist = Math.sqrt(distSq);
            const overlap = ((minDist - dist) / dist) * 0.6;
            const totalInv = a.invMass + b.invMass;
            if (totalInv === 0) continue;
            const sa = a.invMass / totalInv;
            const sb = b.invMass / totalInv;
            if (!a.pinned) { a.x -= dx * overlap * sa; a.y -= dy * overlap * sa; }
            if (!b.pinned) { b.x += dx * overlap * sb; b.y += dy * overlap * sb; }
          }
        }
      }
    }
  }

  /** Advance the whole world by one fixed step. */
  function step(dt, gravityScale = 1, windX = 0) {
    const subDt = dt / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s += 1) {
      integrate(subDt, gravityScale, windX);
      for (let k = 0; k < ITERATIONS; k += 1) {
        satisfyConstraints();
        collideStatics();
      }
      collideParticles();
      collideStatics();
    }
  }

  /** Index of the particle nearest (x, y) within maxDist, or -1. */
  function nearestParticle(x, y, maxDist) {
    let best = -1;
    let bestSq = maxDist * maxDist;
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const sq = dx * dx + dy * dy;
      if (sq < bestSq) { bestSq = sq; best = i; }
    }
    return best;
  }

  function clear() {
    particles.length = 0;
    constraints.length = 0;
  }

  return {
    particles, constraints, statics,
    addParticle, addConstraint, addLinkBetween, excludePair,
    applyImpulse, explode, step, nearestParticle, clear,
  };
}
