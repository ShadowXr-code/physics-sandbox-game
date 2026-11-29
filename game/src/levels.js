// Tumbleworks — levels. One job: build each challenge's scene in the world,
// decide when it is won or lost, and provide the demo builds the "See an
// example" button and the screenshots use. Every level is the same physics;
// only the furniture and the goal change.
import { WORLD } from './config.js';
import { makeBeam, makeBlock, makeWheel, makeRope, makeBall, makeEgg, makeWrecker } from './parts.js';

function ground(world, x1, x2, y = WORLD.groundY) {
  world.addSegment(x1, y, x2, y);
}

// Side walls keep everything in the playfield.
function walls(world) {
  world.addSegment(0, 0, 0, WORLD.height);
  world.addSegment(WORLD.width, 0, WORLD.width, WORLD.height);
}

// A beam endpoint resting on a static segment is bolted to the earth: pin
// it (and zero its inverse mass, so the constraint solver cannot drag it),
// so bridges can anchor to cliffs and platforms. Blocks only rest on
// surfaces — they are never bolted, so a tower can still be knocked over.
export function boltToGround(world) {
  for (const p of world.particles) {
    if (p.dead || p.pinned || p.tag !== 'beam') continue;
    for (const s of world.segments) {
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
      if (Math.hypot(p.x - cx, p.y - cy) < 10) {
        p.pinned = true;
        p.invMass = 0;
        p.px = p.x; p.py = p.y;
        break;
      }
    }
  }
}

// Fling a particle up to speed over several frames instead of in one jump:
// a single-frame velocity set stretches a rope link past its breaking
// strain and snaps it. The game loop applies pending flings before stepping.
export function fling(particle, vx, vy, frames = 10) {
  particle._fling = { vx, vy, left: frames, total: frames };
}

export function applyFlings(world, dt) {
  for (const p of world.particles) {
    const f = p._fling;
    if (!f || p.dead) continue;
    p.px -= (f.vx / f.total) * dt;
    p.py -= (f.vy / f.total) * dt;
    f.left--;
    if (f.left <= 0) delete p._fling;
  }
}

export function buildLevel(world, levelId) {
  world.clear();
  walls(world);
  const state = {
    id: levelId, used: 0, won: false, lost: false, stars: 0,
    ball: null, egg: null, flag: null, towerBlocks: null,
    wrecker: null, swings: 0, swingTimer: 0, swingsDone: false,
    ballStart: null, message: '', throws: 0, throwTimer: 0,
  };

  if (levelId === 'bridge') {
    // Two cliffs with a gap between them; the ball must reach the flag.
    ground(world, 0, 520);
    ground(world, 760, WORLD.width);
    state.ballStart = { x: 130, y: 600 };
    const ballPart = makeBall(world, 130, 600);
    state.ball = ballPart.pts[0];
    state.flag = { x: 1010, y: 596, r: 44 };
    // A couple of starter crates stacked at the far left, to hint at
    // building. They sit behind the ball's runway (the ball rolls right
    // from x=130), so they never block the roll — crates in the runway
    // used to stop the ball dead and make the level unwinnable.
    makeBlock(world, 70, 608, 64, 64);
    makeBlock(world, 70, 544, 64, 64);
    boltToGround(world);
  } else if (levelId === 'tower') {
    ground(world, 0, WORLD.width);
    // A platform on stilts; twelve crates stacked on it.
    world.addSegment(860, 540, 1200, 540);
    world.addSegment(880, 540, 880, WORLD.groundY);
    world.addSegment(1180, 540, 1180, WORLD.groundY);
    state.towerBlocks = [];
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        const cx = 920 + col * 68, cy = 508 - row * 64;
        const part = makeBlock(world, cx, cy, 64, 64);
        state.towerBlocks.push({ part, cx, cy });
      }
    }
    state.wrecker = makeWrecker(world, 700, 60, 700, 560);
    boltToGround(world);
  } else if (levelId === 'egg') {
    ground(world, 0, WORLD.width);
    // The egg on a little pedestal; the crane hangs over it from the right,
    // close enough that a swing sweeps through the pedestal. The crane
    // anchor sits at (760,70) with a 537px rope, so the ball's arc passes
    // right through the egg at (640,594) — the threat is real: with no
    // shelter at all, the ball smashes the egg on the first swing.
    world.addSegment(570, 606, 710, 606);
    world.addSegment(574, 606, 574, WORLD.groundY);
    world.addSegment(706, 606, 706, WORLD.groundY);
    const eggPart = makeEgg(world, 640, 594);
    state.egg = eggPart.pts[0];
    state.wrecker = makeWrecker(world, 760, 70, 760, 607);
    state.swingTimer = 3.5;
    boltToGround(world);
  } else {
    // Free build: open ground, a few starter crates, nothing to win.
    ground(world, 0, WORLD.width);
    makeBlock(world, 200, 608, 64, 64);
    makeBlock(world, 280, 608, 64, 64);
    makeBlock(world, 240, 544, 64, 64);
    boltToGround(world);
  }
  // Pre-settle: run the world briefly so stacks rest exactly instead of
  // bobbing for the first half-second on screen. Timers read world.time,
  // so reset it after — the game has not started yet.
  for (let i = 0; i < 120; i++) world.step(1 / 60, WORLD.gravity, 0, WORLD.breakStrain);
  world.time = 0;
  return state;
}

