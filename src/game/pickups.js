import { WEAPONS } from "./constants.js";
import { drawPickup } from "./sprites.js";

/** Floating weapon crate. Shootable or walk-through — either one claims it. */
export class Pickup {
  constructor(game, x, y, weapon) {
    this.game = game;
    this.w = 18;
    this.h = 14;
    this.x = x - this.w / 2;
    this.y = y - 26;
    this.weapon = weapon;
    this.t = Math.random() * 3;
    this.dead = false;
    this.contact = false;
  }

  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }

  update(dt) {
    this.t += dt;
  }

  claim() {
    if (this.dead) return;
    this.dead = true;
    const p = this.game.player;
    p.giveWeapon(this.weapon);
    this.game.sfx.pickup();
    this.game.addScore(500, this.cx, this.y, WEAPONS[this.weapon].name);
    this.game.particles.burst(this.cx, this.cy, 14, {
      speed: 120, color: "#b6ff3b", life: 0.45, grav: 120,
    });
    this.game.flashWeapon(WEAPONS[this.weapon].name);
  }

  draw(g, cam) {
    drawPickup(g, this.x - cam.x, this.y - cam.y, {
      label: WEAPONS[this.weapon].label,
      t: this.t,
    });
  }
}
