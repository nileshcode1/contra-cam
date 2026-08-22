import { PAL, TILE, T_PLATFORM, T_SOLID, VIEW_H, VIEW_W } from "./constants.js";

/** Deterministic hash -> 0..1, so scenery never flickers between frames. */
function h1(n) {
  n = (n << 13) ^ n;
  return ((n * (n * n * 15731 + 789221) + 1376312589) & 0x7fffffff) / 0x7fffffff;
}

function ridge(g, cam, { factor, base, amp, color, freq, seed }) {
  const off = cam.x * factor;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, VIEW_H);
  for (let sx = 0; sx <= VIEW_W + 8; sx += 8) {
    const wx = (sx + off) * freq;
    const y =
      base -
      amp * (0.55 * Math.sin(wx) + 0.3 * Math.sin(wx * 2.3 + seed) + 0.15 * Math.sin(wx * 4.7 + seed * 2));
    g.lineTo(sx, Math.round(y));
  }
  g.lineTo(VIEW_W, VIEW_H);
  g.closePath();
  g.fill();
}

export function drawBackground(g, cam, t) {
  // sky
  const sky = g.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, PAL.sky0);
  sky.addColorStop(0.45, PAL.sky1);
  sky.addColorStop(1, PAL.sky2);
  g.fillStyle = sky;
  g.fillRect(0, 0, VIEW_W, VIEW_H);

  // stars, fading toward the horizon
  for (let i = 0; i < 60; i++) {
    const sx = (h1(i * 7 + 1) * VIEW_W * 1.4 - cam.x * 0.04) % (VIEW_W * 1.4);
    const x = sx < 0 ? sx + VIEW_W * 1.4 : sx;
    if (x > VIEW_W) continue;
    const y = h1(i * 13 + 3) * 120;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.5 + i));
    g.globalAlpha = (1 - y / 150) * tw * 0.8;
    g.fillStyle = "#ffffff";
    g.fillRect(Math.round(x), Math.round(y), 1, 1);
  }
  g.globalAlpha = 1;

  // low sun
  const sunX = 392 - cam.x * 0.03;
  g.fillStyle = "#ff9e6d33";
  g.beginPath();
  g.arc(sunX, 128, 46, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = PAL.sun;
  g.beginPath();
  g.arc(sunX, 128, 22, 0, Math.PI * 2);
  g.fill();

  ridge(g, cam, { factor: 0.1, base: 176, amp: 46, color: PAL.hill0, freq: 0.004, seed: 1.7 });
  ridge(g, cam, { factor: 0.22, base: 208, amp: 34, color: PAL.hill1, freq: 0.0075, seed: 3.1 });
  ridge(g, cam, { factor: 0.42, base: 236, amp: 22, color: PAL.jungle0, freq: 0.013, seed: 5.4 });

  // jungle canopy blobs
  const off = cam.x * 0.6;
  for (let i = 0; i < 44; i++) {
    const wx = i * 64 - (off % (44 * 64));
    const x = wx < -80 ? wx + 44 * 64 : wx;
    if (x > VIEW_W + 60) continue;
    const r = 16 + h1(i * 17) * 14;
    const y = 250 - h1(i * 29) * 18;
    g.fillStyle = PAL.jungle1;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.arc(x + r * 0.8, y + 4, r * 0.7, 0, Math.PI * 2);
    g.fill();
  }
}

export function drawTiles(g, world, cam) {
  const c0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
  const c1 = Math.min(world.cols - 1, Math.ceil((cam.x + VIEW_W) / TILE) + 1);
  const r0 = Math.max(0, Math.floor(cam.y / TILE));
  const r1 = Math.min(world.rows - 1, Math.ceil((cam.y + VIEW_H) / TILE));

  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const t = world.at(c, r);
      if (t === 0) continue;
      const x = Math.round(c * TILE - cam.x);
      const y = Math.round(r * TILE - cam.y);
      const n = world.noiseAt(c, r);

      if (t === T_SOLID) {
        const top = world.at(c, r - 1) !== T_SOLID;
        g.fillStyle = PAL.dirt;
        g.fillRect(x, y, TILE, TILE);
        // speckle
        g.fillStyle = PAL.dirtDark;
        g.fillRect(x + (n % 11), y + ((n >> 2) % 12), 3, 2);
        g.fillRect(x + ((n >> 4) % 13), y + ((n >> 1) % 14), 2, 2);
        g.fillStyle = PAL.dirtLight;
        g.fillRect(x + ((n >> 3) % 12), y + ((n >> 5) % 13), 2, 1);

        if (top) {
          g.fillStyle = PAL.grass;
          g.fillRect(x, y, TILE, 5);
          g.fillStyle = PAL.grassLight;
          g.fillRect(x, y, TILE, 2);
          // tufts
          g.fillRect(x + (n % 10), y - 2, 2, 2);
          if (n % 3 === 0) g.fillRect(x + 11, y - 3, 2, 3);
        }
        // left / right shading
        if (world.at(c - 1, r) !== T_SOLID) {
          g.fillStyle = "#00000033";
          g.fillRect(x, y, 2, TILE);
        }
        if (world.at(c + 1, r) !== T_SOLID) {
          g.fillStyle = "#00000033";
          g.fillRect(x + TILE - 2, y, 2, TILE);
        }
      } else if (t === T_PLATFORM) {
        g.fillStyle = PAL.metal;
        g.fillRect(x, y, TILE, 6);
        g.fillStyle = PAL.metalLight;
        g.fillRect(x, y, TILE, 2);
        g.fillStyle = "#1b2138";
        g.fillRect(x, y + 6, TILE, 2);
        g.fillStyle = "#2c3450";
        g.fillRect(x + 3, y + 2, 2, 3);
        g.fillRect(x + 11, y + 2, 2, 3);
      }
    }
  }
}