// Per-frame level logic: returns 'won' | 'lost' | null. dt is seconds.
export function updateLevel(world, state, dt, fx) {
  if (state.won || state.lost) return null;
  if (state.id === 'bridge') {
    const b = state.ball;
    if (!b || b.dead) return null;
    // Fell in the pit: put the ball back at the start.
    if (b.y > 700) {
      b.x = state.ballStart.x; b.y = state.ballStart.y;
      b.px = b.x; b.py = b.y;
      fx.floatText(640, 300, 'Splash! Build lower, or stronger.', '#d9442b');
      return null;
    }
    if (state.flag && Math.hypot(b.x - state.flag.x, b.y - state.flag.y) < state.flag.r) {
      state.won = true;
      return 'won';
    }
  } else if (state.id === 'tower') {
    if (!state.towerBlocks) return null;
    let fallen = 0;
    for (const t of state.towerBlocks) {
      const pts = t.part.pts.filter((p) => !p.dead);
      if (!pts.length) { fallen++; continue; }
      const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
      if (cy > 560) fallen++;
    }
    if (fallen >= 8) {
      state.won = true;
      return 'won';
    }
    // Three swings only: once the third is spent, the tower gets a few
    // seconds to settle, then the level is lost.
    if ((state.throws ?? 0) >= 3) {
      state.throwTimer = (state.throwTimer ?? 0) + dt;
      if (state.throwTimer > 4) { state.lost = true; return 'lost'; }
    }
  } else if (state.id === 'egg') {
    const w = state.wrecker;
    if (w && !state.swingsDone) {
      state.swingTimer -= dt;
      if (state.swingTimer <= 0 && state.swings < 3) {
        // Shove the ball toward the egg over several frames, so the rope
        // takes the load gradually instead of snapping.
        const ball = w.ball;
        const dx = 640 - ball.x, dy = 560 - ball.y;
        const d = Math.hypot(dx, dy) || 1;
        const speed = 420;
        fling(ball, (dx / d) * speed, (dy / d) * speed, 12);
        state.swings++;
        state.swingTimer = 3.5;
        fx.floatText(ball.x, ball.y - 50, 'Swing ' + state.swings + '!', '#d9442b');
        if (state.swings >= 3) state.swingsDone = true;
      }
    }
    if (state.swingsDone && world.time > 13.5) {
      if (state.egg && !state.egg.dead) { state.won = true; return 'won'; }
    }
    if (state.egg && state.egg.dead) { state.lost = true; return 'lost'; }
  }
  return null;
}

