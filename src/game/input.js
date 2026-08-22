/**
 * One input struct, two sources. Keyboard is always live (handy for debugging
 * and for anyone without a camera); the hand tracker is layered on top of it,
 * so you can mix a keyboard jump with a gesture run.
 */

const KEY_MAP = {
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
  ArrowUp: "up", KeyW: "up",
  ArrowDown: "down", KeyS: "down",
  Space: "jump", KeyZ: "jump", KeyJ: "jump",
  KeyX: "fire", KeyK: "fire", ShiftLeft: "fire", ShiftRight: "fire",
};

const UI_KEYS = new Set(["Enter", "KeyP", "Escape", "KeyR", "KeyM", "KeyC", "KeyG"]);

export class Input {
  constructor() {
    this.down = new Set();
    this.jumpLatch = false;
    this.uiQueue = [];
    this.tracker = null;
    this.gestureEnabled = false;

    this.state = {
      moveX: 0,
      up: false,
      down: false,
      fire: false,
      jump: false, // consumed edge
      jumpHold: false, // still asking to go up
      source: "keys",
    };

    addEventListener("keydown", this._onDown, { passive: false });
    addEventListener("keyup", this._onUp);
    addEventListener("blur", () => this.down.clear());
  }

  _onDown = (e) => {
    if (UI_KEYS.has(e.code)) {
      this.uiQueue.push(e.code);
      if (e.code === "Space") e.preventDefault();
      return;
    }
    const a = KEY_MAP[e.code];
    if (!a) return;
    e.preventDefault();
    if (a === "jump" && !this.down.has(e.code)) this.jumpLatch = true;
    this.down.add(e.code);
  };

  _onUp = (e) => {
    this.down.delete(e.code);
  };

  _held(action) {
    for (const code of this.down) {
      if (KEY_MAP[code] === action) return true;
    }
    return false;
  }

  takeUi() {
    const q = this.uiQueue;
    this.uiQueue = [];
    return q;
  }

  /** Called once per game step. Merges keyboard + gestures into `state`. */
  sample() {
    const s = this.state;
    const kLeft = this._held("left");
    const kRight = this._held("right");
    let moveX = (kRight ? 1 : 0) - (kLeft ? 1 : 0);
    let up = this._held("up");
    let dn = this._held("down");
    let fire = this._held("fire");
    let jump = this.jumpLatch;
    let jumpHold = this._held("jump");
    let source = moveX || up || dn || fire || jump ? "keys" : "idle";

    const g = this.gestureEnabled ? this.tracker?.intent : null;
    if (g?.present) {
      if (moveX === 0 && Math.abs(g.move) > 0.001) moveX = g.move;
      up = up || g.aimUp;
      dn = dn || g.prone;
      fire = fire || g.fire;
      jumpHold = jumpHold || g.jumpHold;
      if (this.tracker.consumeJump()) jump = true;
      source = "hand";
    }

    this.jumpLatch = false;
    s.moveX = Math.max(-1, Math.min(1, moveX));
    s.up = up;
    s.down = dn;
    s.fire = fire;
    s.jump = jump;
    s.jumpHold = jumpHold || jump;
    s.source = source;
    return s;
  }
}
