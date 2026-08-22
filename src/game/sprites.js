import { PAL } from "./constants.js";

const r = Math.round;

/**
 * Shared humanoid sprite. The player and the grunts are the same rig with
 * different palettes, which keeps the animation logic in one place.
 */
export function drawCommando(g, sx, sy, o) {
  const {
    facing = 1,
    aim = [1, 0],
    frame = 0,
    prone = false,
    air = false,
    moving = false,
    skin = PAL.skin,
    band = PAL.band,
    suitA = PAL.suitA,
    suitB = PAL.suitB,
    gun = PAL.gun,
    flash = false,
  } = o;

  g.save();
  g.translate(r(sx), r(sy));
  if (facing < 0) {
    g.scale(-1, 1);
    g.translate(-(prone ? 22 : 10), 0);
  }
  if (flash) {
    g.globalAlpha = 0.85;
    g.filter = "none";
  }

  const px = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };

  if (prone) {
    // Belly down, gun forward. Collision box is 22x11 in world space.
    px(2, 4, 14, 6, suitA);
    px(0, 6, 4, 4, suitB); // boots trailing
    px(14, 2, 5, 5, skin); // head
    px(13, 1, 6, 2, band);
    px(17, 5, 6, 2, gun);
    px(6, 3, 8, 2, suitB); // pack
  } else {
    const legPhase = air ? 4 : moving ? frame % 4 : 5;
    // head
    px(3, 1, 5, 6, skin);
    px(2, 0, 7, 2, band);
    px(1, 1, 2, 1, band); // bandana tail
    px(6, 3, 2, 1, "#2b1a12"); // eye line
    // torso
    px(2, 7, 6, 8, suitA);
    px(2, 12, 6, 2, suitB); // belt
    px(1, 8, 1, 5, suitB); // pack strap

    // legs by phase
    if (legPhase === 0) {
      px(2, 15, 3, 7, suitB);
      px(5, 15, 3, 5, suitB);
      px(6, 20, 4, 2, "#171c2e");
      px(1, 21, 4, 1, "#171c2e");
    } else if (legPhase === 1) {
      px(3, 15, 3, 7, suitB);
      px(6, 16, 3, 6, suitB);
      px(2, 21, 4, 1, "#171c2e");
      px(6, 21, 4, 1, "#171c2e");
    } else if (legPhase === 2) {
      px(1, 15, 3, 5, suitB);
      px(5, 15, 3, 7, suitB);
      px(0, 19, 4, 2, "#171c2e");
      px(5, 21, 4, 1, "#171c2e");
    } else if (legPhase === 3) {
      px(2, 15, 3, 6, suitB);
      px(5, 16, 3, 6, suitB);
      px(1, 20, 4, 1, "#171c2e");
      px(5, 21, 4, 1, "#171c2e");
    } else if (legPhase === 4) {
      // tucked jump
      px(2, 14, 4, 5, suitB);
      px(5, 16, 4, 4, suitB);
      px(7, 19, 3, 2, "#171c2e");
      px(1, 17, 3, 2, "#171c2e");
    } else {
      px(2, 15, 3, 7, suitB);
      px(5, 15, 3, 7, suitB);
      px(1, 21, 4, 1, "#171c2e");
      px(5, 21, 4, 1, "#171c2e");
    }

    // arm + gun, rotated to the aim vector (mirrored space, so aim.x is forward)
    const ang = Math.atan2(aim[1], Math.abs(aim[0]) < 0.01 ? 0.0001 : Math.abs(aim[0]));
    g.save();
    g.translate(6, 10);
    g.rotate(ang);
    px(0, -1, 5, 3, skin); // arm
    px(4, -2, 8, 3, gun); // barrel
    px(10, -1, 3, 1, "#f4f7ff"); // muzzle glint
    g.restore();
  }

  g.restore();
  g.globalAlpha = 1;
}

export function drawTurret(g, sx, sy, o) {
  const { aim = [1, 0], hurt = 0 } = o;
  g.save();
  g.translate(r(sx), r(sy));
  // base
  g.fillStyle = hurt > 0 ? "#ffffff" : "#3c4666";
  g.fillRect(0, 10, 20, 10);
  g.fillStyle = hurt > 0 ? "#ffffff" : PAL.metal;
  g.fillRect(2, 6, 16, 6);
  g.fillStyle = hurt > 0 ? "#ffffff" : "#242c46";
  g.fillRect(0, 18, 20, 2);
  // dome
  g.fillStyle = hurt > 0 ? "#ffffff" : PAL.enemyA;
  g.beginPath();
  g.arc(10, 8, 6, Math.PI, 0);
  g.fill();
  g.fillStyle = "#ffd166";
  g.fillRect(8, 3, 4, 2);
  // barrel
  const a = Math.atan2(aim[1], aim[0]);
  g.save();
  g.translate(10, 8);
  g.rotate(a);
  g.fillStyle = hurt > 0 ? "#ffffff" : PAL.metalLight;
  g.fillRect(0, -2, 14, 4);
  g.fillStyle = "#1b2138";
  g.fillRect(12, -1, 3, 2);
  g.restore();
  g.restore();
}