// Demo builds: a solved example of each level, built by the game's own
// part factories, for the "See an example" button and for screenshots.
export function buildDemo(world, name) {
  if (name === 'bridge') {
    const state = buildLevel(world, 'bridge');
    // A flat deck across the gap, bolted at both cliffs, with a triangular
    // truss underneath so the middle cannot sag. (An arched deck was tried
    // and made it worse: the ball spent its speed climbing the arch, then
    // the deck sagged under it anyway and the ball stalled in the bowl.)
    makeBeam(world, 520, 640, 600, 634);
    makeBeam(world, 600, 634, 680, 634);
    makeBeam(world, 680, 634, 760, 640);
    makeBeam(world, 600, 634, 640, 668);
    makeBeam(world, 680, 634, 640, 668);
    boltToGround(world);
    // Put the ball on the deck, already rolling right.
    state.ball.x = 560; state.ball.y = 610;
    state.ball.px = state.ball.x - 200 * (1 / 60); state.ball.py = state.ball.y;
    return state;
  }
  if (name === 'tower') {
    const state = buildLevel(world, 'tower');
    // Swing the wrecking ball at the tower from its natural hang, ramping
    // the push up over frames so the rope holds.
    fling(state.wrecker.ball, 520, 0, 12);
    state.throws = 1;
    return state;
  }
  if (name === 'egg') {
    const state = buildLevel(world, 'egg');
    // A little house over the egg: two wall blocks standing on the
    // pedestal, a roof beam welded across their tops — and, standing on
    // the ground beside it and touching nothing else, an A-frame shield
    // whose slope sends the wrecking ball up and over the roof. (A shield
    // welded to the house would jack it apart as it settles; kept separate,
    // both stand on their own.) The walls sit 44px apart inside, so the
    // egg has real clearance, and every part is placed at its rest height
    // (walls' bottoms at y=600, the pedestal's rest line) so nothing
    // bounces on load. The shield stands just right of the house, in the
    // ball's path, with a centre post under its apex so the hit cannot
    // launch the apex.
    makeBlock(world, 598, 568, 40, 64);
    makeBlock(world, 682, 568, 40, 64);
    makeBeam(world, 578, 536, 702, 536);
    makeBeam(world, 748, 640, 730, 560);
    makeBeam(world, 730, 560, 712, 640);
    makeBeam(world, 730, 560, 730, 640);
    boltToGround(world);
    // Swing the ball in now so the screenshot catches the impact.
    state.swingTimer = 0.4;
    return state;
  }
  // Cover: a bridge being crossed while a crate tower collapses beside it.
  const state = buildLevel(world, 'bridge');
  makeBeam(world, 520, 640, 600, 634);
  makeBeam(world, 600, 634, 680, 634);
  makeBeam(world, 680, 634, 760, 640);
  makeBeam(world, 600, 634, 640, 668);
  makeBeam(world, 680, 634, 640, 668);
  boltToGround(world);
  state.ball.x = 620; state.ball.y = 606;
  state.ball.px = state.ball.x - 200 * (1 / 60); state.ball.py = state.ball.y;
  // A wobbling tower on the right cliff, past the flag, mid-topple.
  const t1 = makeBlock(world, 1050, 608, 64, 64);
  const t2 = makeBlock(world, 1050, 544, 64, 64);
  const t3 = makeBlock(world, 1050, 480, 64, 64);
  for (const p of t3.pts) { p.px = p.x - 60 * (1 / 60); }
  for (const p of t2.pts) { p.px = p.x - 30 * (1 / 60); }
  // A wheel cart rolling along the left cliff.
  const w1 = makeWheel(world, 300, 612, 26);
  const w2 = makeWheel(world, 380, 612, 26);
  makeBeam(world, 300, 612, 380, 612);
  for (const w of [w1, w2]) {
    for (const p of w.pts) { p.px = p.x - 60 * (1 / 60); }
  }
  return state;
}
