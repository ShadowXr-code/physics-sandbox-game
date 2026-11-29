// Tumbleworks — part factories. One job: turn a player's placement (or a
// level's preset) into particles and links in the physics world, and weld
// new parts onto whatever they touch. Every part is built from the same
// verlet pieces, so a beam, a crate and a wheel all break the same way.

import { WORLD } from './config.js';

// Find a live particle near (x, y) to weld onto, else null.
export function weldPoint(world, x, y, radius = WORLD.snapRadius) {
  return world.nearestParticle(x, y, radius);
}

// A beam between two points. Endpoints weld to nearby particles.
export function makeBeam(world, x1, y1, x2, y2, { stiff = 1 } = {}) {
  const a = weldPoint(world, x1, y1) ?? world.addParticle(x1, y1, 5, 1, false, 'beam');
  const b = weldPoint(world, x2, y2) ?? world.addParticle(x2, y2, 5, 1, false, 'beam');
  if (a === b) return null;
  const link = world.addLink(a, b, { stiff, breakable: true, kind: 'beam' });
  const part = { kind: 'beam', pts: [a, b], links: [link], meta: {} };
  world.parts.push(part);
  return part;
}

// A solid wooden block: four corners, edges and diagonals so it holds shape
// until its links snap, then it folds like a real crate.
export function makeBlock(world, cx, cy, w = 64, h = 64, angle = 0) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const corner = (lx, ly) => {
    const x = cx + lx * c - ly * s, y = cy + lx * s + ly * c;
    return weldPoint(world, x, y, 10) ?? world.addParticle(x, y, 6, 1.4, false, 'block');
  };
  const hw = w / 2, hh = h / 2;
  const p1 = corner(-hw, -hh), p2 = corner(hw, -hh), p3 = corner(hw, hh), p4 = corner(-hw, hh);
  const links = [
    world.addLink(p1, p2, { stiff: 1, breakable: true, kind: 'block' }),
    world.addLink(p2, p3, { stiff: 1, breakable: true, kind: 'block' }),
    world.addLink(p3, p4, { stiff: 1, breakable: true, kind: 'block' }),
    world.addLink(p4, p1, { stiff: 1, breakable: true, kind: 'block' }),
    world.addLink(p1, p3, { stiff: 1, breakable: true, kind: 'brace' }),
    world.addLink(p2, p4, { stiff: 1, breakable: true, kind: 'brace' }),
  ];
  const part = { kind: 'block', pts: [p1, p2, p3, p4], links, meta: { w, h } };
  world.parts.push(part);
  return part;
}

// A wheel: hub plus eight rim particles, rim links and spokes. The rim
// particles roll on the ground and on beams; the hub is where beams weld.
export function makeWheel(world, cx, cy, r = 26) {
  const hub = world.addParticle(cx, cy, 6, 1.2, false, 'wheel');
  hub.rolls = true;
  const rim = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const p = world.addParticle(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 5, 0.7, false, 'wheel');
    p.rolls = true;
    rim.push(p);
  }
  const links = [];
  for (let i = 0; i < 8; i++) {
    links.push(world.addLink(rim[i], rim[(i + 1) % 8], { stiff: 1, breakable: false, kind: 'rim' }));
    links.push(world.addLink(hub, rim[i], { stiff: 1, breakable: true, kind: 'spoke' }));
  }
  const part = { kind: 'wheel', pts: [hub, ...rim], links, meta: { r } };
  world.parts.push(part);
  return part;
}

// A rope: a chain of small particles from an anchor to a hang point. The
// anchor welds to whatever is there, or pins to the sky if there is nothing.
export function makeRope(world, x1, y1, x2, y2) {
  const dist = Math.hypot(x2 - x1, y2 - y1);
  // Coarse spacing: a long chain of tiny links cannot pass the solver's
  // corrections from end to end in one step, so it stretches and whips
  // into a tangle when the load swings. ~26px links stay taut and read
  // as a rope.
  const n = Math.max(2, Math.round(dist / 26));
  const anchor = weldPoint(world, x1, y1) ?? world.addParticle(x1, y1, 4, 1, true, 'rope');
  const pts = [anchor];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const p = world.addParticle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, 4, 0.6, false, 'rope');
    pts.push(p);
  }
  const links = [];
  for (let i = 0; i < pts.length - 1; i++) {
    // Rope never snaps: it is the player's tool for hanging and swinging,
    // while wood is the part that breaks. A snapping crane rope only
    // frustrates; a snapping beam is the game.
    links.push(world.addLink(pts[i], pts[i + 1], { stiff: 0.9, breakable: false, kind: 'rope' }));
  }
  const part = { kind: 'rope', pts, links, meta: {} };
  world.parts.push(part);
  return part;
}

// A heavy steel ball: one particle that rolls, smashes and never breaks.
export function makeBall(world, x, y, r = 18) {
  const p = world.addParticle(x, y, r, 4, false, 'ball');
  p.rolls = true;
  const part = { kind: 'ball', pts: [p], links: [], meta: { r } };
  world.parts.push(part);
  return part;
}

// The egg: one fragile particle. A hard knock cracks it (see levels.js).
export function makeEgg(world, x, y, r = 12) {
  const p = world.addParticle(x, y, r, 0.8, false, 'egg');
  p.rolls = true;
  const part = { kind: 'egg', pts: [p], links: [], meta: { r } };
  world.parts.push(part);
  return part;
}

// The wrecking ball: a heavy ball hung from a crane anchor by a rope chain.
// Drag its ball back and let go — the swing does the rest.
export function makeWrecker(world, anchorX, anchorY, ballX, ballY) {
  const anchor = world.addParticle(anchorX, anchorY, 4, 1, true, 'crane');
  const ball = world.addParticle(ballX, ballY, 26, 9, false, 'wrecker');
  ball.rolls = true;
  // One stiff link, anchor to ball: the crane rope is a pendulum, not a
  // chain. A chain of many small links cannot pass the solver's
  // corrections end to end in one step, so it stretches and whips into a
  // tangle when the ball swings; a single link holds the arc exactly and
  // draws as the same straight rope (drawWrecker draws anchor to ball).
  world.addLink(anchor, ball, { stiff: 1, breakable: false, kind: 'rope' });
  const part = { kind: 'wrecker', pts: [anchor, ball], links: [], meta: {} };
  world.parts.push(part);
  return { part, ball, anchor };
}

// Remove every particle (and its links) within radius of (x, y).
export function eraseAt(world, x, y, radius = 22) {
  let removed = 0;
  for (const p of [...world.particles]) {
    if (p.dead || p.pinned) continue;
    if (Math.hypot(p.x - x, p.y - y) < radius) {
      world.removeParticle(p);
      removed++;
    }
  }
  return removed;
}

// Drop the dead links/particles and parts that lost all their links.
// A wheel is its hub: erase the hub and the whole wheel goes, or the
// rim would hang behind as a ghost ring (its rim links never snap).
export function sweep(world) {
  world.particles = world.particles.filter((p) => !p.dead);
  world.links = world.links.filter((l) => !l.dead);
  world.parts = world.parts.filter((part) => {
    if (part.kind === 'wheel' && part.pts[0]?.dead) return false;
    return part.links.some((l) => !l.dead) || part.pts.some((p) => !p.dead && p.tag !== 'beam');
  });
}
