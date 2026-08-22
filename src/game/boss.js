import { SCORE, TILE } from "./constants.js";
import { drawBoss } from "./sprites.js";

const MAX_HP = 70;

/**
 * "IRON JAW" — the gate guardian. Three escalating attack patterns, only the
 * glowing core takes damage, so you have to get in front of it.
 */
export class Boss {
  constructor(game, x, y) {
    this.game = game;
    this.w = 72;
    this.h = 56;
    this.x = x - this.w / 2;
    this.y = y - this.h - TILE * 0;
    this.hp = MAX_HP;
    this.maxHp = MAX_HP;
    this.t = 0;
    this.hurtT = 0;
    this.dead = false;
    this.dying = 0;
    this.contact = true;
    this.score = SCORE.boss;
    this.big = true;
    this.dir = -1;
    this.speed = 26;
    this.homeX = this.x;
    this.cdMain = 1.4;
    this.cdSweep = 2.6;
    this.cdMissile = 3.4;
    this.deathSeq = 0;
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  get phase() {
    const f = this.hp / this.maxHp;
    return f > 0.66 ? 0 : f > 0.33 ? 1 : 2;
  }

  /**
   * Only the core takes damage; the hull shrugs bullets off. The core sits on
   * the *front* face and pokes 3px proud of the hull, so a shot arriving from
   * the left reaches it before the armour can eat it — and its vertical band
   * covers a standing commando's muzzle height, so no jumping is required.
   */
  coreBox() {
    return { x: this.x - 3, y: this.y + 10, w: 30, h: 36 };
  }

  hitTest(b) {
    const c = this.coreBox();
    return b.x > c.x && b.x < c.x + c.w && b.y > c.y && b.y < c.y + c.h;
  }

  hullTest(b) {
    return b.x > this.x && b.x < this.x + this.w && b.y > this.y && b.y < this.y + this.h;
  }

  hit(dmg) {
    if (this.dead || this.dying > 0) return false;
    this.hp -= dmg;
    this.hurtT = 0.06;
    this.game.sfx.hitEnemy();
    this.game.particles.burst(this.x + 11, this.y + 28, 6, {
      speed: 90, color: "#38d9ff", life: 0.22,
    });
    if (this.hp <= 0) {
      this.hp = 0;
      this.dying = 2.2;
      this.game.onBossDown();
    }
    return true;
  }

  update(dt) {
    this.t += dt;
    this.hurtT = Math.max(0, this.hurtT - dt);

    if (this.dying > 0) {
      this.dying -= dt;
      this.deathSeq += dt;
      if (this.deathSeq > 0.14) {
        this.deathSeq = 0;
        const px = this.x + Math.random() * this.w;
        const py = this.y + Math.random() * this.h;
        this.game.particles.explosion(px, py, 1.1);
        this.game.sfx.explode(false);
        this.game.shake(3);
      }
      if (this.dying <= 0) {
        this.dead = true;
        this.game.particles.explosion(this.cx, this.cy, 3);
        this.game.sfx.explode(true);
        this.game.shake(9);
        this.game.addScore(this.score, this.cx, this.y);
        this.game.onBossDead();
      }
      return;
    }

    // Drift back and forth across the arena.
    const p = this.game.player;
    const span = 58 + this.phase * 22;
    this.x += this.dir * this.speed * (1 + this.phase * 0.45) * dt;
    if (this.x < this.homeX - span) this.dir = 1;
    if (this.x > this.homeX + span) this.dir = -1;

    const aimAt = (speed, spread, count, from) => {
      const a0 = Math.atan2(p.cy - from.y, p.cx - from.x);
      for (let i = 0; i < count; i++) {
        const t = count === 1 ? 0 : i / (count - 1) - 0.5;
        const a = a0 + t * spread;
        this.game.bullets.spawn({
          x: from.x, y: from.y,
          vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
          friendly: false, life: 4, r: 3,
        });
      }
      this.game.sfx.enemyShoot();
      this.game.particles.muzzle(from.x, from.y, Math.cos(a0), Math.sin(a0));
    };

    // Pattern 1 — aimed volley from the main cannon.
    this.cdMain -= dt;
    if (this.cdMain <= 0) {
      this.cdMain = [1.5, 1.15, 0.85][this.phase];
      aimAt(190, 0.34, 1 + this.phase, { x: this.x + 10, y: this.y + 6 });
    }

    // Pattern 2 — radial sweep from the core.
    this.cdSweep -= dt;
    if (this.cdSweep <= 0) {
      this.cdSweep = [3.4, 2.6, 1.9][this.phase];
      const n = 7 + this.phase * 3;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (0.55 + (i / (n - 1)) * 0.9);
        this.game.bullets.spawn({
          x: this.cx, y: this.y + 24,
          vx: Math.cos(a) * 150, vy: Math.sin(a) * 150,
          friendly: false, life: 4, r: 3,
        });
      }
      this.game.sfx.enemyShoot();
      this.game.shake(2);
    }

    // Pattern 3 — lobbed bombs from the shoulder pods (phase 1+).
    this.cdMissile -= dt;
    if (this.cdMissile <= 0 && this.phase >= 1) {
      this.cdMissile = this.phase >= 2 ? 1.6 : 2.4;
      for (const ox of [54, 66]) {
        this.game.bullets.spawn({
          x: this.x + ox, y: this.y + 12,
          vx: (p.cx - (this.x + ox)) * 0.55, vy: -170,
          friendly: false, kind: "bomb", life: 5, r: 3,
        });
      }
      this.game.sfx.enemyShoot();
    }
  }

  draw(g, cam) {
    drawBoss(g, this.x - cam.x, this.y - cam.y, {
      t: this.t,
      hurt: this.hurtT,
      aim: [this.game.player.cx - this.cx, this.game.player.cy - this.cy],
      phase: this.phase,
      dying: this.dying > 0,
    });
  }
}
