import { GRAVITY, MAX_FALL, PAL, SCORE, TILE } from "./constants.js";
import { moveBody } from "./world.js";
import { drawCommando, drawDrone, drawTurret } from "./sprites.js";

class Enemy {
  constructor(game, x, y) {
    this.game = game;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.dead = false;
    this.hurtT = 0;
    this.t = Math.random() * 6;
    this.contact = true;
    this.gravity = true;
    this.hp = 1;
    this.score = 100;
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  toPlayer() {
    const p = this.game.player;
    return { dx: p.cx - this.cx, dy: p.cy - this.cy };
  }

  aimAtPlayer(speed, spreadRad = 0) {
    const { dx, dy } = this.toPlayer();
    let a = Math.atan2(dy, dx) + (Math.random() - 0.5) * spreadRad;
    return [Math.cos(a) * speed, Math.sin(a) * speed];
  }

  fireAt(x, y, vx, vy, kind = "bullet") {
    this.game.bullets.spawn({ x, y, vx, vy, friendly: false, kind, life: 3 });
    this.game.sfx.enemyShoot();
  }

  hit(dmg) {
    if (this.dead) return false;
    this.hp -= dmg;
    this.hurtT = 0.07;
    if (this.hp <= 0) {
      this.die();
      return true;
    }
    this.game.sfx.hitEnemy();
    this.game.particles.burst(this.cx, this.cy, 4, { speed: 70, color: "#ffd166", life: 0.2 });
    return true;
  }

  die() {
    this.dead = true;
    const { game } = this;
    game.addScore(this.score, this.cx, this.y);
    game.particles.explosion(this.cx, this.cy, this.big ? 1.5 : 1);
    game.sfx.explode(!!this.big);
    game.shake(this.big ? 5 : 2.2);
    game.kills++;
  }

  step(dt) {
    this.t += dt;
    this.hurtT = Math.max(0, this.hurtT - dt);
    if (this.gravity) {
      this.vy = Math.min(this.vy + GRAVITY * dt, MAX_FALL);
      const hit = moveBody(this, this.game.world, dt);
      this.grounded = hit.grounded;
      this.hitWall = hit.hitX;
    } else {
      this.x += this.vx * dt;
      this.y += this.vy * dt;
    }
  }
}

/** Walks a beat, shoots when you line up with it. */
export class Soldier extends Enemy {
  constructor(game, x, y) {
    super(game, x, y);
    this.w = 10;
    this.h = 22;
    this.hp = 1;
    this.score = SCORE.soldier;
    this.dir = -1;
    this.speed = 44;
    this.cd = 0.6 + Math.random() * 0.9;
    this.frame = 0;
    this.anim = 0;
    this.x = x - this.w / 2;
    this.y -= this.h;
  }

  update(dt) {
    const { dx, dy } = this.toPlayer();
    // Face the player once they are close, otherwise patrol.
    const engaged = Math.abs(dx) < 190 && Math.abs(dy) < 40;
    if (engaged) this.dir = dx > 0 ? 1 : -1;

    this.vx = engaged && Math.abs(dx) < 70 ? 0 : this.dir * this.speed;
    this.step(dt);

    // Turn at walls and at the edge of the floor.
    const ahead = this.x + (this.dir > 0 ? this.w + 2 : -2);
    const footRow = Math.floor((this.y + this.h + 2) / TILE);
    const floorAhead = this.game.world.at(Math.floor(ahead / TILE), footRow) !== 0;
    if (this.hitWall || (this.grounded && !floorAhead)) this.dir *= -1;

    this.anim += dt * (Math.abs(this.vx) > 2 ? 7 : 0);
    this.frame = Math.floor(this.anim) % 4;

    this.cd -= dt;
    if (engaged && this.cd <= 0) {
      this.cd = 1.15 + Math.random() * 0.7;
      const [vx, vy] = this.aimAtPlayer(155, 0.16);
      this.fireAt(this.cx + this.dir * 9, this.y + 10, vx, vy);
      this.game.particles.muzzle(this.cx + this.dir * 11, this.y + 10, this.dir, 0);
    }
  }

  draw(g, cam) {
    drawCommando(g, this.x - cam.x, this.y - cam.y, {
      facing: this.dir,
      aim: [1, 0],
      frame: this.frame,
      moving: Math.abs(this.vx) > 2,
      air: !this.grounded,
      skin: this.hurtT > 0 ? "#fff" : PAL.enemySkin,
      band: this.hurtT > 0 ? "#fff" : "#f2c14e",
      suitA: this.hurtT > 0 ? "#fff" : PAL.enemyA,
      suitB: this.hurtT > 0 ? "#fff" : PAL.enemyB,
      gun: this.hurtT > 0 ? "#fff" : "#8a97bd",
    });
  }
}

/** No gun, no brakes. Closes distance and hops gaps. */
export class Runner extends Enemy {
  constructor(game, x, y) {
    super(game, x, y);
    this.w = 10;
    this.h = 20;
    this.hp = 1;
    this.score = SCORE.runner;
    this.speed = 104;
    this.dir = -1;
    this.anim = 0;
    this.frame = 0;
    this.x = x - this.w / 2;
    this.y -= this.h;
  }

