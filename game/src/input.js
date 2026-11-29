// Tumbleworks — input. One job: turn mouse, touch and keyboard into
// placements, grabs and erases on the canvas, with a ghost preview that
// shows exactly what will be built and where it will weld.

import { WORLD } from './config.js';

const TOOL_KEYS = { 1: 'beam', 2: 'block', 3: 'wheel', 4: 'rope', 5: 'ball', 6: 'egg' };

export class Input {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.dragging = false;
    this.dragStart = null;   // {x, y} world coords
    this.grabbed = null;     // particle being dragged
    this.lastCursor = null;  // for fling velocity on release
    this.cursor = { x: 0, y: 0 };
    this.angle = 0;          // block placement angle

    canvas.addEventListener('pointerdown', (e) => this.onDown(e));
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('pointerleave', () => { this.cursor = null; });
    window.addEventListener('keydown', (e) => this.onKey(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  toWorld(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * WORLD.width;
    const y = ((e.clientY - rect.top) / rect.height) * WORLD.height;
    return this.game.snapEnabled ? this.snap(x, y) : { x, y };
  }

  snap(x, y) {
    const g = WORLD.grid;
    return { x: Math.round(x / g) * g, y: Math.round(y / g) * g };
  }

  onDown(e) {
    this.game.sound.ensure();
    const p = this.toWorld(e);
    this.dragging = true;
    this.dragStart = p;
    this.lastCursor = p;
    const tool = this.game.tool;
    if (tool === 'grab') {
      const target = this.game.world.nearestParticle(p.x, p.y, 40);
      if (target && !target.pinned) this.grabbed = target;
    } else if (tool === 'erase') {
      this.game.eraseAt(p.x, p.y);
    }
  }

  onMove(e) {
    const p = this.toWorld(e);
    this.cursor = p;
    if (!this.dragging) return;
    if (this.grabbed) {
      // Verlet grab: pin the particle to the cursor, keep its velocity
      // from the cursor's own motion so a fling throws it.
      const vx = (p.x - this.lastCursor.x) * 60;
      const vy = (p.y - this.lastCursor.y) * 60;
      this.grabbed.x = p.x; this.grabbed.y = p.y;
      this.grabbed.px = p.x - vx * (1 / 60);
      this.grabbed.py = p.y - vy * (1 / 60);
    } else if (this.game.tool === 'erase') {
      this.game.eraseAt(p.x, p.y);
    }
    this.lastCursor = p;
  }

  onUp(e) {
    if (!this.dragging) return;
    this.dragging = false;
    const p = this.toWorld(e);
    if (this.grabbed) {
      const speed = Math.hypot(this.grabbed.x - this.grabbed.px, this.grabbed.y - this.grabbed.py) * 60;
      const g = this.grabbed;
      this.grabbed = null; this.dragStart = null;
      this.game.onReleaseGrab(g, speed);
      return;
    }
    const tool = this.game.tool;
    const start = this.dragStart;
    this.dragStart = null;
    if (!start) return;
    if (tool === 'beam' || tool === 'rope') {
      const len = Math.hypot(p.x - start.x, p.y - start.y);
      if (len > 24) this.game.placePart(tool, start.x, start.y, p.x, p.y);
    } else if (tool === 'block') {
      this.game.placePart('block', p.x, p.y, 0, 0, this.angle);
    } else if (tool === 'wheel' || tool === 'ball' || tool === 'egg') {
      this.game.placePart(tool, p.x, p.y, 0, 0);
    }
  }

  onKey(e) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const tool = TOOL_KEYS[e.key];
    if (tool) { this.game.setTool(tool); return; }
    if (e.key === ' ') { e.preventDefault(); this.game.togglePause(); }
    else if (e.key === 'g' || e.key === 'G') this.game.toggleGrid();
    else if (e.key === 'r' || e.key === 'R') { this.angle = (this.angle + Math.PI / 12) % (Math.PI * 2); }
    else if (e.key === 'Delete' || e.key === 'Backspace') this.game.setTool('erase');
    else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); this.game.undo(); }
    else if (e.key === 'Escape') this.game.setTool('beam');
  }

  // The ghost preview for the renderer: shape + weld points.
  ghost() {
    const tool = this.game.tool;
    if (!this.cursor) return null;
    const world = this.game.world;
    if (tool === 'beam' || tool === 'rope') {
      if (!this.dragging || !this.dragStart) return null;
      const welds = [];
      for (const pt of [this.dragStart, this.cursor]) {
        const near = world.nearestParticle(pt.x, pt.y, WORLD.snapRadius);
        if (near) welds.push(near);
      }
      return { kind: tool, from: this.dragStart, to: this.cursor, welds };
    }
    const welds = [];
    const near = world.nearestParticle(this.cursor.x, this.cursor.y, WORLD.snapRadius);
    if (near && (tool === 'beam' || tool === 'block')) welds.push(near);
    return { kind: tool, x: this.cursor.x, y: this.cursor.y, welds };
  }
}
