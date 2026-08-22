import { PAL } from "./constants.js";

/** Pooled projectiles for both teams. */
export class Bullets {
  constructor(world, max = 220) {
    this.world = world;
    this.list = Array.from({ length: max }, () => ({ dead: true }));
  }

  countFriendly() {
    let n = 0;
    for (const b of this.list) if (!b.dead && b.friendly) n++;
    return n;
  }

  spawn(o) {
    const b = this.list.find((x) => x.dead);
    if (!b) return null;
    b.dead = false;
    b.x = o.x;
    b.y = o.y;
    b.vx = o.vx;
    b.vy = o.vy;
    b.dmg = o.dmg ?? 1;
    b.friendly = !!o.friendly;
    b.pierce = !!o.pierce;
    b.kind = o.kind ?? "bullet";
    b.r = o.r ?? (b.friendly ? 2 : 2.5);
    b.life = o.life ?? 1.6;
    b.hits = 0;
    b.trail = o.kind === "laser";
    return b;
  }

  update(dt) {
    for (const b of this.list) {
      if (b.dead) continue;
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.kind === "bomb") b.vy += 380 * dt;
      if (b.life <= 0) {
        b.dead = true;
        continue;
      }
      if (this.world.solidAtPx(b.x, b.y)) {
        b.dead = true;
        b.hitWall = true;
      }
      if (b.x < -32 || b.x > this.world.w + 32 || b.y > this.world.h + 64 || b.y < -64) {
        b.dead = true;
      }
    }
  }

  /** Iterate live bullets of one team. */
  *live(friendly) {
    for (const b of this.list) {
      if (!b.dead && b.friendly === friendly) yield b;
    }
  }

  clear() {
    for (const b of this.list) b.dead = true;
  }

  draw(g, cam) {
    for (const b of this.list) {
      if (b.dead) continue;
      const x = Math.round(b.x - cam.x);
      const y = Math.round(b.y - cam.y);
      if (b.kind === "laser") {
        g.fillStyle = "#8ff6ff";
        g.fillRect(x - 7, y - 1, 14, 3);
        g.fillStyle = "#ffffff";
        g.fillRect(x - 3, y, 8, 1);
      } else if (b.kind === "bomb") {
        g.fillStyle = "#39405c";
        g.fillRect(x - 3, y - 3, 6, 6);
        g.fillStyle = PAL.ebullet;
        g.fillRect(x - 1, y - 4, 2, 2);
      } else if (b.friendly) {
        g.fillStyle = "#ffffff";
        g.fillRect(x - 2, y - 2, 4, 4);
        g.fillStyle = PAL.bullet;
        g.fillRect(x - 3, y - 1, 6, 2);
      } else {
        g.fillStyle = PAL.ebullet;
        g.fillRect(x - 3, y - 3, 6, 6);
        g.fillStyle = "#ffd9c9";
        g.fillRect(x - 1, y - 1, 2, 2);
      }
    }
  }
}

export function hits(b, e) {
  return (
    b.x + b.r > e.x && b.x - b.r < e.x + e.w && b.y + b.r > e.y && b.y - b.r < e.y + e.h
  );
}
