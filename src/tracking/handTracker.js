import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";
import { GestureReader, HAND_CONNECTIONS, TUNING } from "./gestures.js";

const WASM_PATH = "/wasm";
const MODEL_PATH = "/models/hand_landmarker.task";

/**
 * Owns the webcam, the MediaPipe HandLandmarker and its own detect loop.
 * The game never touches MediaPipe — it just reads `tracker.intent` each frame.
 */
export class HandTracker {
  constructor({ video, overlay }) {
    this.video = video;
    this.overlay = overlay;
    this.octx = overlay.getContext("2d");
    this.reader = new GestureReader();
    this.intent = this.reader.state;
    this.running = false;
    this.error = null;
    this.hands = [];
    this.fps = 0;
    this._landmarker = null;
    this._stream = null;
    this._lastVideoTime = -1;
    this._frames = 0;
    this._fpsAt = 0;
    this._raf = 0;
    this._pendingJump = false;
  }

  get ready() {
    return this.running && !!this._landmarker;
  }

  async start() {
    if (this.running) return;
    this.error = null;
    // Camera and model load in parallel — the model is the slow one.
    const streamP = navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      audio: false,
    });
    try {
      // A wedged GPU init can hang instead of throwing; never leave the caller
      // stuck on a loading screen with no way out.
      const [stream, landmarker] = await withTimeout(
        Promise.all([streamP, createLandmarker()]),
        20000,
        "hand tracker took too long to start"
      );
      this._stream = stream;
      this._landmarker = landmarker;
      this.video.srcObject = stream;
      await this.video.play();
      this.running = true;
      this._fpsAt = performance.now();
      this._loop();
    } catch (err) {
      // The camera may still be arriving after a timeout — don't leak it.
      streamP.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => {});
      this.error = describe(err);
      this.stop();
      throw err;
    }
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this._raf);
    this._stream?.getTracks().forEach((t) => t.stop());
    this._stream = null;
    this.video.srcObject = null;
    this.hands = [];
    this.reader.reset();
    this.octx.clearRect(0, 0, this.overlay.width, this.overlay.height);
  }

  /**
   * Jump is a one-frame edge produced by the *tracker* loop, which runs at a
   * different rate than the game loop. Latch it so the game never misses one.
   */
  consumeJump() {
    const j = this._pendingJump;
    this._pendingJump = false;
    return j;
  }

  _loop = () => {
    if (!this.running) return;
    this._raf = requestAnimationFrame(this._loop);

    const v = this.video;
    if (v.readyState < 2 || v.currentTime === this._lastVideoTime) return;
    this._lastVideoTime = v.currentTime;

    const now = performance.now();
    let res;
    try {
      res = this._landmarker.detectForVideo(v, now);
    } catch {
      return; // transient timestamp/GL hiccup — next frame is fine
    }

    this.hands = res?.landmarks ?? [];
    const intent = this.reader.update(this.hands, now);
    if (intent.jump) this._pendingJump = true;

    this._frames++;
    if (now - this._fpsAt >= 500) {
      this.fps = Math.round((this._frames * 1000) / (now - this._fpsAt));
      this._frames = 0;
      this._fpsAt = now;
    }

    this._draw();
  };

  _draw() {
    const { octx: g, overlay: cv } = this;
    const w = cv.width;
    const h = cv.height;
    g.clearRect(0, 0, w, h);

    // Control zones (drawn in mirrored space, same as the video element).
    const cx = w * 0.5;
    g.strokeStyle = "#38d9ff22";
    g.lineWidth = 1;
    g.strokeRect(cx - w * TUNING.deadZone, 0, w * TUNING.deadZone * 2, h);
    g.strokeStyle = "#b6ff3b1f";
    g.beginPath();
    g.moveTo(0, h * TUNING.aimUpY);
    g.lineTo(w, h * TUNING.aimUpY);
    g.moveTo(0, h * TUNING.proneY);
    g.lineTo(w, h * TUNING.proneY);
    g.stroke();

    for (const lm of this.hands) {
      if (!lm || lm.length < 21) continue;
      g.lineWidth = 2;
      g.strokeStyle = "#38d9ffcc";
      g.beginPath();
      for (const [a, b] of HAND_CONNECTIONS) {
        g.moveTo(lm[a].x * w, lm[a].y * h);
        g.lineTo(lm[b].x * w, lm[b].y * h);
      }
      g.stroke();

      for (let i = 0; i < lm.length; i++) {
        const tip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        g.fillStyle = tip ? "#ff3b30" : "#b6ff3b";
        const r = tip ? 3 : 2;
        g.beginPath();
        g.arc(lm[i].x * w, lm[i].y * h, r, 0, Math.PI * 2);
        g.fill();
      }
    }

    // Palm cursor in *unmirrored* canvas space (intent.x is already mirrored).
    if (this.intent.present) {
      const px = (1 - this.intent.x) * w;
      const py = this.intent.y * h;
      g.strokeStyle = "#ffffff";
      g.lineWidth = 1;
      g.beginPath();
      g.arc(px, py, 9, 0, Math.PI * 2);
      g.moveTo(px - 13, py);
      g.lineTo(px + 13, py);
      g.moveTo(px, py - 13);
      g.lineTo(px, py + 13);
      g.stroke();
    }
  }
}

function withTimeout(p, ms, message) {
  let timer;
  return Promise.race([
    p.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    }),
  ]);
}

async function createLandmarker() {
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: "VIDEO",
    numHands: 2,
    minHandDetectionConfidence: 0.55,
    minHandPresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try {
    return await HandLandmarker.createFromOptions(fileset, opts("GPU"));
  } catch {
    return await HandLandmarker.createFromOptions(fileset, opts("CPU"));
  }
}

function describe(err) {
  const n = err?.name || "";
  if (n === "NotAllowedError") return "camera permission denied — allow it and retry";
  if (n === "NotFoundError") return "no camera found on this device";
  if (n === "NotReadableError") return "camera is busy in another app";
  return err?.message ? String(err.message).slice(0, 90) : "hand tracking failed to start";
}
