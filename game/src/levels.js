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
// it, so bridges can anchor to cliffs and platforms.
export function boltToGround(world) {
  for (const p of world.particles) {
    if (p.dead || p.pinned || p.tag === 'ball' || p.tag === 'egg' || p.tag === 'wrecker') continue;
    for (const s of world.segments) {
      const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
      const len2 = dx * dx + dy * dy || 1;
      let t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
      if (Math.hypot(p.x - cx, p.y - cy) < 10) { p.pinned = true; break; }
    }
  }
}

export function buildLevel(world, levelId) {
  world.clear();
  walls(world);
  const state = {
    id: levelId, used: 0, won: false, lost: false, stars: 0,
    ball: null, egg: null, flag: null, towerBlocks: null,
    wrecker: null, swings: 0, swingTimer: 0, swingsDone: false,
    ballStart: null, message: '',
  };

  if (levelId === 'bridge') {
    // Two cliffs with a gap between them; the ball must reach the flag.
    ground(world, 0, 520);
    ground(world, 760, WORLD.width);
    state.ballStart = { x: 130, y: 600 };
    const ballPart = makeBall(world, 130, 600);
    state.ball = ballPart.pts[0];
    state.flag = { x: 1010, y: 596, r: 44 };
    // A couple of starter crates on the left cliff, to hint at building.
    makeBlock(world, 300, 608, 64, 64);
    makeBlock(world, 380, 608, 64, 64);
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
    state.wrecker = makeWrecker(world, 300, 110, 300, 330);
    boltToGround(world);
  } else if (levelId === 'egg') {
    ground(world, 0, WORLD.width);
    // The egg on a little pedestal; the crane hangs over it from the right.
    world.addSegment(610, 606, 670, 606);
    world.addSegment(616, 606, 616, WORLD.groundY);
    world.addSegment(664, 606, 664, WORLD.groundY);
    const eggPart = makeEgg(world, 640, 588);
    state.egg = eggPart.pts[0];
    state.wrecker = makeWrecker(world, 1060, 90, 1060, 330);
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
  } else if (state.id === 'egg') {
    const w = state.wrecker;
    if (w && !state.swingsDone) {
      state.swingTimer -= dt;
      if (state.swingTimer <= 0 && state.swings < 3) {
        // Shove the ball toward the egg: set its previous position so its
        // velocity points at the pedestal.
        const ball = w.ball;
        const dx = 640 - ball.x, dy = 560 - ball.y;
        const d = Math.hypot(dx, dy) || 1;
        const speed = 420;
        ball.px = ball.x - (dx / d) * speed * (1 / 60);
        ball.py = ball.y - (dy / d) * speed * (1 / 60);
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
    // A flat deck across the gap, bolted at both cliffs, with a brace.
    makeBeam(world, 520, 640, 600, 634);
    makeBeam(world, 600, 634, 680, 634);
    makeBeam(world, 680, 634, 760, 640);
    makeBeam(world, 560, 638, 640, 668);
    makeBeam(world, 640, 668, 720, 638);
    boltToGround(world);
    // Put the ball on the deck, already rolling right.
    state.ball.x = 560; state.ball.y = 610;
    state.ball.px = state.ball.x - 90 * (1 / 60); state.ball.py = state.ball.y;
    return state;
  }
  if (name === 'tower') {
    const state = buildLevel(world, 'tower');
    // Pull the wrecking ball back and let it fly at the tower.
    const ball = state.wrecker.ball;
    ball.x = 560; ball.y = 260;
    ball.px = ball.x; ball.py = ball.y;
    // Give it a push toward the tower.
    ball.px = ball.x - 260 * (1 / 60);
    return state;
  }
  if (name === 'egg') {
    const state = buildLevel(world, 'egg');
    // An A-frame shelter over the egg, with a roof crate.
    makeBeam(world, 596, 606, 640, 540);
    makeBeam(world, 684, 606, 640, 540);
    makeBeam(world, 600, 606, 640, 580);
    makeBeam(world, 680, 606, 640, 580);
    makeBlock(world, 640, 524, 72, 40);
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
  boltToGround(world);
  state.ball.x = 620; state.ball.y = 606;
  state.ball.px = state.ball.x - 110 * (1 / 60); state.ball.py = state.ball.y;
  // A wobbling tower on the right cliff, mid-topple.
  const t1 = makeBlock(world, 900, 608, 64, 64);
  const t2 = makeBlock(world, 900, 544, 64, 64);
  const t3 = makeBlock(world, 900, 480, 64, 64);
  for (const p of t3.pts) { p.px = p.x - 60 * (1 / 60); }
  for (const p of t2.pts) { p.px = p.x - 30 * (1 / 60); }
  // A wheel cart waiting on the left cliff.
  makeWheel(world, 300, 612, 26);
  makeWheel(world, 380, 612, 26);
  makeBeam(world, 300, 612, 380, 612);
  return state;
}
