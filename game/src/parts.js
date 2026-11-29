// Part factory: turns a toolbar choice into a physical body.
// Each body is a small group of Verlet particles tied by rigid links, so a
// crate is a true box, a plank is a beam that can bridge, and a rocket is a
// body with a nose direction. world.js places them; render.js draws them.
import { LINK_RIGID } from './physics.js';

let nextBodyId = 1;

function rotated(dx, dy, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [dx * c - dy * s, dx * s + dy * c];
}

function makeBox(physics, cx, cy, w, h, angle, mass, radius, friction) {
  const hw = w / 2;
  const hh = h / 2;
  const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  const ids = corners.map(([dx, dy]) => {
    const [rx, ry] = rotated(dx, dy, angle);
    return physics.addParticle(cx + rx, cy + ry, radius, mass / 4, { friction });
  });
  const links = [
    physics.addConstraint(ids[0], ids[1], LINK_RIGID),
    physics.addConstraint(ids[1], ids[2], LINK_RIGID),
    physics.addConstraint(ids[2], ids[3], LINK_RIGID),
    physics.addConstraint(ids[3], ids[0], LINK_RIGID),
    physics.addConstraint(ids[0], ids[2], LINK_RIGID),
    physics.addConstraint(ids[1], ids[3], LINK_RIGID),
  ];
  return { ids, links };
}

function makeBar(physics, cx, cy, w, h, angle, mass) {
  const offsets = [-w / 2, 0, w / 2];
  const ids = offsets.map((dx) => {
    const [rx, ry] = rotated(dx, 0, angle);
    return physics.addParticle(cx + rx, cy + ry, 4, mass / 3, { friction: 0.8 });
  });
  const links = [
    physics.addConstraint(ids[0], ids[1], LINK_RIGID),
    physics.addConstraint(ids[1], ids[2], LINK_RIGID),
    physics.addConstraint(ids[0], ids[2], LINK_RIGID),
  ];
  return { ids, links };
}

/**
 * Spawn one body of `kind` centred at (x, y), rotated by `angle` radians.
 * Returns the body record world.js keeps for drawing and challenge checks.
 */
