import { GRAVITY } from "./constants.js";

/** Fixed-size pool: sparks, smoke, debris, and floating score popups. */
export class Particles {
  constructor(max = 420) {
    this.p = Array.from({ length: max }, () => ({ life: 0 }));
    this.i = 0;
    this.texts = [];
  }

  _spawn() {
    const p = this.p[this.i];
    this.i = (this.i + 1) % this.p.length;
    return p;
  }

  emit(x, y, opts = {}) {
    const p = this._spawn();
    p.x = x;
    p.y = y;
    p.vx = opts.vx ?? 0;
    p.vy = opts.vy ?? 0;
    p.life = p.maxLife = opts.life ?? 0.4;
    p.size = opts.size ?? 2;
    p.color = opts.color ?? "#fff";
    p.grav = opts.grav ?? 0;
    p.fade = opts.fade ?? true;
    p.shrink = opts.shrink ?? false;
    return p;
  }

  burst(x, y, n, opts = {}) {
    for (let i = 0; i < n; i++) {
      const a = opts.angle != null
        ? opts.angle + (Math.random() - 0.5) * (opts.spread ?? Math.PI * 2)
        : Math.random() * Math.PI * 2;
      const sp = (opts.speed ?? 90) * (0.35 + Math.random() * 0.9);
      this.emit(x, y, {
        ...opts,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: (opts.life ?? 0.45) * (0.6 + Math.random() * 0.8),
        size: opts.size ?? (Math.random() < 0.3 ? 3 : 2),
      });
    }
  }

  explosion(x, y, scale = 1) {
    this.burst(x, y, Math.round(14 * scale), {
      speed: 130 * scale, color: "#ffd166", life: 0.42, grav: 260, size: 3,
    });
    this.burst(x, y, Math.round(10 * scale), {
      speed: 80 * scale, color: "#ff6b3d", life: 0.6, grav: 60, size: 4, shrink: true,
    });
    this.burst(x, y, Math.round(8 * scale), {
      speed: 45 * scale, color: "#5b6076", life: 0.9, grav: -20, size: 5, shrink: true,
    });
  }

  bloodSpark(x, y, dir) {
    this.burst(x, y, 7, {
      speed: 110, angle: dir > 0 ? 0 : Math.PI, spread: 1.9,
      color: "#ff3b30", life: 0.3, grav: 320, size: 2,
    });
  }

  muzzle(x, y, ax, ay) {
    const a = Math.atan2(ay, ax);
    this.burst(x, y, 4, {
      speed: 150, angle: a, spread: 0.7, color: "#fff2a8", life: 0.1, size: 2,
    });
  }

  dust(x, y) {
    this.burst(x, y, 5, {
      speed: 45, angle: -Math.PI / 2, spread: 2.2,
      color: "#a08a6d", life: 0.32, grav: 120, size: 2,
    });
  }

  text(x, y, str, color = "#ffd166") {
    this.texts.push({ x, y, str, color, life: 0.9, maxLife: 0.9 });
  }

  update(dt) {
    for (const p of this.p) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vy += (p.grav || 0) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y -= 22 * dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }
  }

  draw(g, cam) {
    for (const p of this.p) {
      if (p.life <= 0) continue;
      const k = p.life / p.maxLife;
      g.globalAlpha = p.fade ? Math.max(0, Math.min(1, k * 1.4)) : 1;
      const s = p.shrink ? Math.max(1, p.size * k) : p.size;
      g.fillStyle = p.color;
      g.fillRect(Math.round(p.x - cam.x - s / 2), Math.round(p.y - cam.y - s / 2), s, s);
    }
    g.globalAlpha = 1;

    g.font = "8px 'Press Start 2P', monospace";
    g.textAlign = "center";
    for (const t of this.texts) {
      g.globalAlpha = Math.min(1, (t.life / t.maxLife) * 1.6);
      g.fillStyle = t.color;
      g.fillText(t.str, Math.round(t.x - cam.x), Math.round(t.y - cam.y));
    }
    g.globalAlpha = 1;
    g.textAlign = "left";
  }

  clear() {
    for (const p of this.p) p.life = 0;
    this.texts.length = 0;
  }
}
