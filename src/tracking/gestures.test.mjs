/**
 * Gesture layer tests — run with `npm test`.
 *
 * Synthesises MediaPipe-shaped hands (21 landmarks, normalised 0..1, y down)
 * so the classifier and the reader can be checked without a webcam.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import { GestureReader, classify, fingerStates, TUNING } from "./gestures.js";

const MCP = {
  index: [0.44, 0.68],
  middle: [0.5, 0.66],
  ring: [0.56, 0.68],
  pinky: [0.61, 0.72],
};
const ORDER = ["index", "middle", "ring", "pinky"];

/** @param {{thumb?:boolean,index?:boolean,middle?:boolean,ring?:boolean,pinky?:boolean,x?:number,y?:number}} up */
function makeHand(up = {}) {
  const dx = (up.x ?? 0.5) - 0.5;
  const dy = (up.y ?? 0.78) - 0.78;
  const p = (x, y) => ({ x: x + dx, y: y + dy, z: 0 });
  const lm = new Array(21);

  lm[0] = p(0.5, 0.85); // wrist

  // thumb: 1 cmc, 2 mcp, 3 ip, 4 tip
  lm[1] = p(0.44, 0.82);
  lm[2] = p(0.4, 0.78);
  if (up.thumb) {
    lm[3] = p(0.35, 0.74);
    lm[4] = p(0.3, 0.7);
  } else {
    lm[3] = p(0.42, 0.75);
    lm[4] = p(0.46, 0.73);
  }

  ORDER.forEach((name, i) => {
    const base = 5 + i * 4;
    const [mx, my] = MCP[name];
    lm[base] = p(mx, my);
    if (up[name]) {
      lm[base + 1] = p(mx, my - 0.06);
      lm[base + 2] = p(mx, my - 0.1);
      lm[base + 3] = p(mx, my - 0.14);
    } else {
      // curled: knuckle rises a little, then the tip folds back into the palm
      lm[base + 1] = p(mx, my - 0.05);
      lm[base + 2] = p(mx, my - 0.02);
      lm[base + 3] = p(mx, my + 0.01);
    }
  });

  return lm;
}

const FIST = makeHand({});
const POINT = makeHand({ index: true });
const PEACE = makeHand({ index: true, middle: true });
const OPEN = makeHand({ thumb: true, index: true, middle: true, ring: true, pinky: true });

test("fingerStates detects extension per finger", () => {
  const s = fingerStates(POINT);
  assert.equal(s.index, true, "index should read extended");
  assert.equal(s.middle, false);
  assert.equal(s.ring, false);
  assert.equal(s.pinky, false);

  const o = fingerStates(OPEN);
  assert.deepEqual(
    [o.index, o.middle, o.ring, o.pinky, o.thumb],
    [true, true, true, true, true]
  );
});

test("classify maps poses to the four control gestures", () => {
  assert.equal(classify(FIST), "fist");
  assert.equal(classify(POINT), "point");
  assert.equal(classify(PEACE), "peace");
  assert.equal(classify(OPEN), "open");
});

/** Feed one pose for enough frames to clear the debounce. */
function hold(reader, hand, frames = 5, t0 = 1000, stepMs = 16) {
  let st;
  for (let i = 0; i < frames; i++) {
    st = reader.update(hand ? [hand] : [], t0 + i * stepMs);
  }
  return st;
}

test("point fires, fist holds, neither jumps", () => {
  const r = new GestureReader();
  let st = hold(r, POINT);
  assert.equal(st.gesture, "point");
  assert.equal(st.fire, true);
  assert.equal(st.jump, false);

  st = hold(r, FIST, 5, 2000);
  assert.equal(st.gesture, "fist");
  assert.equal(st.fire, false);
});

test("open palm jumps once on the rising edge, and holds the jump", () => {
  const r = new GestureReader();
  hold(r, FIST, 5, 1000);

  let jumps = 0;
  for (let i = 0; i < 20; i++) {
    const st = r.update([OPEN], 2000 + i * 16);
    if (st.jump) jumps++;
  }
  assert.equal(jumps, 1, "a held palm must not machine-gun jumps");
  assert.equal(r.state.jumpHold, true, "palm still open keeps the jump held");

  // Dropping the palm releases the hold, then re-opening jumps again. The
  // debounce means the new pose needs `commitFrames` before it registers.
  hold(r, FIST, 5, 3000);
  assert.equal(r.state.jumpHold, false);
  let rearmed = 0;
  for (let i = 0; i < TUNING.commitFrames + 2; i++) {
    if (r.update([OPEN], 4000 + i * 16).jump) rearmed++;
  }
  assert.equal(rearmed, 1, "re-opening the palm must re-arm the jump exactly once");
});

test("horizontal hand offset steers, with a dead zone in the middle", () => {
  const centre = new GestureReader();
  // Smoothing is an EMA, so let the position settle before asserting.
  let st = hold(centre, makeHand({ index: true, x: 0.5 }), 30);
  assert.equal(st.move, 0, "centre of frame must not drift");

  // Landmark x is mirrored for a selfie view: a low landmark x means the hand
  // is on the player's right, which should push the character right.
  const right = new GestureReader();
  st = hold(right, makeHand({ index: true, x: 0.5 - TUNING.fullThrow }), 40);
  assert.ok(st.move > 0.9, `expected full right throw, got ${st.move}`);

  const left = new GestureReader();
  st = hold(left, makeHand({ index: true, x: 0.5 + TUNING.fullThrow }), 40);
  assert.ok(st.move < -0.9, `expected full left throw, got ${st.move}`);

  const nudge = new GestureReader();
  st = hold(nudge, makeHand({ index: true, x: 0.5 - TUNING.deadZone * 0.5 }), 40);
  assert.equal(st.move, 0, "small wobble inside the dead zone must be ignored");
});

test("vertical band selects aim-up and prone", () => {
  const high = new GestureReader();
  let st = hold(high, makeHand({ index: true, y: 0.15 }), 40);
  assert.equal(st.aimUp, true);
  assert.equal(st.prone, false);

  const low = new GestureReader();
  st = hold(low, makeHand({ index: true, y: 0.9 }), 40);
  assert.equal(st.prone, true);
  assert.equal(st.aimUp, false);

  // Peace forces aim-up even when the hand sits low.
  const peaceLow = new GestureReader();
  st = hold(peaceLow, makeHand({ index: true, middle: true, y: 0.9 }), 40);
  assert.equal(st.aimUp, true);
  assert.equal(st.prone, false);
});

test("a brief tracking dropout keeps the last pose, a long one clears it", () => {
  const r = new GestureReader();
  hold(r, POINT, 6, 1000);
  assert.equal(r.state.fire, true);

  r.update([], 1000 + 6 * 16 + 100); // 100ms gap, inside the grace period
  assert.equal(r.state.fire, true, "one dropped frame must not stop the gun");

  r.update([], 1000 + 6 * 16 + TUNING.lostMs + 50);
  assert.equal(r.state.present, false);
  assert.equal(r.state.fire, false);
});

test("the closest hand wins when two are visible", () => {
  const r = new GestureReader();
  const near = OPEN; // full-size palm
  const far = makeHand({ index: true }).map((p) => ({
    x: 0.2 + (p.x - 0.5) * 0.25, // same pose, quarter scale = further away
    y: 0.5 + (p.y - 0.78) * 0.25,
    z: 0,
  }));
  const st = hold(r, null, 1, 100); // reset grace
  void st;
  let out;
  for (let i = 0; i < 6; i++) out = r.update([far, near], 5000 + i * 16);
  assert.equal(out.gesture, "open", "the nearer palm should own the controls");
});