  update(dt) {
    const { dx } = this.toPlayer();
    this.dir = dx > 0 ? 1 : -1;
    this.vx = this.dir * this.speed;

    // Hop when the floor runs out or something blocks the charge.
    const ahead = this.x + (this.dir > 0 ? this.w + 3 : -3);
    const footRow = Math.floor((this.y + this.h + 2) / TILE);
    const floorAhead = this.game.world.at(Math.floor(ahead / TILE), footRow) !== 0;
    if (this.grounded && (!floorAhead || this.hitWall)) this.vy = -250;

    this.step(dt);
    this.anim += dt * 13;
    this.frame = Math.floor(this.anim) % 4;
  }

  draw(g, cam) {
    drawCommando(g, this.x - cam.x, this.y - cam.y, {
      facing: this.dir,
      aim: [1, 0.35],
      frame: this.frame,
      moving: true,
      air: !this.grounded,
      skin: this.hurtT > 0 ? "#fff" : PAL.enemySkin,
      band: this.hurtT > 0 ? "#fff" : "#ff3b30",
      suitA: this.hurtT > 0 ? "#fff" : "#8c5a2b",
      suitB: this.hurtT > 0 ? "#fff" : "#5a3618",
      gun: this.hurtT > 0 ? "#fff" : "#3a4260",
    });
  }
}

/** Bolted down, aims true, fires in bursts. */
export class Turret extends Enemy {
  constructor(game, x, y) {
    super(game, x, y);
    this.w = 20;
    this.h = 20;
    this.hp = 4;
    this.score = SCORE.turret;
    this.gravity = true;
    this.contact = false;
    this.cd = 1.2;
    this.burst = 0;
    this.aim = [-1, 0];
    this.x = x - this.w / 2;
    this.y -= this.h;
  }

  update(dt) {
    this.step(dt);
    const { dx, dy } = this.toPlayer();
    const range = Math.hypot(dx, dy);
    if (range < 300) {
      const a = Math.atan2(dy, dx);
      this.aim = [Math.cos(a), Math.sin(a)];
      this.cd -= dt;
      if (this.cd <= 0) {
        if (this.burst <= 0) this.burst = 3;
        this.cd = this.burst > 1 ? 0.16 : 1.8 + Math.random() * 0.5;
        this.burst--;
        const [vx, vy] = this.aimAtPlayer(180, 0.1);
        this.fireAt(this.cx + this.aim[0] * 14, this.y + 8 + this.aim[1] * 14, vx, vy);
        this.game.particles.muzzle(this.cx + this.aim[0] * 16, this.y + 8 + this.aim[1] * 16, this.aim[0], this.aim[1]);
      }
    }
  }

  draw(g, cam) {
    drawTurret(g, this.x - cam.x, this.y - cam.y, { aim: this.aim, hurt: this.hurtT });
  }
}

/** Hovers overhead and drops bombs. */
export class Drone extends Enemy {
  constructor(game, x, y) {
    super(game, x, y);
    this.w = 20;
    this.h = 15;
    this.hp = 2;
    this.score = SCORE.drone;
    this.gravity = false;
    this.x = x - this.w / 2;
    this.homeY = y - 40;
    this.cd = 1.1 + Math.random();
  }

  update(dt) {
    this.t += dt;
    this.hurtT = Math.max(0, this.hurtT - dt);
    const p = this.game.player;
    const targetX = p.cx - this.w / 2;
    const targetY = Math.min(this.homeY, p.y - 74) + Math.sin(this.t * 2.2) * 9;

    this.x += (targetX - this.x) * Math.min(1, dt * 1.35);
    this.y += (targetY - this.y) * Math.min(1, dt * 2.4);

    this.cd -= dt;
    const near = Math.abs(p.cx - this.cx) < 90 && p.cy > this.cy;
    if (this.cd <= 0 && near) {
      this.cd = 1.5 + Math.random() * 0.6;
      this.fireAt(this.cx, this.y + this.h, (Math.random() - 0.5) * 30, 90, "bomb");
    }
  }

  draw(g, cam) {
    drawDrone(g, this.x - cam.x, this.y - cam.y, { t: this.t, hurt: this.hurtT });
  }
}

export const ENEMY_TYPES = { soldier: Soldier, runner: Runner, turret: Turret, drone: Drone };
