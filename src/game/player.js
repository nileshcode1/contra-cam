import { GRAVITY, MAX_FALL, PAL, PLAYER, WEAPONS } from "./constants.js";
import { moveBody } from "./world.js";
import { drawCommando } from "./sprites.js";

/**
 * The commando. Eight-way aiming, Contra-style: hold up to shoot skyward,
 * hold down in the air to shoot at your feet, hit the deck to go prone.
 */
export class Player {
  constructor(game) {
    this.game = game;
    this.w = PLAYER.w;
    this.h = PLAYER.h;
    this.lives = PLAYER.startLives;
    this.weapon = WEAPONS.rifle;
    this.reset(game.world.start);
  }

  reset(at) {
    this.x = at.x - this.w / 2;
    this.y = at.y - this.h;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.grounded = false;
    this.prone = false;
    this.dead = false;
    this.deadTimer = 0;
    this.fireCd = 0;
    this.invuln = PLAYER.invulnTime;
    this.anim = 0;
    this.frame = 0;
    this.coyote = 0;
    this.buffered = 0;
    this.jumpHeld = false;
    this.jumpAge = 0;
    this.aim = [1, 0];
    this.h = PLAYER.h;
  }

  get cx() {
    return this.x + this.w / 2;
  }
  get cy() {
    return this.y + this.h / 2;
  }

  /** Where the muzzle sits, in world space, for the current pose + aim. */
  muzzle() {
    const [ax, ay] = this.aim;
    if (this.prone) {
      return { x: this.cx + this.facing * 15, y: this.y + 6 };
    }
    const ox = this.x + 6 + this.facing * 0.5;
    const oy = this.y + 10;
    const len = 12;
    return { x: ox + ax * len, y: oy + ay * len };
  }

  computeAim(input) {
    let ax = this.facing;
    let ay = 0;
    if (input.up) {
      if (Math.abs(input.moveX) > 0.15) {
        ax = this.facing;
        ay = -1;
      } else {
        ax = 0;
        ay = -1;
      }
    } else if (input.down && !this.grounded) {
      if (Math.abs(input.moveX) > 0.15) {
        ax = this.facing;
        ay = 1;
      } else {
        ax = 0;
        ay = 1;
      }
    }
    const m = Math.hypot(ax, ay) || 1;
    this.aim = [ax / m, ay / m];
  }

  update(dt, input) {
    const { game } = this;

    if (this.dead) {
      this.deadTimer -= dt;
      this.vy = Math.min(this.vy + GRAVITY * dt, MAX_FALL);
      this.y += this.vy * dt;
      if (this.deadTimer <= 0) game.respawn();
      return;
    }

    this.invuln = Math.max(0, this.invuln - dt);
    this.fireCd = Math.max(0, this.fireCd - dt);

    // ---- facing / horizontal ----
    const want = input.moveX;
    if (Math.abs(want) > 0.12) {
      this.facing = want > 0 ? 1 : -1;
      const target = want * PLAYER.runSpeed * (this.prone ? 0 : 1);
      const a = PLAYER.accel * dt;
      this.vx += Math.max(-a, Math.min(a, target - this.vx));
    } else {
      const f = PLAYER.friction * dt;
      this.vx = Math.abs(this.vx) <= f ? 0 : this.vx - Math.sign(this.vx) * f;
    }

    // ---- prone ----
    const wantProne = input.down && this.grounded;
    if (wantProne && !this.prone) {
      this.prone = true;
      this.y += PLAYER.h - PLAYER.proneH;
      this.h = PLAYER.proneH;
      this.vx = 0;
    } else if (!wantProne && this.prone) {
      // Only stand back up if there is headroom.
      const ny = this.y - (PLAYER.h - PLAYER.proneH);
      if (!game.world.boxHitsSolid(this.x, ny, this.w, PLAYER.h)) {
        this.prone = false;
        this.y = ny;
        this.h = PLAYER.h;
      }
    }

    // ---- jump ----
    if (input.jump) this.buffered = PLAYER.jumpBuffer;
    this.buffered = Math.max(0, this.buffered - dt);
    this.coyote = Math.max(0, this.coyote - dt);

    const canJump = this.grounded || this.coyote > 0;
    if (this.buffered > 0 && canJump && !this.prone) {
      this.vy = PLAYER.jumpVel;
      this.grounded = false;
      this.coyote = 0;
      this.buffered = 0;
      this.jumpHeld = true;
      this.jumpAge = 0;
      game.sfx.jump();
      game.particles.dust(this.cx, this.y + this.h);
    }

    // Variable height: letting go early clips the arc. `jumpHold` is the *held*
    // signal (key down, or palm still open) — never the one-frame edge, or a
    // gesture jump would be cut short the instant it left the ground.
    if (this.jumpHeld) {
      this.jumpAge += dt;
      if (!input.jumpHold && this.vy < 0 && this.jumpAge >= PLAYER.minHold) {
        this.vy *= PLAYER.cutJump;
        this.jumpHeld = false;
      }
    }
    if (this.vy >= 0) this.jumpHeld = false;

    // ---- gravity + collide ----
    this.vy = Math.min(this.vy + GRAVITY * dt, MAX_FALL);
    const wasAir = !this.grounded;
    const dropThrough = input.down && input.jump;
    const hit = moveBody(this, game.world, dt, { dropThrough });
    this.grounded = hit.grounded;
    if (this.grounded) {
      this.coyote = PLAYER.coyote;
      if (wasAir && this.vy >= 0) game.particles.dust(this.cx, this.y + this.h);
    }

    // ---- aim + fire ----
    this.computeAim(input);
    if (input.fire && this.fireCd <= 0) this.shoot();

    // ---- animation ----
    const speed = Math.abs(this.vx);
    this.anim += dt * (2 + speed * 0.075);
    this.frame = Math.floor(this.anim * 6) % 4;

    // ---- hazards ----
    if (this.y > game.world.h + 8) this.kill("pit");
    if (this.x < game.cam.x - 4) {
      this.x = game.cam.x - 4;
      this.vx = Math.max(0, this.vx);
    }
  }

