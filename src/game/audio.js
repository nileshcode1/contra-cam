/** Everything is synthesised — no audio files, no loading. */
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.enabled = true;
    this.musicOn = true;
    this._musicTimer = 0;
    this._step = 0;
  }

  /** Must be called from a user gesture (click / keypress). */
  resume() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.16;
      this.musicGain.connect(this.master);
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
  }

  toggle() {
    this.enabled = !this.enabled;
    if (this.master) this.master.gain.value = this.enabled ? 0.5 : 0;
    return this.enabled;
  }

  _tone({ type = "square", f0, f1, dur, gain = 0.2, dest }) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 != null) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _noise({ dur = 0.25, gain = 0.25, f = 900, q = 1, sweep = 0.2 }) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const len = Math.ceil(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(f, t);
    bp.frequency.exponentialRampToValueAtTime(Math.max(60, f * sweep), t + dur);
    bp.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t);
  }

  shoot(weapon = "rifle") {
    if (weapon === "laser") return this._tone({ type: "sawtooth", f0: 1400, f1: 320, dur: 0.16, gain: 0.16 });
    if (weapon === "spread") return this._tone({ type: "square", f0: 700, f1: 190, dur: 0.11, gain: 0.14 });
    if (weapon === "machine") return this._tone({ type: "square", f0: 980, f1: 420, dur: 0.05, gain: 0.1 });
    this._tone({ type: "square", f0: 880, f1: 260, dur: 0.08, gain: 0.13 });
  }

  enemyShoot() {
    this._tone({ type: "triangle", f0: 420, f1: 150, dur: 0.09, gain: 0.09 });
  }

  jump() {
    this._tone({ type: "square", f0: 320, f1: 720, dur: 0.12, gain: 0.11 });
  }

  hitEnemy() {
    this._noise({ dur: 0.09, gain: 0.14, f: 2200, sweep: 0.35 });
  }

  explode(big = false) {
    this._noise({ dur: big ? 0.7 : 0.32, gain: big ? 0.4 : 0.24, f: big ? 520 : 900, q: 0.7 });
    this._tone({ type: "triangle", f0: big ? 150 : 240, f1: 40, dur: big ? 0.6 : 0.3, gain: big ? 0.25 : 0.14 });
  }

  pickup() {
    [660, 880, 1320].forEach((f, i) =>
      setTimeout(() => this._tone({ type: "square", f0: f, dur: 0.1, gain: 0.14 }), i * 65)
    );
  }

  death() {
    this._tone({ type: "sawtooth", f0: 600, f1: 60, dur: 0.75, gain: 0.2 });
    this._noise({ dur: 0.5, gain: 0.2, f: 700 });
  }

  gameOver() {
    [440, 392, 330, 262].forEach((f, i) =>
      setTimeout(() => this._tone({ type: "triangle", f0: f, dur: 0.4, gain: 0.2 }), i * 220)
    );
  }

  victory() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
      setTimeout(() => this._tone({ type: "square", f0: f, dur: 0.22, gain: 0.18 }), i * 140)
    );
  }

  bossWarn() {
    this._tone({ type: "sawtooth", f0: 110, f1: 220, dur: 0.9, gain: 0.22 });
  }

  // ---- a small looping bassline, sequenced from the game clock ----
  BASS = [55, 55, 82.4, 55, 65.4, 65.4, 98, 73.4];
  ARP = [220, 329.6, 440, 329.6, 261.6, 392, 523.2, 392];

  music(dt) {
    if (!this.ctx || !this.enabled || !this.musicOn) return;
    this._musicTimer -= dt;
    if (this._musicTimer > 0) return;
    this._musicTimer = 0.16;
    const i = this._step++ % 8;
    this._tone({ type: "square", f0: this.BASS[i], dur: 0.15, gain: 0.5, dest: this.musicGain });
    if (i % 2 === 0) {
      this._tone({ type: "triangle", f0: this.ARP[i], dur: 0.1, gain: 0.22, dest: this.musicGain });
    }
  }

  toggleMusic() {
    this.musicOn = !this.musicOn;
    return this.musicOn;
  }
}
