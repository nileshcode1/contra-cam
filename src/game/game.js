import { TILE, VIEW_H, VIEW_W } from "./constants.js";
import { World } from "./world.js";
import { Player } from "./player.js";
import { Bullets, hits } from "./bullets.js";
import { Particles } from "./particles.js";
import { ENEMY_TYPES } from "./enemies.js";
import { Boss } from "./boss.js";
import { Pickup } from "./pickups.js";
import { drawBackground, drawHud, drawTiles } from "./render.js";

const PICKUP_KINDS = new Set(["spread", "machine", "laser"]);
const MAX_LIVE_ENEMIES = 7;

export class Game {
  constructor({ canvas, sfx, input }) {
    this.canvas = canvas;
    this.g = canvas.getContext("2d");
    this.g.imageSmoothingEnabled = false;
    this.sfx = sfx;
    this.input = input;
    this.world = new World();
    this.state = "title";
    this.onStateChange = () => {};
    this.reset();
  }

  reset() {
    this.player = new Player(this);
    this.bullets = new Bullets(this.world);
    this.particles = new Particles();
    this.entities = [];
    this.boss = null;
    this.bossBeaten = false;
    this.bossMarker = this.world.markers.find((m) => m.kind === "boss") || null;
    this.spawners = this.world.markers
      .filter((m) => m.kind !== "boss")
      .map((m) => ({ ...m, used: false }));
    this.cam = { x: 0, y: 0 };
    this.camMin = 0;
    this.score = 0;
    this.kills = 0;
    this.time = 0;
    this.shakeAmt = 0;
    this.hintT = 7;
    this.banner = { text: "", color: "#fff", t: 0 };
    this.waveT = 6;
    this.endT = 0;
    this.bossLock = null;
  }

  setState(s) {
    if (this.state === s) return;
    this.state = s;
    this.onStateChange(s);
  }

  startRun() {
    this.reset();
    this.setState("playing");
    this.say("MISSION START", "#b6ff3b");
  }

  say(text, color = "#ffd166", t = 2) {
    this.banner = { text, color, t };
  }

  flashWeapon(name) {
    this.say(name + " GET", "#b6ff3b", 1.8);
  }

  shake(a) {
    this.shakeAmt = Math.min(9, this.shakeAmt + a);
  }

  addScore(n, x, y, label) {
    this.score += n;
    if (x != null) this.particles.text(x, y, label || `+${n}`, label ? "#b6ff3b" : "#ffd166");
  }

  // ---------------------------------------------------------------- step

  step(dt) {
    if (this.state !== "playing") return;
    this.time += dt;
    this.hintT = Math.max(0, this.hintT - dt);
    this.banner.t = Math.max(0, this.banner.t - dt);
    this.shakeAmt *= Math.pow(0.0015, dt);
    this.sfx.music(dt);

    const input = this.input.sample();
    this.player.update(dt, input);

    this.updateCamera(dt);
    this.spawn(dt);

    for (const e of this.entities) if (!e.dead) e.update(dt);
    if (this.boss && !this.boss.dead) this.boss.update(dt);

    this.bullets.update(dt);
    this.collide();
    this.particles.update(dt);

    // cull
    this.entities = this.entities.filter(
      (e) => !e.dead && e.x + (e.w ?? 16) > this.cam.x - 90 && e.y < this.world.h + 120
    );
    if (this.boss?.dead) this.boss = null;

    if (this.endT > 0) {
      this.endT -= dt;
      if (this.endT <= 0) this.setState("victory");
    }
  }

  updateCamera(dt) {
    const maxX = this.world.w - VIEW_W;
    if (this.bossLock != null) {
      this.cam.x += (this.bossLock - this.cam.x) * Math.min(1, dt * 3.5);
      return;
    }
    const target = this.player.cx - VIEW_W * 0.42;
    this.camMin = Math.max(this.camMin, Math.min(target, maxX));
    const want = Math.max(this.camMin, Math.min(target, maxX));
    this.cam.x += (want - this.cam.x) * Math.min(1, dt * 8);
    this.cam.x = Math.max(0, Math.min(maxX, this.cam.x));
  }

  spawn(dt) {
    const edge = this.cam.x + VIEW_W + 24;

    for (const s of this.spawners) {
      if (s.used || s.x > edge) continue;
      s.used = true;
      if (PICKUP_KINDS.has(s.kind)) {
        this.entities.push(new Pickup(this, s.x, s.y, s.kind));
      } else {
        const Type = ENEMY_TYPES[s.kind];
        if (Type) this.entities.push(new Type(this, s.x, s.y));
      }
    }

    // Boss trigger.
    if (this.bossMarker && !this.boss && !this.bossBeaten) {
      if (this.player.cx > this.bossMarker.x - VIEW_W * 0.55) {
        this.boss = new Boss(this, this.bossMarker.x + 120, this.bossMarker.y);
        this.bossLock = Math.min(this.world.w - VIEW_W, this.bossMarker.x - 90);
        this.say("WARNING — IRON JAW", "#ff3b30", 2.6);
        this.sfx.bossWarn();
        this.shake(6);
      }
    }

    // Rolling reinforcements so the run never goes quiet.
    if (!this.boss && !this.bossBeaten) {
      this.waveT -= dt;
      const live = this.entities.filter((e) => e.contact !== false && !(e instanceof Pickup)).length;
      if (this.waveT <= 0 && live < MAX_LIVE_ENEMIES) {
        this.waveT = Math.max(1.6, 4.2 - this.time * 0.012);
        const x = this.cam.x + VIEW_W + 14;
        const col = Math.floor(x / TILE);
        const row = this.groundRowAt(col);
        if (row != null) {
          const Type = Math.random() < 0.32 ? ENEMY_TYPES.runner : ENEMY_TYPES.soldier;
          this.entities.push(new Type(this, x, row * TILE));
        }
      }
    }
  }

