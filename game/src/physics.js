// Tumbleworks — the physics engine. One job: move verlet particles, hold
// them together with distance links, collide them with the world, and snap
// links that are stretched too far. No external engine: this is the whole
// simulation, written for this game.
//
// A body is a few particles joined by links. A beam is two particles and a
// link; a block is four particles with edges and diagonals; a wheel is a hub
// and a ring of rim particles; a rope is a chain. Everything sags, swings,
// topples and breaks the same way, which is what makes the sandbox fair.

export class PhysicsWorld {
  constructor() {
    this.particles = [];   // {x,y,px,py,r,invMass,pinned,dead,tag}
    this.links = [];       // {a,b,rest,stiff,breakable,kind,dead}
    this.segments = [];    // static {x1,y1,x2,y2} — ground, walls, platforms
    this.parts = [];       // {kind, pts, links, meta} — for counting + drawing
    this.onBreak = null;   // (x, y, kind) => effects + sound hook
    this.onImpact = null;  // (particle, speed) => fragile-egg / thunk hook
    this.time = 0;
  }

  addParticle(x, y, r = 5, mass = 1, pinned = false, tag = '') {
    const p = { x, y, px: x, py: y, r, invMass: pinned ? 0 : 1 / mass, pinned, dead: false, tag };
    this.particles.push(p);
    return p;
  }

  addLink(a, b, { stiff = 1, breakable = true, kind = 'beam' } = {}) {
    const rest = Math.hypot(b.x - a.x, b.y - a.y) || 0.001;
    const link = { a, b, rest, stiff, breakable, kind, dead: false };
    this.links.push(link);
    return link;
  }

  addSegment(x1, y1, x2, y2) {
    const s = { x1, y1, x2, y2 };
    // A mostly-horizontal segment is one-sided: things rest on its top and
    // never pass through it. Its solid normal points up. A vertical segment
    // (a wall) is two-sided and has no solid normal.
    s.oneSided = Math.abs(x2 - x1) >= Math.abs(y2 - y1);
    s.nx = 0; s.ny = -1;
    this.segments.push(s);
    return s;
  }

  // One fixed step. dt is seconds; gravity and wind are px/s^2.
  step(dt, gravity, wind, breakStrain) {
    this.time += dt;
    const drag = 0.999;
    const gx = wind, gy = gravity;
    const dt2 = dt * dt;
    for (const p of this.particles) {
      if (p.dead || p.pinned) continue;
      const vx = (p.x - p.px) * drag;
      const vy = (p.y - p.py) * drag;
      p.px = p.x; p.py = p.y;
      p.x += vx + gx * dt2;
      p.y += vy + gy * dt2;
    }
    // Interleave constraint solving with collision: a heavy stack resting
    // on a surface sinks through it if the links are solved first and the
    // collision only runs once after — the links drag the resting particles
    // back down each step. Solving and colliding together lets the surface
    // hold the stack up.
    for (let i = 0; i < 16; i++) {
      this.solveLinks(breakStrain);
      this.collide();
    }
  }

  solveLinks(breakStrain) {
    for (const l of this.links) {
      if (l.dead || l.a.dead || l.b.dead) continue;
      const a = l.a, b = l.b;
      let dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const strain = Math.abs(dist - l.rest) / l.rest;
      if (l.breakable && strain > breakStrain) {
        l.dead = true;
        if (this.onBreak) this.onBreak((a.x + b.x) / 2, (a.y + b.y) / 2, l.kind);
        continue;
      }
      const diff = (dist - l.rest) / dist;
      const w = a.invMass + b.invMass;
      if (w === 0) continue;
      const k = l.stiff * diff;
      const aw = (a.invMass / w) * k, bw = (b.invMass / w) * k;
      dx *= 1; dy *= 1;
      a.x += dx * aw; a.y += dy * aw;
      b.x -= dx * bw; b.y -= dy * bw;
    }
  }

