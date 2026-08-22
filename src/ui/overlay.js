/** All the full-screen text states. Buttons are wired through `actions`. */
export class Overlay {
  constructor(el, actions) {
    this.el = el;
    this.actions = actions;
    this.current = null;
    el.addEventListener("click", (e) => {
      const act = e.target?.dataset?.act;
      if (act && this.actions[act]) this.actions[act]();
    });
  }

  hide() {
    this.current = null;
    this.el.classList.remove("on");
    this.el.innerHTML = "";
  }

  show(kind, data = {}) {
    this.current = kind;
    this.el.classList.add("on");
    this.el.innerHTML = `<div class="card">${RENDER[kind](data)}</div>`;
  }
}

const KEYS = `
  <div class="keys">
    <span>move</span><b>← →</b>
    <span>aim up / prone</span><b>↑ ↓</b>
    <span>jump</span><b>SPACE</b>
    <span>fire</span><b>X</b>
    <span>pause</span><b>P</b>
    <span>restart</span><b>R</b>
    <span>mute</span><b>M</b>
  </div>`;

const GESTURES = `
  <div class="keys">
    <span>hand left / right</span><b>RUN</b>
    <span>point one finger</span><b>FIRE</b>
    <span>open palm</span><b>JUMP</b>
    <span>closed fist</span><b>HOLD</b>
    <span>hand high</span><b>AIM UP</b>
    <span>hand low</span><b>PRONE</b>
  </div>`;

const RENDER = {
  title: (d) => `
    <h1>CONTRA::HAND</h1>
    <h2>run &amp; gun with your bare hands</h2>
    <p>eight-way shooting, three lives, one boss.<br />no controller — the webcam is the controller.</p>
    ${GESTURES}
    <div class="btns">
      ${
        d.camLive
          ? `<button data-act="startNow" type="button">start mission</button>`
          : `<button data-act="startCam" type="button">enable camera &amp; play</button>`
      }
      <button data-act="startKeys" class="ghost" type="button">play with keyboard</button>
    </div>
    ${d.camLive ? `<p class="ok">camera live — hold your hand up to the panel on the right</p>` : ""}`,

  loading: () => `
    <h2>LOADING HAND TRACKER</h2>
    <p class="big">calibrating…</p>
    <p>allow camera access when your browser asks.</p>
    <div class="btns">
      <button data-act="startKeys" class="ghost" type="button">skip — play with keyboard</button>
    </div>`,

  camError: (d) => `
    <h2>CAMERA UNAVAILABLE</h2>
    <p class="err">${d.message || "unknown error"}</p>
    <div class="btns">
      <button data-act="startCam" type="button">retry camera</button>
      <button data-act="startKeys" class="ghost" type="button">play with keyboard</button>
    </div>`,

  paused: (d) => `
    <h2>PAUSED</h2>
    ${d.hand ? GESTURES : KEYS}
    <div class="btns">
      <button data-act="resume" type="button">resume</button>
      <button data-act="restart" class="ghost" type="button">restart</button>
    </div>`,

  gameover: (d) => `
    <h1>GAME OVER</h1>
    <h2>score ${String(d.score).padStart(6, "0")}</h2>
    <p>${d.kills} enemies down · ${d.progress}% of the way in</p>
    <div class="btns"><button data-act="restart" type="button">try again</button></div>`,

  victory: (d) => `
    <h1>AREA CLEAR</h1>
    <h2>iron jaw is scrap</h2>
    <p>score ${String(d.score).padStart(6, "0")} · ${d.kills} enemies down<br />time ${d.time}s</p>
    <div class="btns"><button data-act="restart" type="button">run it again</button></div>`,
};
