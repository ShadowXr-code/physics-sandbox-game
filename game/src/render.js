// Tumbleworks — rendering. One job: draw the world on canvas in a warm,
// hand-drawn flat style — cream sky, textured wood and metal, rope, dust —
// so a screenshot reads as a built scene, not a physics debug view.
import { PALETTE, WORLD } from './config.js';

export function drawBackground(ctx, w, h) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Sun with a hand-drawn wobble ring.
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.arc(1080, 90, 44, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e8b23a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(1080, 90, 54, 0.4, 2.2); ctx.stroke();
  ctx.beginPath(); ctx.arc(1080, 90, 54, 2.8, 4.6); ctx.stroke();

  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  cloud(ctx, 220, 110, 1); cloud(ctx, 620, 70, 0.7); cloud(ctx, 900, 170, 0.85);

  // Far and near hills.
  ctx.fillStyle = PALETTE.hillFar;
  ctx.beginPath(); ctx.moveTo(0, 560);
  ctx.quadraticCurveTo(220, 480, 480, 545);
  ctx.quadraticCurveTo(760, 600, 1080, 520);
  ctx.quadraticCurveTo(1220, 490, 1280, 540);
  ctx.lineTo(1280, 720); ctx.lineTo(0, 720); ctx.fill();
  ctx.fillStyle = PALETTE.hillNear;
  ctx.beginPath(); ctx.moveTo(0, 610);
  ctx.quadraticCurveTo(300, 560, 640, 605);
  ctx.quadraticCurveTo(980, 645, 1280, 590);
  ctx.lineTo(1280, 720); ctx.lineTo(0, 720); ctx.fill();
}

function cloud(ctx, x, y, s) {
  ctx.beginPath();
  ctx.arc(x, y, 26 * s, 0, Math.PI * 2);
  ctx.arc(x + 24 * s, y - 8 * s, 20 * s, 0, Math.PI * 2);
  ctx.arc(x + 48 * s, y, 24 * s, 0, Math.PI * 2);
  ctx.fill();
}

export function drawGround(ctx, world) {
  for (const s of world.segments) {
    // Earth body.
    ctx.strokeStyle = PALETTE.ground;
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
    // Grass top.
    ctx.strokeStyle = PALETTE.groundTop;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1 - 8); ctx.lineTo(s.x2, s.y2 - 8); ctx.stroke();
    // Grass tufts.
    ctx.strokeStyle = PALETTE.groundTop;
    ctx.lineWidth = 2;
    const len = Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
    const n = Math.floor(len / 46);
    for (let i = 0; i <= n; i++) {
      const t = i / Math.max(1, n);
      const x = s.x1 + (s.x2 - s.x1) * t, y = s.y1 + (s.y2 - s.y1) * t - 8;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 3, y - 9); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 4, y); ctx.lineTo(x + 7, y - 8); ctx.stroke();
    }
  }
}

// Draw every part. `ghost` is the placement preview, if any.
export function drawParts(ctx, world, ghost) {
  for (const part of world.parts) {
    if (part.kind === 'beam') drawBeam(ctx, part);
    else if (part.kind === 'block') drawBlock(ctx, part);
    else if (part.kind === 'wheel') drawWheel(ctx, part);
    else if (part.kind === 'rope') drawRope(ctx, part);
    else if (part.kind === 'ball') drawBall(ctx, part.pts[0], part.meta.r, PALETTE.ball);
    else if (part.kind === 'egg') drawEgg(ctx, part.pts[0], part.meta.r);
    else if (part.kind === 'wrecker') drawWrecker(ctx, part);
  }
  if (ghost) drawGhost(ctx, ghost);
}