  collide() {
    const ps = this.particles;
    // Particle vs static segments (ground, walls, platforms).
    for (const p of ps) {
      if (p.dead || p.pinned) continue;
      for (const s of this.segments) this.collideSegment(p, s);
    }
    // Particle vs particle (circles).
    for (let i = 0; i < ps.length; i++) {
      const a = ps[i];
      if (a.dead) continue;
      for (let j = i + 1; j < ps.length; j++) {
        const b = ps[j];
        if (b.dead) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 === 0) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) / d;
        const w = a.invMass + b.invMass;
        if (w === 0) continue;
        const aw = (a.invMass / w) * push, bw = (b.invMass / w) * push;
        a.x -= dx * aw; a.y -= dy * aw;
        b.x += dx * bw; b.y += dy * bw;
        // Move the previous positions by the same push, so separating two
        // resting bodies does not invent velocity (and launch them apart).
        a.px -= dx * aw; a.py -= dy * aw;
        b.px += dx * bw; b.py += dy * bw;
        this.reportImpact(a, b, Math.abs(dx * push) + Math.abs(dy * push));
      }
    }
    // Rolling/sliding bodies vs beams and ropes (capsule collision), so a
    // ball can roll across a bridge instead of falling through it.
    for (const p of ps) {
      if (p.dead || p.pinned || !p.rolls) continue;
      for (const l of this.links) {
        if (l.dead || l.kind === 'rope') continue;
        if (l.a === p || l.b === p) continue;
        this.collideCapsule(p, l);
      }
    }
  }

  collideSegment(p, s) {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
    const rx = p.x - cx, ry = p.y - cy;
    const d = Math.hypot(rx, ry);
    if (d >= p.r) return;
    let nx, ny, push;
    if (s.oneSided) {
      // Push along the solid (upper) side, never through the surface: a
      // particle that starts exactly on the line, or slips under it, is
      // pushed back up instead of down through it.
      if (d < 0.0001) { nx = s.nx; ny = s.ny; push = p.r; }
      else {
        const side = rx * s.nx + ry * s.ny;
        if (side >= 0) { nx = rx / d; ny = ry / d; push = p.r - d; }
        else { nx = -rx / d; ny = -ry / d; push = p.r + d; }
      }
    } else {
      if (d < 0.0001) { nx = 1; ny = 0; push = p.r; }
      else { nx = rx / d; ny = ry / d; push = p.r - d; }
    }
    p.x += nx * push; p.y += ny * push;
    // Move the previous position by the same push, so the correction does
    // not invent velocity: without this, every contact adds the push as
    // upward speed and a resting stack launches itself into the air.
    p.px += nx * push; p.py += ny * push;
    // Kill the velocity into the surface, keep the slide (restitution 0.15).
    const vx = p.x - p.px, vy = p.y - p.py;
    const vn = vx * nx + vy * ny;
    if (vn < 0) {
      p.px = p.x - (vx - vn * nx * 1.15);
      p.py = p.y - (vy - vn * ny * 1.15);
      if (vn < -160 && this.onImpact) this.onImpact(p, -vn);
    }
  }

  collideCapsule(p, l) {
    const ax = l.a.x, ay = l.a.y, bx = l.b.x, by = l.b.y;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy || 1;
    let t = ((p.x - ax) * dx + (p.y - ay) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const cx = ax + dx * t, cy = ay + dy * t;
    let nx = p.x - cx, ny = p.y - cy;
    const d = Math.hypot(nx, ny);
    const min = p.r + 3;
    if (d >= min) return;
    // Same one-sided rule as segments: a ball that slips under a beam is
    // pushed back to the side it came from, never through it.
    const cross = (x, y) => (x - ax) * dy - (y - ay) * dx;
    const prevSide = cross(p.px, p.py);
    const curSide = cross(p.x, p.y);
    let push = min - d;
    if (d < 0.0001) { nx = 0; ny = -1; }
    else {
      nx /= d; ny /= d;
      if (prevSide !== 0 && curSide !== 0 && Math.sign(prevSide) !== Math.sign(curSide)) {
        nx = -nx; ny = -ny;
        push = d + min;
      }
    }
    p.x += nx * push; p.y += ny * push;
    p.px += nx * push; p.py += ny * push;
    const vx = p.x - p.px, vy = p.y - p.py;
    const vn = vx * nx + vy * ny;
    if (vn < 0) {
      p.px = p.x - (vx - vn * nx * 1.15);
      p.py = p.y - (vy - vn * ny * 1.15);
      if (vn < -160 && this.onImpact) this.onImpact(p, -vn);
    }
  }

  reportImpact(a, b, amount) {
    if (!this.onImpact) return;
    const va = Math.hypot(a.x - a.px, a.y - a.py);
    const vb = Math.hypot(b.x - b.px, b.y - b.py);
    const speed = Math.max(va, vb) * 60;
    if (speed > 160) this.onImpact(a.tag === 'egg' ? a : b.tag === 'egg' ? b : a, speed);
  }

  nearestParticle(x, y, maxDist) {
    let best = null, bestD = maxDist;
    for (const p of this.particles) {
      if (p.dead) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  removeParticle(p) {
    p.dead = true;
    for (const l of this.links) if (l.a === p || l.b === p) l.dead = true;
  }

  clear() {
    this.particles.length = 0;
    this.links.length = 0;
    this.segments.length = 0;
    this.parts.length = 0;
    this.time = 0;
  }
}