  /** Topmost walkable row in a column, or null if the column is a void. */
  groundRowAt(col) {
    for (let r = 0; r < this.world.rows; r++) {
      if (this.world.at(col, r) !== 0) return r;
    }
    return null;
  }

  collide() {
    const p = this.player;

    // player shots -> enemies
    for (const b of this.bullets.live(true)) {
      for (const e of this.entities) {
        if (e.dead) continue;
        if (e instanceof Pickup) {
          if (hits(b, e)) {
            e.claim();
            b.dead = true;
          }
          continue;
        }
        if (hits(b, e)) {
          e.hit(b.dmg);
          if (!b.pierce) {
            b.dead = true;
            break;
          }
        }
      }
      if (b.dead) continue;
      if (this.boss && !this.boss.dead) {
        if (this.boss.hitTest(b)) {
          this.boss.hit(b.dmg);
          if (!b.pierce) b.dead = true;
        } else if (this.boss.hullTest(b)) {
          // Armour: sparks, no damage.
          this.particles.burst(b.x, b.y, 3, { speed: 80, color: "#8a97bd", life: 0.18 });
          if (!b.pierce) b.dead = true;
        }
      }
    }

    if (p.dead) return;

    // enemy shots -> player
    for (const b of this.bullets.live(false)) {
      if (
        b.x + b.r > p.x && b.x - b.r < p.x + p.w &&
        b.y + b.r > p.y && b.y - b.r < p.y + p.h
      ) {
        if (p.hurt("shot")) {
          b.dead = true;
          break;
        }
      }
    }

    if (p.dead) return;

    // bodies -> player
    for (const e of this.entities) {
      if (e.dead || e.contact === false) continue;
      if (
        p.x < e.x + e.w && p.x + p.w > e.x &&
        p.y < e.y + e.h && p.y + p.h > e.y
      ) {
        if (p.hurt("contact")) break;
      }
    }

    // pickups on touch
    for (const e of this.entities) {
      if (e instanceof Pickup && !e.dead) {
        if (p.x < e.x + e.w && p.x + p.w > e.x && p.y < e.y + e.h && p.y + p.h > e.y) {
          e.claim();
        }
      }
    }

    if (!p.dead && this.boss && !this.boss.dead && this.boss.dying <= 0) {
      const b = this.boss;
      if (p.x < b.x + b.w && p.x + p.w > b.x && p.y < b.y + b.h && p.y + p.h > b.y) {
        p.hurt("boss");
      }
    }
  }

  // ------------------------------------------------------------- events

  onPlayerDeath(cause) {
    this.player.lives -= 1;
    this.sfx.death();
    this.particles.explosion(this.player.cx, this.player.cy, 1.3);
    this.shake(6);
    if (cause !== "pit") {
      this.particles.bloodSpark(this.player.cx, this.player.cy, -this.player.facing);
    }
  }

  respawn() {
    if (this.player.lives < 0) {
      this.setState("gameover");
      this.sfx.gameOver();
      return;
    }
    const at = this.findRespawn();
    this.player.reset(at);
    this.player.y = Math.max(-24, at.y - 90); // drop in from the sky
    this.player.vy = 40;
    // Clear incoming fire so you don't respawn into a bullet.
    for (const b of this.bullets.live(false)) b.dead = true;
    this.say("GO", "#38d9ff", 1);
  }

  findRespawn() {
    const startCol = Math.floor((this.cam.x + 56) / TILE);
    for (let d = 0; d < 40; d++) {
      for (const col of [startCol + d, startCol - d]) {
        if (col < 0 || col >= this.world.cols) continue;
        const row = this.groundRowAt(col);
        if (row != null && row >= 3) {
          return { x: col * TILE + TILE / 2, y: row * TILE };
        }
      }
    }
    return { ...this.world.start };
  }

  onBossDown() {
    this.say("CORE BREACHED", "#ffd166", 2.4);
    this.shake(7);
    // The fight is won the moment the core goes — don't let a bullet that was
    // already in the air during the death animation steal the victory.
    for (const b of this.bullets.live(false)) b.dead = true;
    this.player.invuln = 8;
  }

  onBossDead() {
    this.bossBeaten = true;
    this.kills++;
    this.bossLock = null;
    this.endT = 1.6;
    this.sfx.victory();
    this.say("AREA CLEAR", "#b6ff3b", 3);
  }

  // --------------------------------------------------------------- draw

  draw() {
    const g = this.g;
    const cam = this.cam;
    g.clearRect(0, 0, VIEW_W, VIEW_H);
    drawBackground(g, cam, this.time);

    const s = this.shakeAmt;
    const ox = s > 0.15 ? (Math.random() - 0.5) * s : 0;
    const oy = s > 0.15 ? (Math.random() - 0.5) * s : 0;
    g.save();
    g.translate(Math.round(ox), Math.round(oy));

    drawTiles(g, this.world, cam);
    for (const e of this.entities) if (!e.dead) e.draw(g, cam);
    if (this.boss && !this.boss.dead) this.boss.draw(g, cam);
    this.player.draw(g, cam);
    this.bullets.draw(g, cam);
    this.particles.draw(g, cam);

    g.restore();

    // scanline haze over the playfield, then HUD on top
    g.fillStyle = "#0a1030";
    g.globalAlpha = 0.08;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.globalAlpha = 1;
    drawHud(g, this);
  }
}