export function spawnPart(physics, kind, x, y, angle = 0, options = {}) {
  const body = {
    id: nextBodyId,
    kind,
    particles: [],
    links: [],
    w: 40,
    h: 40,
    cargo: options.cargo ?? false,
    silo: options.silo ?? false,
    fuse: -1,
    fuel: kind === 'rocket' ? 2.6 : 0,
    bornAt: options.now ?? 0,
  };
  nextBodyId += 1;

  if (kind === 'crate') {
    body.w = 44; body.h = 44;
    const made = makeBox(physics, x, y, 44, 44, angle, 2.2, 3, 0.86);
    body.particles = made.ids; body.links = made.links;
  } else if (kind === 'metalcrate') {
    body.w = 44; body.h = 44;
    const made = makeBox(physics, x, y, 44, 44, angle, 6.0, 3, 0.7);
    body.particles = made.ids; body.links = made.links;
  } else if (kind === 'plank') {
    body.w = 120; body.h = 14;
    const made = makeBar(physics, x, y, 120, 14, angle, 1.4);
    body.particles = made.ids; body.links = made.links;
  } else if (kind === 'beam') {
    body.w = 150; body.h = 16;
    const made = makeBar(physics, x, y, 150, 16, angle, 4.5);
    body.particles = made.ids; body.links = made.links;
  } else if (kind === 'wheel') {
    body.w = 34; body.h = 34;
    body.particles = [physics.addParticle(x, y, 17, 1.1, { friction: 0.55, restitution: 0.25 })];
  } else if (kind === 'ball') {
    body.w = 40; body.h = 40;
    body.particles = [physics.addParticle(x, y, 20, 6.0, { friction: 0.6, restitution: 0.3 })];
  } else if (kind === 'barrel') {
    body.w = 34; body.h = 44;
    const top = rotated(0, -12, angle);
    const bot = rotated(0, 12, angle);
    const a = physics.addParticle(x + top[0], y + top[1], 11, 0.9, { friction: 0.8 });
    const b = physics.addParticle(x + bot[0], y + bot[1], 11, 0.9, { friction: 0.8 });
    body.particles = [a, b];
    body.links = [physics.addConstraint(a, b, LINK_RIGID)];
  } else if (kind === 'rocket') {
    body.w = 26; body.h = 58;
    const nose = rotated(0, -20, angle);
    const tail = rotated(0, 20, angle);
    const a = physics.addParticle(x + nose[0], y + nose[1], 10, 0.8, { friction: 0.7 });
    const b = physics.addParticle(x + tail[0], y + tail[1], 10, 0.8, { friction: 0.7 });
    body.particles = [a, b];
    body.links = [physics.addConstraint(a, b, LINK_RIGID)];
  } else if (kind === 'balloon') {
    body.w = 38; body.h = 48;
    body.particles = [physics.addParticle(x, y, 18, 0.35, { friction: 0.5, restitution: 0.4 })];
  } else if (kind === 'bouncy') {
    body.w = 36; body.h = 36;
    body.particles = [physics.addParticle(x, y, 18, 0.8, { friction: 0.4, restitution: 0.85 })];
  } else if (kind === 'motor') {
    body.w = 36; body.h = 36;
    body.dir = Math.cos(angle) >= 0 ? 1 : -1;
    body.particles = [physics.addParticle(x, y, 17, 1.4, { friction: 0.9, restitution: 0.15 })];
  } else if (kind === 'fan') {
    body.w = 40; body.h = 52;
    body.dir = Math.cos(angle) >= 0 ? 1 : -1;
    const top = rotated(0, -14, angle);
    const bot = rotated(0, 14, angle);
    const a = physics.addParticle(x + top[0], y + top[1], 12, 2.5, { friction: 0.9 });
    const b = physics.addParticle(x + bot[0], y + bot[1], 12, 2.5, { friction: 0.9 });
    body.particles = [a, b];
    body.links = [physics.addConstraint(a, b, LINK_RIGID)];
  } else if (kind === 'platform') {
    body.w = 120; body.h = 14;
    body.baseX = x;
    body.phase = (x % 9) * 0.7;
    body.offset = 0;
    const ids = [-60, 0, 60].map((dx) => {
      const [rx, ry] = rotated(dx, 0, angle);
      return physics.addParticle(x + rx, y + ry, 5, 50, { friction: 0.9, pinned: true });
    });
    body.particles = ids;
    body.links = [
      physics.addConstraint(ids[0], ids[1], LINK_RIGID),
      physics.addConstraint(ids[1], ids[2], LINK_RIGID),
      physics.addConstraint(ids[0], ids[2], LINK_RIGID),
    ];
  }
  // Density drives buoyancy in physics.js: light parts float high, steel sinks.
  const DENSITY = { crate: 0.6, metalcrate: 2.2, plank: 0.5, beam: 1.8, wheel: 1.2, motor: 1.4, ball: 2.5, bouncy: 0.4, barrel: 0.9, rocket: 0.8, balloon: 0.1, fan: 1.5, platform: 2.0 };
  for (const id of body.particles) physics.particles[id].density = DENSITY[kind] ?? 1;
  for (let i = 0; i < body.particles.length; i += 1) {
    for (let j = i + 1; j < body.particles.length; j += 1) {
      physics.excludePair(body.particles[i], body.particles[j]);
    }
  }
  return body;
}

/** Centre of a body right now (mean of its particles). */
export function bodyCentre(physics, body) {
  let x = 0;
  let y = 0;
  for (const id of body.particles) {
    const p = physics.particles[id];
    x += p.x; y += p.y;
  }
  const n = Math.max(1, body.particles.length);
  return { x: x / n, y: y / n };
}

/** Facing angle of a body, from its first two particles (0 for round parts). */
export function bodyAngle(physics, body) {
  if (body.particles.length < 2) return 0;
  const a = physics.particles[body.particles[0]];
  const b = physics.particles[body.particles[1]];
  if (body.kind === 'crate' || body.kind === 'metalcrate') {
    return Math.atan2(b.y - a.y, b.x - a.x);
  }
  if (body.kind === 'plank' || body.kind === 'beam' || body.kind === 'platform') {
    const last = physics.particles[body.particles[body.particles.length - 1]];
    return Math.atan2(last.y - a.y, last.x - a.x);
  }
  return Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2;
}

/** True when any particle of the body touches a pier or another body. */
export function bodyResting(physics, body) {
  for (const id of body.particles) {
    if (physics.particles[id].contact > 0) return true;
  }
  return false;
}
