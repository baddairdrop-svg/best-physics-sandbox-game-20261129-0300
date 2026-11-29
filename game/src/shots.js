// Screenshot scenes behind ?shot=cover|flight|collapse|result. Each one
// builds a real harbour scene with the game's own parts and plays the real
// rules forward for a fixed number of steps, so the frame is what a short
// game really looks like and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { LINK_RIGID } from './physics.js';

function run(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP);
}

function buildCart(world, x, y, rocketAngle, fuel) {
  const deck = world.place('plank', x, y, 0, { free: true });
  const w1 = world.place('wheel', x - 42, y + 34, 0, { free: true });
  const w2 = world.place('wheel', x + 42, y + 34, 0, { free: true });
  const rocket = world.place('rocket', x, y - 40, rocketAngle, { free: true });
  if (deck && w1 && w2 && rocket) {
    world.physics.addLinkBetween(deck.particles[0], w1.particles[0], LINK_RIGID, 34);
    world.physics.addLinkBetween(deck.particles[2], w2.particles[0], LINK_RIGID, 34);
    world.physics.addLinkBetween(deck.particles[1], rocket.particles[1], LINK_RIGID, 26);
    rocket.fuel = fuel;
  }
  return { deck, rocket };
}

function stageCover(world) {
  world.resetScene('free');
  const ground = FIELD.pierY;
  // Keep the starter cart parked for the cover: the scene must read built.
  for (const body of world.state.bodies) {
    if (body.kind === 'rocket') body.fuel = 0;
  }
  // A steel-beam bridge on crate abutments, cargo crate standing on it.
  world.place('crate', 505, ground - 23, 0, { free: true });
  world.place('crate', 775, ground - 23, 0, { free: true });
  const beamA = world.place('beam', 580, ground - 54, 0, { free: true });
  const beamB = world.place('beam', 700, ground - 54, 0, { free: true });
  if (beamA && beamB) {
    world.physics.addLinkBetween(beamA.particles[2], beamB.particles[0], LINK_RIGID, 30);
    world.physics.addLinkBetween(beamA.particles[1], beamB.particles[1], LINK_RIGID, 120);
    world.physics.addLinkBetween(beamA.particles[2], beamB.particles[1], LINK_RIGID, 45);
    world.physics.addLinkBetween(beamA.particles[1], beamB.particles[0], LINK_RIGID, 45);
  }
  world.place('crate', 620, ground - 84, 0, { free: true, cargo: true });
  // A steel beam ramp and a balloon crate hovering on the left pier.
  world.place('beam', 360, ground - 30, -0.12, { free: true });
  const liftCrate = world.place('crate', 440, ground - 120, 0.06, { free: true });
  const balloon = world.place('balloon', 440, ground - 175, 0, { free: true });
  if (liftCrate && balloon) {
    world.physics.addLinkBetween(balloon.particles[0], liftCrate.particles[0], LINK_RIGID, 30);
  }
  // Crane holding a crate steady over the channel.
  world.state.crane.x = 640;
  world.state.crane.rope = 200;
  const hook = world.physics.particles[world.state.crane.hook];
  const hanging = world.place('crate', 640, 340, 0.04, { free: true });
  if (hook && hanging) {
    hook.x = 640; hook.y = 310; hook.px = 640; hook.py = 310;
    world.physics.addLinkBetween(world.state.crane.hook, hanging.particles[0], LINK_RIGID, 20);
    world.state.crane.attached = hanging.particles[0];
  }
  run(world, 0.7);
  world.state.message = 'CHAOS ENGINE: bridge built, crane lifting, balloon aloft — now topple the silo!';
  return { pointer: { x: 80, y: 130 } };
}

function stageFlight(world) {
  world.resetScene('rocketcart');
  const ground = FIELD.pierY;
  const { deck } = buildCart(world, 470, ground - 70, Math.PI / 2 - 0.35, 2.2);
  const cargo = world.cargoBody();
  if (deck && cargo) {
    const c = world.physics.particles[cargo.particles[0]];
    c.x = 470; c.y = ground - 110; c.px = c.x; c.py = c.y;
    for (const id of cargo.particles) {
      const p = world.physics.particles[id];
      p.x += 470 - 240; p.px = p.x;
    }
    world.physics.addLinkBetween(deck.particles[1], cargo.particles[2], LINK_RIGID, 30);
  }
  // Launch: every cart particle gets the same throw, rockets keep pushing.
  for (const body of world.state.bodies) {
    for (const id of body.particles) world.physics.applyImpulse(id, 430, -300);
  }
  world.place('barrel', 900, ground - 23, 0, { free: true });
  world.place('crate', 950, ground - 23, 0, { free: true });
  world.place('crate', 950, ground - 68, 0.06, { free: true });
  run(world, 0.62);
  world.state.message = 'Rocket Cart to Pier: cargo airborne over the channel!';
  return { pointer: { x: 80, y: 130 } };
}

function stageCollapse(world) {
  world.resetScene('topple');
  const ground = FIELD.pierY;
  // A taller demolition tower beside the silo, barrels at its feet.
  for (let row = 0; row < 5; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      world.place('crate', 880 + col * 46, ground - 23 - row * 45, (col - 1) * 0.02, { free: true });
    }
  }
  world.place('plank', 926, ground - 252, 0.03, { free: true });
  const barrel = world.place('barrel', 838, ground - 23, 0, { free: true });
  world.place('barrel', 1018, ground - 23, 0, { free: true });
  const ball = world.place('ball', 700, 260, 0, { free: true });
  if (ball) {
    for (const id of ball.particles) world.physics.applyImpulse(id, 360, 40);
  }
  run(world, 0.6);
  if (barrel) world.igniteBarrel(barrel, 0.05);
  run(world, 0.3);
  world.state.message = 'Topple the Silo: chain blast mid-collapse!';
  return { pointer: { x: 80, y: 130 } };
}

function stageResult(world) {
  world.resetScene('rocketcart');
  const ground = FIELD.pierY;
  buildCart(world, 330, ground - 52, Math.PI / 2, 0);
  // Cargo delivered: resting inside the green zone on a small stack.
  world.place('crate', 900, ground - 23, 0, { free: true });
  const cargo = world.cargoBody();
  if (cargo) {
    for (const id of cargo.particles) {
      const p = world.physics.particles[id];
      p.x += 900 - 240; p.y -= 44; p.px = p.x; p.py = p.y;
    }
  }
  world.place('crate', 505, ground - 23, 0, { free: true });
  world.place('crate', 775, ground - 23, 0, { free: true });
  const beamA = world.place('beam', 580, ground - 54, 0, { free: true });
  const beamB = world.place('beam', 700, ground - 54, 0, { free: true });
  if (beamA && beamB) {
    world.physics.addLinkBetween(beamA.particles[2], beamB.particles[0], LINK_RIGID, 30);
    world.physics.addLinkBetween(beamA.particles[1], beamB.particles[1], LINK_RIGID, 120);
    world.physics.addLinkBetween(beamA.particles[2], beamB.particles[1], LINK_RIGID, 45);
    world.physics.addLinkBetween(beamA.particles[1], beamB.particles[0], LINK_RIGID, 45);
  }
  run(world, 0.7);
  return { pointer: { x: 80, y: 130 } };
}

/** Set `world` to the named scene and return the pointer to draw with it. */
export function stageShot(name, world) {
  if (name === 'flight') return stageFlight(world);
  if (name === 'collapse') return stageCollapse(world);
  if (name === 'result') return stageResult(world);
  return stageCover(world);
}
