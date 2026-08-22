/**
 * The level is authored as 32x18 ASCII chunks, stitched left to right.
 *
 *   #  solid rock        =  one-way platform (jump up through, hold ↓ to drop)
 *   S  player start      s  soldier      r  runner
 *   T  turret            D  drone
 *   P  spread pickup     M  machine gun pickup     L  laser pickup
 *   B  boss
 *
 * Rows must be exactly CHUNK_W wide — `validate()` shouts if they are not.
 */

export const CHUNK_W = 32;
export const CHUNK_H = 18;

// 1 — briefing ground. Room to learn the gestures before anything shoots back.
const C1 = [
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "          ======                ",
  "                                ",
  "                                ",
  "  S             s        s      ",
  "################################",
  "################################",
  "################################",
];

// 2 — first two pits, platforms overhead as a safety net.
const C2 = [
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "        ======                  ",
  "                                ",
  "                                ",
  "                  ======        ",
  "                                ",
  "                                ",
  "     s                    s     ",
  "#########   ##########   #######",
  "#########   ##########   #######",
  "#########   ##########   #######",
];

// 3 — platform climb with a turret watching the stack, spread gun as the prize.
const C3 = [
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                        P       ",
  "                        ====    ",
  "                                ",
  "              T                 ",
  "              ======            ",
  "                                ",
  "      ======                    ",
  "                                ",
  "                                ",
  "        r          s            ",
  "########################   #####",
  "########################   #####",
  "########################   #####",
];

// 4 — staircase up to the high road, drones patrol the open sky.
const C4 = [
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "         D                      ",
  "                                ",
  "                      M         ",
  "                      ##########",
  "                    ############",
  "                  ##############",
  "                ################",
  "  r        s  ##################",
  "################################",
  "################################",
  "################################",
];

// 5 — the chasm. Two 3-tile gaps, nothing underneath, a drone in the hole.
const C5 = [
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "    P        s                  ",
  "         s                      ",
  "##########   ######   ##########",
  "##########   ######   ##########",
  "##########   ######   ##########",
  "##########      D     ##########",
  "##########            ##########",
  "##########            ##########",
  "##########            ##########",
  "##########            ##########",
];

// 6 — turret nest, then the stairs back down to sea level.
const C6 = [
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "  T   L                         ",
  "######                          ",
  "########                        ",
  "##########                      ",
  "############                    ",
  "##############       s     r    ",
  "################################",
  "################################",
  "################################",
];

// 7 — the gauntlet before the gate. Turrets high, bodies low.
const C7 = [
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "                                ",
  "         T          T           ",
  "        ====        ====        ",
  "                                ",
  "                                ",
  "   ====                  ====   ",
  "                                ",
  "                                ",
  "                                ",
  "   s    r      s      r    s    ",
  "################################",
  "################################",
  "################################",
];

// 8 — boss arena, walled off at the far end.
const C8 = [
  "                              ##",
  "                              ##",
  "                              ##",
  "                              ##",
  "                              ##",
  "                              ##",
  "                              ##",
  "                              ##",
  "                              ##",
  "                              ##",
  "                              ##",
  "                              ##",
  "                              ##",
  "                              ##",
  "           B                  ##",
  "################################",
  "################################",
  "################################",
];

export const CHUNKS = [C1, C2, C3, C4, C5, C6, C7, C8];

export const ENTITY_CHARS = {
  S: "start",
  s: "soldier",
  r: "runner",
  T: "turret",
  D: "drone",
  P: "spread",
  M: "machine",
  L: "laser",
  B: "boss",
};

export function validate() {
  const problems = [];
  CHUNKS.forEach((chunk, ci) => {
    if (chunk.length !== CHUNK_H) {
      problems.push(`chunk ${ci + 1}: ${chunk.length} rows, expected ${CHUNK_H}`);
    }
    chunk.forEach((row, ri) => {
      if (row.length !== CHUNK_W) {
        problems.push(`chunk ${ci + 1} row ${ri}: width ${row.length}, expected ${CHUNK_W}`);
      }
      for (const ch of row) {
        if (ch !== " " && ch !== "#" && ch !== "=" && !(ch in ENTITY_CHARS)) {
          problems.push(`chunk ${ci + 1} row ${ri}: unknown tile '${ch}'`);
        }
      }
    });
  });
  return problems;
}

/** Flattened rows of the whole level, plus its tile dimensions. */
export function buildRows() {
  const problems = validate();
  if (problems.length) throw new Error("bad level:\n" + problems.join("\n"));
  const rows = [];
  for (let r = 0; r < CHUNK_H; r++) {
    rows.push(CHUNKS.map((c) => c[r]).join(""));
  }
  return { rows, cols: CHUNK_W * CHUNKS.length, rowCount: CHUNK_H };
}
