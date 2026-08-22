# CONTRA::HAND

A browser run-and-gun in the shape of Contra, played with your bare hands. A
webcam and MediaPipe's hand landmarker replace the D-pad: you run by moving your
hand, fire by pointing, and jump by opening your palm.

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # gesture-layer tests, no camera needed
npm run build    # static bundle in dist/
```

Camera access needs a secure context — `localhost` counts, so `npm run dev` is
fine. Deploying anywhere else means HTTPS.

## Starting a run

On the title screen, click **enable camera & play** (or **play with keyboard**,
or just press **Enter**). Allow the camera prompt, and the run begins.

The **enable camera** button in the right-hand panel only powers the tracker on
and off — it does not start a run. Do that and you land back on the title
screen with the camera live and a **start mission** button waiting.

Once you are playing, hold your hand up to the camera and watch the GESTURE and
MOVE rows in the side panel: they tell you what the tracker thinks you are
doing, which is the fastest way to tell a bad pose from a bad camera.

## Controls

| Gesture                   | Action                     |
| ------------------------- | -------------------------- |
| hand left / right of centre | run (speed scales with offset) |
| index finger up           | fire (hold to keep firing) |
| open palm                 | jump (hold the palm for a higher jump) |
| closed fist               | stand still, stop firing   |
| two fingers (peace)       | fire while aiming upward   |
| hand high in frame        | aim up                     |
| hand low in frame         | go prone                   |

Keyboard works at the same time, which is what makes this debuggable: arrows to
move, `X` to fire, `Space` to jump, `P` pause, `R` restart, `M` mute, `C` to
toggle hand control on and off.

## How the controller works

`src/tracking/` is the only part that knows MediaPipe exists.

- **`handTracker.js`** owns the webcam and the `HandLandmarker`, and runs its own
  detect loop off `requestAnimationFrame`, decoupled from the game's fixed
  timestep. It also draws the skeleton overlay in the side panel.
- **`gestures.js`** is pure geometry, no dependencies. A finger counts as
  extended when its tip is further from the wrist than its middle joint —
  rotation-invariant, so it survives a tilted hand. Pose labels are debounced
  over a couple of frames, hand position is smoothed with an EMA, and the palm
  gesture is converted into a rising-edge jump plus a held signal.
- **`input.js`** merges keyboard and gesture into one struct, so nothing
  downstream cares which one you used.

Two details that matter more than they look:

- **The jump needs both an edge and a hold.** A gesture jump arrives as a
  one-frame event, so feeding only that into a variable-height jump clips every
  hand-jump to 42% height — you can't clear a three-tile gap. `jumpHold` (palm
  still open) is what keeps you rising, which also gives you flick-for-a-hop and
  hold-for-a-leap for free.
- **A dropped tracking frame is not a released control.** `TUNING.lostMs` keeps
  the last pose alive for ~260ms so a momentary detection gap doesn't stutter
  the character or cut the gun off mid-burst.

All the feel lives in `TUNING` in `gestures.js` — dead zone, full-throw
distance, the aim/prone bands, debounce and smoothing.

## The game

- 256×18 tile level (`src/game/level.js`), authored as eight 32×18 ASCII chunks
  that are validated on load, so a mis-typed row fails loudly instead of
  silently producing a hole.
- Eight-way aiming, prone, one-way platforms you can drop through, coyote time
  and a jump buffer.
- Four weapons (rifle, machine gun, spread, laser), floating pickup crates.
- Soldiers, chargers, turrets and bomb-dropping drones, plus rolling
  reinforcements so the run never goes quiet.
- **Iron Jaw**, the end-of-level gun platform. Only the glowing core on its front
  face takes damage; the hull sparks bullets off. Three attack phases keyed to
  its remaining health.
- Everything is drawn with canvas primitives and every sound is synthesised —
  no image or audio assets anywhere.

## Layout

```
index.html              stage + camera panel
src/main.js             bootstrap, fixed-timestep loop, hotkeys
src/styles.css          CRT-ish shell
src/tracking/           MediaPipe wrapper, gesture geometry, tests
src/game/               world, player, enemies, boss, bullets, render, audio
public/wasm/            MediaPipe wasm, vendored
public/models/          hand_landmarker.task, vendored
```

`public/wasm` and `public/models` are copied in at setup time rather than
pulled from a CDN, so the game loads offline and doesn't depend on someone
else's uptime.

## Notes

- GPU delegate first, CPU fallback if WebGL is unavailable.
- The tracker reports its own detect rate in the side panel; 20–30Hz is normal
  and plays fine, because the game loop is independent of it.
- `window.__contra` exposes `{ game, tracker, input, sfx }` for poking at from
  the console.