function lifeIcon(g, x, y) {
  g.fillStyle = PAL.skin;
  g.fillRect(x + 2, y + 2, 4, 4);
  g.fillStyle = PAL.band;
  g.fillRect(x + 1, y + 1, 6, 2);
  g.fillStyle = PAL.suitA;
  g.fillRect(x + 2, y + 6, 4, 4);
}

export function drawHud(g, game) {
  g.font = "8px 'Press Start 2P', monospace";
  g.textBaseline = "top";

  // top bar
  g.fillStyle = "#04060caa";
  g.fillRect(0, 0, VIEW_W, 16);

  g.fillStyle = PAL.hudDim;
  g.fillText("LIVES", 6, 5);
  for (let i = 0; i < Math.max(0, game.player.lives); i++) lifeIcon(g, 54 + i * 11, 3);

  g.fillStyle = PAL.hudDim;
  g.fillText("SCORE", 156, 5);
  g.fillStyle = PAL.hud;
  g.fillText(String(game.score).padStart(6, "0"), 200, 5);

  g.fillStyle = PAL.hudDim;
  g.fillText("GUN", 292, 5);
  g.fillStyle = "#b6ff3b";
  g.fillText(game.player.weapon.label, 322, 5);

  // progress through the level
  const px = 348;
  const pw = 118;
  g.fillStyle = "#1b2138";
  g.fillRect(px, 7, pw, 3);
  const prog = Math.min(1, game.player.cx / game.world.w);
  g.fillStyle = "#38d9ff";
  g.fillRect(px, 7, Math.round(pw * prog), 3);
  g.fillStyle = "#ffffff";
  g.fillRect(px + Math.round(pw * prog) - 1, 5, 2, 7);

  g.fillStyle = game.input.state.source === "hand" ? "#b6ff3b" : PAL.hudDim;
  g.fillText(game.input.state.source === "hand" ? "HAND" : "KEYS", 476, 5);

  // boss health
  if (game.boss && !game.boss.dead) {
    const bw = 260;
    const bx = (VIEW_W - bw) / 2;
    g.fillStyle = "#04060cbb";
    g.fillRect(bx - 4, 20, bw + 8, 16);
    g.fillStyle = PAL.hudDim;
    g.fillText("IRON JAW", bx, 22);
    g.fillStyle = "#2a1620";
    g.fillRect(bx, 31, bw, 4);
    const f = game.boss.hp / game.boss.maxHp;
    g.fillStyle = f > 0.33 ? "#ff3b30" : "#ffd166";
    g.fillRect(bx, 31, Math.round(bw * f), 4);
  }

  // transient banners
  if (game.banner.t > 0) {
    g.globalAlpha = Math.min(1, game.banner.t * 2);
    g.textAlign = "center";
    g.font = "10px 'Press Start 2P', monospace";
    g.fillStyle = game.banner.color;
    g.fillText(game.banner.text, VIEW_W / 2, 54);
    g.textAlign = "left";
    g.globalAlpha = 1;
  }

  // first-run control reminder
  if (game.hintT > 0) {
    g.globalAlpha = Math.min(1, game.hintT / 2);
    g.textAlign = "center";
    g.font = "8px 'Press Start 2P', monospace";
    g.fillStyle = "#8ea2d8";
    g.fillText("POINT = FIRE    PALM = JUMP    MOVE HAND = RUN", VIEW_W / 2, VIEW_H - 22);
    g.textAlign = "left";
    g.globalAlpha = 1;
  }
}
