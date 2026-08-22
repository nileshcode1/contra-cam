import { Game } from "./game/game.js";
import { Input } from "./game/input.js";
import { Sfx } from "./game/audio.js";
import { HandTracker } from "./tracking/handTracker.js";
import { GESTURE_LABEL } from "./tracking/gestures.js";
import { Overlay } from "./ui/overlay.js";

const $ = (id) => document.getElementById(id);

const canvas = $("game");
const video = $("cam");
const camFx = $("cam-fx");

const sfx = new Sfx();
const input = new Input();
const game = new Game({ canvas, sfx, input });
const tracker = new HandTracker({ video, overlay: camFx });
input.tracker = tracker;

const overlay = new Overlay($("overlay"), {
  startCam: () => enableCamera(true),
  startKeys: () => startKeyboard(),
  startNow: () => beginRun(),
  resume: () => resume(),
  restart: () => restart(),
});

// ---------------------------------------------------------------- screens

/**
 * The overlay is a pure function of game state, so no code path can leave the
 * player looking at a screen with no way forward.
 */
function syncOverlay() {
  switch (game.state) {
    case "playing":
      return overlay.hide();
    case "paused":
      return overlay.show("paused", { hand: input.gestureEnabled });
    case "gameover":
      return overlay.show("gameover", {
        score: game.score,
        kills: game.kills,
        progress: Math.round((game.player.cx / game.world.w) * 100),
      });
    case "victory":
      return overlay.show("victory", {
        score: game.score,
        kills: game.kills,
        time: Math.round(game.time),
      });
    default:
      return overlay.show("title", { camLive: tracker.running });
  }
}

game.onStateChange = syncOverlay;
syncOverlay();

// ------------------------------------------------------------ camera flow

let camBusy = false;

async function enableCamera(alsoStart) {
  if (camBusy) return;
  camBusy = true;
  sfx.resume();
  overlay.show("loading");
  setCamDot("");
  try {
    await tracker.start();
    input.gestureEnabled = true;
    $("cam-wrap").classList.add("live");
    setCamDot("live");
    $("btn-cam").textContent = "disable camera";
    $("btn-keys").textContent = "switch to keyboard";
    // Turning the camera on is not the same as starting a run — hand the
    // player back whatever screen they came from, with a live camera.
    if (alsoStart && game.state !== "playing") beginRun();
    else syncOverlay();
  } catch (err) {
    input.gestureEnabled = false;
    setCamDot("err");
    overlay.show("camError", { message: tracker.error || String(err?.message || err) });
  } finally {
    camBusy = false;
  }
}

function disableCamera() {
  tracker.stop();
  input.gestureEnabled = false;
  $("cam-wrap").classList.remove("live");
  setCamDot("");
  $("btn-cam").textContent = "enable camera";
  $("btn-keys").textContent = "switch to hands";
  if (game.state === "title") syncOverlay();
}

function setCamDot(cls) {
  $("cam-dot").className = "dot" + (cls ? " " + cls : "");
}

function startKeyboard() {
  sfx.resume();
  input.gestureEnabled = false;
  beginRun();
}

function beginRun() {
  sfx.resume();
  overlay.hide();
  game.startRun();
}

const restart = beginRun;

function pause() {
  if (game.state !== "playing") return;
  input.jumpLatch = false; // don't bank a jump across the pause
  game.setState("paused");
  overlay.show("paused", { hand: input.gestureEnabled });
}

function resume() {
  if (game.state !== "paused") return;
  overlay.hide();
  game.setState("playing");
}

$("btn-cam").addEventListener("click", () => {
  if (tracker.running) disableCamera();
  else enableCamera(false);
});

$("btn-keys").addEventListener("click", () => {
  if (!tracker.running) return enableCamera(false);
  input.gestureEnabled = !input.gestureEnabled;
  $("btn-keys").textContent = input.gestureEnabled ? "switch to keyboard" : "switch to hands";
});

// ------------------------------------------------------------- ui hotkeys

function handleUiKeys() {
  for (const code of input.takeUi()) {
    if (code === "Enter") {
      sfx.resume();
      if (game.state === "title") startKeyboard();
      else if (game.state === "paused") resume();
      else if (game.state === "gameover" || game.state === "victory") restart();
    } else if (code === "KeyP" || code === "Escape") {
      game.state === "paused" ? resume() : pause();
    } else if (code === "KeyR") {
      if (game.state !== "title") restart();
    } else if (code === "KeyM") {
      const on = sfx.toggle();
      game.say(on ? "SOUND ON" : "SOUND OFF", "#38d9ff", 1.2);
    } else if (code === "KeyC" || code === "KeyG") {
      if (tracker.running) {
        input.gestureEnabled = !input.gestureEnabled;
        game.say(input.gestureEnabled ? "HAND CONTROL" : "KEYBOARD CONTROL", "#38d9ff", 1.4);
      } else {
        enableCamera(false);
      }
    }
  }
}

// Losing focus mid-firefight is a free death otherwise.
addEventListener("visibilitychange", () => {
  if (document.hidden && game.state === "playing") pause();
});

// --------------------------------------------------------------- the loop

const STEP = 1 / 60;
let acc = 0;
let last = performance.now();
let readoutAt = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.2, (now - last) / 1000);
  last = now;

  handleUiKeys();

  acc += dt;
  let guard = 0;
  while (acc >= STEP && guard++ < 5) {
    game.step(STEP);
    acc -= STEP;
  }
  if (acc > STEP) acc = 0; // dropped frames: don't bank a debt

  game.draw();

  if (now - readoutAt > 120) {
    readoutAt = now;
    updateReadout();
  }
}

function updateReadout() {
  const i = tracker.intent;
  const s = input.state;
  const active = tracker.running && i.present;
  $("r-gesture").textContent = active ? GESTURE_LABEL[i.gesture] : tracker.running ? "no hand" : "off";
  $("r-move").textContent = active
    ? (Math.abs(i.move) < 0.02 ? "hold" : (i.move > 0 ? "→ " : "← ") + Math.round(Math.abs(i.move) * 100) + "%")
    : s.moveX > 0 ? "→ keys" : s.moveX < 0 ? "← keys" : "—";
  $("r-aim").textContent = s.up ? "up" : s.down ? "down / prone" : "level";
  $("r-fps").textContent = tracker.running ? tracker.fps + " hz" : "—";
}

requestAnimationFrame(frame);

// Expose for tinkering from the console.
window.__contra = { game, tracker, input, sfx };
