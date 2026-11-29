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
    for (let i = 0; i < 4; i++) this.solveLinks(breakStrain);
    this.collide();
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
    let nx = p.x - cx, ny = p.y - cy;
    const d = Math.hypot(nx, ny);
    if (d >= p.r) return;
    if (d < 0.0001) { nx = 0; ny = -1; }
    else { nx /= d; ny /= d; }
    const push = p.r - d;
    p.x += nx * push; p.y += ny * push;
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
    if (d < 0.0001) { nx = 0; ny = -1; }
    else { nx /= d; ny /= d; }
    const push = min - d;
    p.x += nx * push; p.y += ny * push;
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