export function drawDrone(g, sx, sy, o) {
  const { t = 0, hurt = 0 } = o;
  g.save();
  g.translate(r(sx), r(sy));
  const c = hurt > 0 ? "#ffffff" : PAL.metal;
  const c2 = hurt > 0 ? "#ffffff" : "#2a3252";
  // rotor blur
  const spin = Math.sin(t * 40) * 6;
  g.fillStyle = "#8a97bd88";
  g.fillRect(2 + spin * 0.2, 0, 16, 2);
  // body
  g.fillStyle = c;
  g.fillRect(3, 3, 14, 8);
  g.fillStyle = c2;
  g.fillRect(3, 9, 14, 3);
  // eye
  g.fillStyle = hurt > 0 ? "#ffffff" : "#ff3b30";
  g.fillRect(12, 5, 4, 3);
  g.fillStyle = "#ffd166";
  g.fillRect(4, 5, 2, 2);
  // legs
  g.fillStyle = c2;
  g.fillRect(4, 12, 2, 3);
  g.fillRect(14, 12, 2, 3);
  g.restore();
}

export function drawPickup(g, sx, sy, o) {
  const { label = "S", t = 0 } = o;
  const bob = Math.sin(t * 4) * 2;
  g.save();
  g.translate(r(sx), r(sy + bob));
  g.fillStyle = "#0f1730";
  g.fillRect(0, 0, 18, 14);
  g.strokeStyle = Math.sin(t * 12) > 0 ? "#ffd166" : "#b6ff3b";
  g.lineWidth = 1;
  g.strokeRect(0.5, 0.5, 17, 13);
  g.fillStyle = "#b6ff3b";
  g.fillRect(2, 2, 14, 2);
  g.font = "8px 'Press Start 2P', monospace";
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.fillText(label, 9, 12);
  g.textAlign = "left";
  g.restore();
}

/** The end-of-level gun platform. 72x56 of angry metal. */
export function drawBoss(g, sx, sy, o) {
  const { t = 0, hurt = 0, aim = [-1, 0], phase = 0, dying = false } = o;
  const flash = hurt > 0 || (dying && Math.sin(t * 40) > 0);
  const m = flash ? "#ffffff" : PAL.metal;
  const md = flash ? "#ffffff" : "#232a45";
  const ml = flash ? "#ffffff" : PAL.metalLight;
  g.save();
  g.translate(r(sx), r(sy));

  // treads
  g.fillStyle = "#151a2c";
  g.fillRect(0, 44, 72, 12);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = ((i + Math.floor(t * 12)) % 2 === 0) ? "#2c3450" : "#39415f";
    g.fillRect(2 + i * 8, 46, 6, 8);
  }
  // hull
  g.fillStyle = md;
  g.fillRect(0, 8, 72, 38);
  g.fillStyle = m;
  g.fillRect(6, 12, 62, 20);
  g.fillStyle = ml;
  g.fillRect(6, 12, 62, 2);
  // rear ordnance pod (where the bombs come from)
  g.fillStyle = flash ? "#ffffff" : PAL.enemyB;
  g.fillRect(50, 10, 20, 18);
  g.fillStyle = "#ffd166";
  g.fillRect(54, 15, 12, 4);
  g.fillStyle = md;
  g.fillRect(54, 22, 4, 6);
  g.fillRect(62, 22, 4, 6);

  // turret + main cannon, riding over the hull
  const a = Math.atan2(aim[1], aim[0] < 0 ? -1 : 1);
  g.fillStyle = m;
  g.fillRect(38, 0, 22, 12);
  g.fillStyle = ml;
  g.fillRect(38, 0, 22, 2);
  g.save();
  g.translate(40, 6);
  g.rotate(Math.PI - a * 0.3);
  g.fillStyle = ml;
  g.fillRect(0, -3, 30, 6);
  g.fillStyle = "#11162a";
  g.fillRect(26, -2, 5, 4);
  g.restore();

  // Exposed core on the FRONT face — the only place that takes damage, and it
  // faces the way the player comes from so straight fire can reach it.
  const glow = phase >= 1 ? 0.55 + Math.sin(t * 14) * 0.45 : 0.35 + Math.sin(t * 6) * 0.2;
  g.fillStyle = "#141a30";
  g.fillRect(-3, 10, 30, 36);
  g.fillStyle = md;
  g.fillRect(-3, 10, 30, 3);
  g.fillRect(-3, 43, 30, 3);
  g.globalAlpha = Math.max(0.2, glow);
  g.fillStyle = phase >= 1 ? "#ff3b30" : "#38d9ff";
  g.fillRect(-1, 14, 26, 28);
  g.globalAlpha = 1;
  g.fillStyle = "#ffffff";
  g.fillRect(4, 22, 14, 12);
  // hazard chevrons pointing at the weak spot
  g.fillStyle = "#ffd166";
  for (let i = 0; i < 3; i++) g.fillRect(28 + i * 5, 20 + i, 3, 16 - i * 2);

  g.restore();
}
