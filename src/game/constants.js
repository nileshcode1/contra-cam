export const TILE = 16;
export const VIEW_W = 512;
export const VIEW_H = 288;
export const ROWS = VIEW_H / TILE; // 18

export const T_EMPTY = 0;
export const T_SOLID = 1;
export const T_PLATFORM = 2;

export const GRAVITY = 950;
export const MAX_FALL = 520;

export const PLAYER = {
  w: 10,
  h: 22,
  proneH: 11,
  runSpeed: 128,
  accel: 900,
  friction: 1100,
  jumpVel: -302,
  cutJump: 0.42, // velocity kept when the jump input is released early
  minHold: 0.09, // grace before a release can clip the jump, in seconds
  coyote: 0.09,
  jumpBuffer: 0.12,
  invulnTime: 1.9,
  respawnDelay: 0.9,
  startLives: 3,
};

export const WEAPONS = {
  rifle: { key: "rifle", label: "R", name: "RIFLE", cd: 0.17, speed: 330, dmg: 1, max: 5 },
  machine: { key: "machine", label: "M", name: "MACHINE GUN", cd: 0.075, speed: 380, dmg: 1, max: 14 },
  spread: { key: "spread", label: "S", name: "SPREAD GUN", cd: 0.27, speed: 300, dmg: 1, pellets: 5, arc: 0.44, max: 22 },
  laser: { key: "laser", label: "L", name: "LASER", cd: 0.3, speed: 620, dmg: 3, pierce: true, max: 3 },
};

export const SCORE = {
  soldier: 100,
  runner: 150,
  turret: 300,
  drone: 200,
  pickup: 500,
  boss: 5000,
};

export const PAL = {
  sky0: "#0b1230",
  sky1: "#2b3f7a",
  sky2: "#7b5aa6",
  sun: "#ffd166",
  hill0: "#141c3a",
  hill1: "#1d2a52",
  jungle0: "#123024",
  jungle1: "#1a4433",
  dirt: "#6b4a2f",
  dirtDark: "#472f1d",
  dirtLight: "#8a6440",
  grass: "#2f8a3f",
  grassLight: "#4fbf58",
  metal: "#5a6480",
  metalLight: "#8a97bd",
  skin: "#f2b48a",
  band: "#ff3b30",
  suitA: "#3b6ee8",
  suitB: "#22409c",
  gun: "#c8d2f0",
  enemyA: "#c8443a",
  enemyB: "#7c231e",
  enemySkin: "#e8a077",
  bullet: "#fff2a8",
  ebullet: "#ff7a5c",
  hud: "#d7e2ff",
  hudDim: "#5c688c",
};