function drawBeam(ctx, part) {
  const [a, b] = part.pts;
  if (a.dead || b.dead) return;
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(a.x, a.y); ctx.rotate(ang);
  // Plank body with rounded ends.
  ctx.fillStyle = PALETTE.wood;
  roundRect(ctx, -2, -6, len + 4, 12, 5); ctx.fill();
  ctx.strokeStyle = PALETTE.woodDark; ctx.lineWidth = 2;
  roundRect(ctx, -2, -6, len + 4, 12, 5); ctx.stroke();
  // Wood grain.
  ctx.strokeStyle = 'rgba(138,95,51,0.7)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(4, -2.5); ctx.lineTo(len - 4, -2.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(4, 2.5); ctx.lineTo(len - 4, 2.5); ctx.stroke();
  // Bolt heads at the ends.
  ctx.fillStyle = PALETTE.metalDark;
  ctx.beginPath(); ctx.arc(4, 0, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(len - 4, 0, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawBlock(ctx, part) {
  const pts = part.pts.filter((p) => !p.dead);
  if (pts.length < 3) return;
  // A crate whose links snapped has torn apart: its corners are flung
  // wide, and drawing the quad would stretch a giant beam across the
  // screen. A shattered crate simply is not drawn (its particles are
  // swept away with it); the collapse reads as debris, not a glitch.
  const span = Math.max(
    Math.hypot(pts[0].x - pts[2].x, pts[0].y - pts[2].y),
    Math.hypot(pts[1].x - pts[3].x, pts[1].y - pts[3].y),
  );
  if (span > 150) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = PALETTE.woodLight;
  ctx.fill();
  ctx.strokeStyle = PALETTE.woodDark; ctx.lineWidth = 3; ctx.stroke();
  // Plank seams + grain.
  ctx.strokeStyle = 'rgba(138,95,51,0.6)'; ctx.lineWidth = 1.2;
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  for (const p of pts) {
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p.x, p.y); ctx.stroke();
  }
  ctx.fillStyle = PALETTE.metalDark;
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill();
}

function drawWheel(ctx, part) {
  const [hub, ...rim] = part.pts;
  if (hub.dead) return;
  const r = part.meta.r;
  // Tyre.
  ctx.fillStyle = PALETTE.wheel;
  ctx.beginPath(); ctx.arc(hub.x, hub.y, r + 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5b4636';
  ctx.beginPath(); ctx.arc(hub.x, hub.y, r - 3, 0, Math.PI * 2); ctx.fill();
  // Spokes.
  ctx.strokeStyle = PALETTE.woodLight; ctx.lineWidth = 3;
  for (const p of rim) {
    if (p.dead) continue;
    ctx.beginPath(); ctx.moveTo(hub.x, hub.y); ctx.lineTo(p.x, p.y); ctx.stroke();
  }
  // Hub cap.
  ctx.fillStyle = PALETTE.metal;
  ctx.beginPath(); ctx.arc(hub.x, hub.y, 7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = PALETTE.metalDark; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(hub.x, hub.y, 7, 0, Math.PI * 2); ctx.stroke();
}

function drawRope(ctx, part) {
  const pts = part.pts.filter((p) => !p.dead);
  if (pts.length < 2) return;
  ctx.strokeStyle = PALETTE.rope; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  // Twist ticks.
  ctx.strokeStyle = 'rgba(120,90,40,0.8)'; ctx.lineWidth = 1.4;
  for (let i = 1; i < pts.length - 1; i += 2) {
    const p = pts[i], q = pts[i + 1];
    ctx.beginPath(); ctx.moveTo(p.x - 2, p.y + 2); ctx.lineTo(q.x + 2, q.y - 2); ctx.stroke();
  }
}

function drawBall(ctx, p, r, color) {
  if (!p || p.dead) return;
  const g = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
  g.addColorStop(0, '#f08070');
  g.addColorStop(0.5, color);
  g.addColorStop(1, '#8f2418');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(58,46,40,0.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  // Shine.
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(p.x - r * 0.35, p.y - r * 0.45, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2); ctx.fill();
}

function drawEgg(ctx, p, r) {
  if (!p || p.dead) return;
  ctx.fillStyle = PALETTE.egg;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.85, r, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#cbb98f'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.85, r, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#d8c49a';
  ctx.beginPath(); ctx.arc(p.x - 3, p.y - 2, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(p.x + 4, p.y + 4, 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(p.x + 1, p.y - 6, 1.2, 0, Math.PI * 2); ctx.fill();
}

function drawWrecker(ctx, part) {
  const [anchor, ball] = part.pts;
  if (!ball || ball.dead) return;
  // Chain from the crane anchor down to the ball.
  ctx.strokeStyle = PALETTE.metalDark; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(anchor.x, anchor.y); ctx.lineTo(ball.x, ball.y); ctx.stroke();
  // Crane arm.
  ctx.strokeStyle = PALETTE.metal; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(anchor.x - 70, anchor.y - 46); ctx.lineTo(anchor.x + 10, anchor.y); ctx.stroke();
  ctx.fillStyle = PALETTE.metalDark;
  ctx.fillRect(anchor.x - 78, anchor.y - 58, 18, 18);
  drawBall(ctx, ball, 26, '#4a5560');
  // Spikes read as weight, not menace.
  ctx.fillStyle = '#2f3840';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 26, ball.y + Math.sin(a) * 26, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

// The placement preview: translucent shape + weld dots + length readout.
function drawGhost(ctx, ghost) {
  ctx.save();
  ctx.globalAlpha = 0.55;
  if (ghost.kind === 'beam' && ghost.to) {
    ctx.strokeStyle = PALETTE.wood; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(ghost.from.x, ghost.from.y); ctx.lineTo(ghost.to.x, ghost.to.y); ctx.stroke();
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.moveTo(ghost.from.x, ghost.from.y); ctx.lineTo(ghost.to.x, ghost.to.y); ctx.stroke();
    ctx.setLineDash([]);
  } else if (ghost.kind === 'block') {
    ctx.fillStyle = PALETTE.woodLight;
    ctx.fillRect(ghost.x - 32, ghost.y - 32, 64, 64);
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1.5;
    ctx.strokeRect(ghost.x - 32, ghost.y - 32, 64, 64);
  } else if (ghost.kind === 'wheel' || ghost.kind === 'ball' || ghost.kind === 'egg') {
    const r = ghost.kind === 'wheel' ? 26 : ghost.kind === 'ball' ? 18 : 12;
    ctx.fillStyle = ghost.kind === 'egg' ? PALETTE.egg : PALETTE.ball;
    ctx.beginPath(); ctx.arc(ghost.x, ghost.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PALETTE.ink; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(ghost.x, ghost.y, r, 0, Math.PI * 2); ctx.stroke();
  } else if (ghost.kind === 'rope' && ghost.to) {
    ctx.strokeStyle = PALETTE.rope; ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(ghost.from.x, ghost.from.y); ctx.lineTo(ghost.to.x, ghost.to.y); ctx.stroke();
    ctx.setLineDash([]);
  }
  // Weld dots where the part would join the build.
  ctx.globalAlpha = 1;
  ctx.fillStyle = PALETTE.flag;
  for (const w of ghost.welds ?? []) {
    ctx.beginPath(); ctx.arc(w.x, w.y, 6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(w.x, w.y, 6, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export { WORLD };
