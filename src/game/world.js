import { TILE, T_EMPTY, T_SOLID, T_PLATFORM } from "./constants.js";
import { buildRows, ENTITY_CHARS } from "./level.js";

/** Tile grid + AABB collision. Nothing in here knows about gameplay. */
export class World {
  constructor() {
    const { rows, cols, rowCount } = buildRows();
    this.cols = cols;
    this.rows = rowCount;
    this.w = cols * TILE;
    this.h = rowCount * TILE;
    this.tiles = new Uint8Array(cols * rowCount);
    this.markers = [];
    this.start = { x: 3 * TILE, y: 10 * TILE };

    for (let r = 0; r < rowCount; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = rows[r][c];
        let t = T_EMPTY;
        if (ch === "#") t = T_SOLID;
        else if (ch === "=") t = T_PLATFORM;
        else if (ch in ENTITY_CHARS) {
          const kind = ENTITY_CHARS[ch];
          const x = c * TILE + TILE / 2;
          const y = r * TILE + TILE;
          if (kind === "start") this.start = { x, y };
          else this.markers.push({ kind, x, y, col: c, row: r });
        }
        this.tiles[r * cols + c] = t;
      }
    }
    // Deterministic per-tile noise so the terrain art doesn't shimmer.
    this.noise = new Uint8Array(this.tiles.length);
    let seed = 1337;
    for (let i = 0; i < this.noise.length; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      this.noise[i] = seed & 0xff;
    }
  }

  at(col, row) {
    if (col < 0 || col >= this.cols) return T_SOLID; // level walls
    if (row < 0) return T_EMPTY;
    if (row >= this.rows) return T_EMPTY; // bottomless
    return this.tiles[row * this.cols + col];
  }

  noiseAt(col, row) {
    if (col < 0 || row < 0 || col >= this.cols || row >= this.rows) return 0;
    return this.noise[row * this.cols + col];
  }

  solidAtPx(x, y) {
    return this.at(Math.floor(x / TILE), Math.floor(y / TILE)) === T_SOLID;
  }

  /** True if any solid tile overlaps the box. */
  boxHitsSolid(x, y, w, h) {
    const c0 = Math.floor(x / TILE);
    const c1 = Math.floor((x + w - 1) / TILE);
    const r0 = Math.floor(y / TILE);
    const r1 = Math.floor((y + h - 1) / TILE);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        if (this.at(c, r) === T_SOLID) return true;
      }
    }
    return false;
  }
}

/**
 * Sweeps an axis-aligned body through the world. Body is `{x,y,w,h,vx,vy}`
 * with (x,y) as the top-left corner. Platforms are one-way: they only stop a
 * body that is falling onto them from above and is not dropping through.
 *
 * @returns {{hitX:boolean, grounded:boolean, hitCeil:boolean, onPlatform:boolean}}
 */
export function moveBody(body, world, dt, opts = {}) {
  const res = { hitX: false, grounded: false, hitCeil: false, onPlatform: false };
  const dropThrough = !!opts.dropThrough;
  const ignorePlatforms = !!opts.ignorePlatforms;

  // ---- horizontal ----
  const dx = body.vx * dt;
  if (dx !== 0) {
    const nx = body.x + dx;
    if (world.boxHitsSolid(nx, body.y, body.w, body.h)) {
      const dir = Math.sign(dx);
      // Step back to the tile face.
      let probe = body.x;
      const step = dir * 1;
      while (!world.boxHitsSolid(probe + step, body.y, body.w, body.h)) probe += step;
      body.x = probe;
      body.vx = 0;
      res.hitX = true;
    } else {
      body.x = nx;
    }
  }

  // ---- vertical ----
  const dy = body.vy * dt;
  if (dy !== 0) {
    const ny = body.y + dy;
    if (world.boxHitsSolid(body.x, ny, body.w, body.h)) {
      const dir = Math.sign(dy);
      let probe = body.y;
      while (!world.boxHitsSolid(body.x, probe + dir, body.w, body.h)) probe += dir;
      body.y = probe;
      if (dir > 0) res.grounded = true;
      else res.hitCeil = true;
      body.vy = 0;
    } else {
      body.y = ny;
      // One-way platforms, checked only on the descent.
      if (dy > 0 && !dropThrough && !ignorePlatforms) {
        const feetPrev = body.y - dy + body.h;
        const feet = body.y + body.h;
        const r = Math.floor(feet / TILE);
        const top = r * TILE;
        if (feetPrev <= top + 0.01 && feet >= top) {
          const c0 = Math.floor(body.x / TILE);
          const c1 = Math.floor((body.x + body.w - 1) / TILE);
          for (let c = c0; c <= c1; c++) {
            if (world.at(c, r) === T_PLATFORM) {
              body.y = top - body.h;
              body.vy = 0;
              res.grounded = true;
              res.onPlatform = true;
              break;
            }
          }
        }
      }
    }
  }

  // Standing check for a body that isn't moving vertically this frame.
  if (!res.grounded && body.vy >= 0) {
    const feet = body.y + body.h;
    if (world.boxHitsSolid(body.x, feet, body.w, 1)) {
      res.grounded = true;
    } else if (!ignorePlatforms && !dropThrough && Math.abs(feet % TILE) < 0.5) {
      const r = Math.floor(feet / TILE);
      const c0 = Math.floor(body.x / TILE);
      const c1 = Math.floor((body.x + body.w - 1) / TILE);
      for (let c = c0; c <= c1; c++) {
        if (world.at(c, r) === T_PLATFORM) {
          res.grounded = true;
          res.onPlatform = true;
          break;
        }
      }
    }
  }

  return res;
}

export { T_EMPTY, T_SOLID, T_PLATFORM };
