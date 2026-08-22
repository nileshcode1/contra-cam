/**
 * Landmark -> intent. Everything here is pure geometry on MediaPipe's 21-point
 * hand model, so it works regardless of hand size, distance or rotation.
 *
 *   0 wrist   1-4 thumb   5-8 index   9-12 middle   13-16 ring   17-20 pinky
 */

export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const FINGERS = [
  { name: "thumb", tip: 4, pip: 2, ratio: 1.08 },
  { name: "index", tip: 8, pip: 6, ratio: 1.14 },
  { name: "middle", tip: 12, pip: 10, ratio: 1.14 },
  { name: "ring", tip: 16, pip: 14, ratio: 1.12 },
  { name: "pinky", tip: 20, pip: 18, ratio: 1.1 },
];

// Tunables — the whole feel of the controller lives in this block.
export const TUNING = {
  deadZone: 0.08, // fraction of frame width around centre that means "stand"
  fullThrow: 0.3, // offset from centre that means "full speed"
  aimUpY: 0.36, // hand above this (0 = top of frame) aims upward
  proneY: 0.72, // hand below this goes prone
  // Frames a new pose must hold before it counts. Higher rejects more
  // misreads but adds input latency — at ~30Hz tracking, 2 frames is ~66ms,
  // which the player's jump buffer absorbs.
  commitFrames: 2,
  jumpRearmMs: 260, // min gap between palm-jumps
  smoothing: 0.45, // position EMA weight for the new sample
  lostMs: 260, // how long we keep the last pose after the hand disappears
};

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));

/** Per-finger extension test: tip further from the wrist than its middle joint. */
export function fingerStates(lm) {
  const wrist = lm[0];
  const out = {};
  for (const f of FINGERS) {
    out[f.name] = dist(lm[f.tip], wrist) > dist(lm[f.pip], wrist) * f.ratio;
  }
  return out;
}

export function classify(lm) {
  const s = fingerStates(lm);
  const count = (s.index ? 1 : 0) + (s.middle ? 1 : 0) + (s.ring ? 1 : 0) + (s.pinky ? 1 : 0);

  if (count === 0) return s.thumb ? "fist" : "fist";
  if (count === 1 && s.index) return "point";
  if (count === 2 && s.index && s.middle) return "peace";
  if (count >= 3) return "open";
  return "unknown";
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/**
 * Stateful reader: smooths position, debounces the gesture label and turns the
 * palm gesture into a rising-edge jump.
 */
export class GestureReader {
  constructor() {
    this.state = {
      present: false,
      gesture: "none",
      x: 0.5,
      y: 0.5,
      move: 0,
      aimUp: false,
      prone: false,
      fire: false,
      jump: false, // one-frame edge
      jumpHold: false, // palm still open -> keep rising (variable jump height)
      score: 0,
    };
    this._pos = null;
    this._cand = "none";
    this._candFrames = 0;
    this._lastJump = -1e9;
    this._palmDown = false;
    this._seenAt = -1e9;
  }

  reset() {
    this._pos = null;
    this._cand = "none";
    this._candFrames = 0;
    this._palmDown = false;
    Object.assign(this.state, {
      present: false, gesture: "none", move: 0, aimUp: false,
      prone: false, fire: false, jump: false, jumpHold: false, score: 0,
    });
  }

  /**
   * @param {Array<Array<{x:number,y:number,z:number}>>} hands landmark sets
   * @param {number} now performance.now()
   */
  update(hands, now) {
    const st = this.state;
    st.jump = false;

    const hand = pickPrimary(hands);
    if (!hand) {
      // Grace period so a one-frame dropout doesn't stutter the character.
      if (now - this._seenAt > TUNING.lostMs) {
        this.reset();
      } else {
        st.jump = false;
      }
      return st;
    }

    this._seenAt = now;
    st.present = true;
    st.score = 1;

    // Palm centre (wrist..middle-MCP midpoint) tracks far steadier than a tip.
    const raw = {
      x: 1 - (hand[0].x + hand[9].x) / 2, // mirror: selfie view
      y: (hand[0].y + hand[9].y) / 2,
    };
    if (!this._pos) this._pos = { ...raw };
    const k = TUNING.smoothing;
    this._pos.x += (raw.x - this._pos.x) * k;
    this._pos.y += (raw.y - this._pos.y) * k;
    st.x = clamp(this._pos.x, 0, 1);
    st.y = clamp(this._pos.y, 0, 1);

    // Debounced label.
    const label = classify(hand);
    if (label === this._cand) {
      this._candFrames++;
    } else {
      this._cand = label;
      this._candFrames = 1;
    }
    if (this._candFrames >= TUNING.commitFrames && label !== "unknown") {
      st.gesture = label;
    }

    // Steering from horizontal hand offset, with a dead zone.
    const off = st.x - 0.5;
    const mag = Math.max(0, Math.abs(off) - TUNING.deadZone) /
      (TUNING.fullThrow - TUNING.deadZone);
    st.move = st.gesture === "fist" ? 0 : Math.sign(off) * clamp(mag, 0, 1);

    // Vertical band -> aim / prone.
    st.aimUp = st.y < TUNING.aimUpY || st.gesture === "peace";
    st.prone = st.y > TUNING.proneY && st.gesture !== "peace";

    st.fire = st.gesture === "point" || st.gesture === "peace";

    // Open palm fires a rising-edge jump; keeping the palm open holds the jump,
    // so a quick flick is a hop and a held palm is a full-height leap.
    const palm = st.gesture === "open";
    if (palm && !this._palmDown && now - this._lastJump > TUNING.jumpRearmMs) {
      st.jump = true;
      this._lastJump = now;
    }
    this._palmDown = palm;
    st.jumpHold = palm;

    return st;
  }
}

/** Closest hand wins (largest palm), so a background hand can't hijack input. */
function pickPrimary(hands) {
  if (!hands || !hands.length) return null;
  let best = null;
  let bestScale = 0;
  for (const h of hands) {
    if (!h || h.length < 21) continue;
    const scale = dist(h[0], h[9]);
    if (scale > bestScale) {
      bestScale = scale;
      best = h;
    }
  }
  return bestScale > 0.04 ? best : null;
}

export const GESTURE_LABEL = {
  none: "—",
  fist: "FIST / hold",
  point: "POINT / fire",
  peace: "PEACE / fire up",
  open: "PALM / jump",
  unknown: "…",
};