  shoot() {
    const w = this.weapon;
    const { game } = this;
    if (w.max && game.bullets.countFriendly() >= w.max) return;
    this.fireCd = w.cd;
    const m = this.muzzle();
    const [ax, ay] = this.aim;

    const fire = (vx, vy) =>
      game.bullets.spawn({
        x: m.x, y: m.y, vx, vy,
        dmg: w.dmg, friendly: true, pierce: w.pierce,
        kind: w.key === "laser" ? "laser" : "bullet",
        life: w.key === "laser" ? 1.1 : 1.5,
      });

    if (w.pellets) {
      const base = Math.atan2(ay, ax);
      for (let i = 0; i < w.pellets; i++) {
        const t = w.pellets === 1 ? 0 : i / (w.pellets - 1) - 0.5;
        const a = base + t * w.arc;
        fire(Math.cos(a) * w.speed, Math.sin(a) * w.speed);
      }
    } else {
      fire(ax * w.speed, ay * w.speed);
    }

    game.sfx.shoot(w.key);
    game.particles.muzzle(m.x, m.y, ax, ay);
    game.shake(w.key === "laser" ? 1.6 : 0.7);
  }

  giveWeapon(key) {
    this.weapon = WEAPONS[key] ?? WEAPONS.rifle;
    this.fireCd = 0;
  }

  hurt(cause) {
    if (this.dead || this.invuln > 0) return false;
    this.kill(cause);
    return true;
  }

  kill(cause) {
    if (this.dead) return;
    this.dead = true;
    this.deadTimer = PLAYER.respawnDelay;
    this.vy = cause === "pit" ? 0 : -190;
    this.vx = -this.facing * 40;
    this.prone = false;
    this.h = PLAYER.h;
    this.game.onPlayerDeath(cause);
  }

  draw(g, cam) {
    if (this.dead) {
      // spinning corpse
      g.save();
      g.translate(Math.round(this.cx - cam.x), Math.round(this.cy - cam.y));
      g.rotate(this.deadTimer * 9);
      drawCommando(g, -5, -11, { facing: 1, aim: [1, 0], frame: 4, air: true });
      g.restore();
      return;
    }
    if (this.invuln > 0 && Math.floor(this.invuln * 18) % 2 === 0) return;

    drawCommando(g, this.x - cam.x, this.y - cam.y, {
      facing: this.facing,
      aim: this.aim,
      frame: this.frame,
      prone: this.prone,
      air: !this.grounded,
      moving: Math.abs(this.vx) > 12,
      band: PAL.band,
      suitA: PAL.suitA,
      suitB: PAL.suitB,
    });
  }
}
