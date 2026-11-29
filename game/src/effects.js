// Tumbleworks — effects. One job: the visible consequences of force — dust
// where wood hits earth, rings where weight lands, chips where links snap,
// and floating words for wins and losses. All particles, no images.

export class Effects {
  constructor() {
    this.dust = [];   // {x,y,vx,vy,life,max,size,color}
    this.rings = [];  // {x,y,r,life,max}
    this.texts = [];  // {x,y,str,color,life,max}
    this.chips = [];  // {x,y,vx,vy,rot,vr,life,max,w,h,color}
  }

  burst(x, y, n, color, speed = 120) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.dust.push({
        x, y,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
        life: 0, max: 0.5 + Math.random() * 0.5,
        size: 3 + Math.random() * 5, color,
      });
    }
  }

  ring(x, y, color = 'rgba(58,46,40,0.55)') {
    this.rings.push({ x, y, r: 6, life: 0, max: 0.45, color });
  }

  chipBurst(x, y, color) {
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 160;
      this.chips.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 12,
        life: 0, max: 0.7 + Math.random() * 0.4,
        w: 4 + Math.random() * 6, h: 3 + Math.random() * 4, color,
      });
    }
  }

  floatText(x, y, str, color = '#3a2e28') {
    this.texts.push({ x, y, str, color, life: 0, max: 1.6 });
  }

  update(dt) {
    for (const d of this.dust) {
      d.life += dt;
      d.x += d.vx * dt; d.y += d.vy * dt;
      d.vy += 260 * dt; d.vx *= 0.98;
      if (d.y > 632) { d.y = 632; d.vy = 0; d.vx *= 0.9; }
    }
    for (const r of this.rings) { r.life += dt; r.r += 260 * dt; }
    for (const c of this.chips) {
      c.life += dt;
      c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 500 * dt; c.rot += c.vr * dt;
      if (c.y > 636) { c.y = 636; c.vy *= -0.35; c.vx *= 0.7; }
    }
    for (const t of this.texts) { t.life += dt; t.y -= 34 * dt; }
    this.dust = this.dust.filter((d) => d.life < d.max);
    this.rings = this.rings.filter((r) => r.life < r.max);
    this.chips = this.chips.filter((c) => c.life < c.max);
    this.texts = this.texts.filter((t) => t.life < t.max);
  }

  draw(ctx) {
    for (const d of this.dust) {
      const a = 1 - d.life / d.max;
      ctx.globalAlpha = a * 0.75;
      ctx.fillStyle = d.color;
      ctx.beginPath(); ctx.arc(d.x, d.y, d.size * (1 + d.life), 0, Math.PI * 2); ctx.fill();
    }
    for (const r of this.rings) {
      const a = 1 - r.life / r.max;
      ctx.globalAlpha = a;
      ctx.strokeStyle = r.color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2); ctx.stroke();
    }
    for (const c of this.chips) {
      const a = 1 - c.life / c.max;
      ctx.globalAlpha = a;
      ctx.fillStyle = c.color;
      ctx.save();
      ctx.translate(c.x, c.y); ctx.rotate(c.rot);
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const t of this.texts) {
      const a = t.life < 0.3 ? t.life / 0.3 : 1 - Math.max(0, (t.life - 0.9) / 0.7);
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = 'bold 26px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineWidth = 5; ctx.strokeStyle = '#fbf3df';
      ctx.strokeText(t.str, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.str, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
}
